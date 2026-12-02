import 'server-only';
import { fetchJson, type CallStats } from '../collectors/http';
import { steamStoreItems } from '../collectors/steam';
import { getWorld } from '../world';

/**
 * 로그인한 이용자의 Steam 계정 정보 (공식 Web API)
 * - 찜 목록: IWishlistService/GetWishlist — 키 불필요, 프로필의 '게임 세부 정보'가 공개일 때만 조회됨
 * - 보유 게임: IPlayerService/GetOwnedGames — STEAM_API_KEY 필요 (없으면 기능 비활성)
 * - 이름·아바타: ISteamUser/GetPlayerSummaries — STEAM_API_KEY 필요 (없으면 SteamID 만 표시)
 * 결과는 서버에 저장하지 않고, 같은 계정의 반복 요청만 10분간 메모리에 캐시한다.
 */
const TTL = 10 * 60000;
const MAX_WISHLIST = 300;
const cache = new Map<string, { at: number; data: unknown }>();

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  const data = await fn();
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), data });
  return data;
}

export function forgetSteamCache(steamId: string) {
  for (const k of [...cache.keys()]) if (k.endsWith(`:${steamId}`)) cache.delete(k);
}

const apiKey = () => process.env.STEAM_API_KEY?.trim() || null;
export const hasSteamApiKey = () => !!apiKey();

export interface SteamProfile {
  steamId: string;
  name: string | null;
  avatar: string | null;
  profileUrl: string;
}

export async function steamProfile(steamId: string): Promise<SteamProfile> {
  const base: SteamProfile = { steamId, name: null, avatar: null, profileUrl: `https://steamcommunity.com/profiles/${steamId}` };
  const key = apiKey();
  if (!key) return base;
  return cached(`profile:${steamId}`, async () => {
    try {
      const j = await fetchJson<{ response?: { players?: { personaname?: string; avatarmedium?: string; profileurl?: string }[] } }>(
        `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(key)}&steamids=${steamId}`,
        { source: 'steam_user', minIntervalMs: 200, stats: newStats(), maxRetries: 1 },
      );
      const p = j.response?.players?.[0];
      return p ? { steamId, name: p.personaname ?? null, avatar: p.avatarmedium ?? null, profileUrl: p.profileurl ?? base.profileUrl } : base;
    } catch {
      return base;
    }
  });
}

const newStats = (): CallStats => ({ apiCalls: 0, retries: 0, http429: 0 });

export interface WishlistEntry {
  appid: string;
  name: string;
  priority: number;
  addedAt: string | null;
  storeUrl: string;
  image: string | null;
  /** 판매 상태: priced(가격 있음) · free · unavailable(판매 안 함/출시 전) */
  status: 'priced' | 'free' | 'unavailable';
  price: number | null;
  basePrice: number | null;
  discount: number;
  discountEndsAt: string | null;
  reviewPercent: number | null;
  reviewLabel: string | null;
  reviewCount: number | null;
  /** GAME FIT 이 추적하는 게임이면 그 id */
  gameId: string | null;
}

export interface WishlistResult {
  status: 'ok' | 'private_or_empty';
  total: number;
  items: WishlistEntry[];
  fetchedAt: string;
  truncated: boolean;
}

export async function steamWishlist(steamId: string): Promise<WishlistResult> {
  return cached(`wishlist:${steamId}`, async () => {
    const stats = newStats();
    const j = await fetchJson<{ response?: { items?: { appid: number; priority?: number; date_added?: number }[] } }>(
      `https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${steamId}`,
      { source: 'steam_user', minIntervalMs: 200, stats, maxRetries: 1 },
    );
    const raw = (j.response?.items ?? []).slice().sort((a, b) => (a.priority || 1e9) - (b.priority || 1e9));
    if (!raw.length) return { status: 'private_or_empty', total: 0, items: [], fetchedAt: new Date().toISOString(), truncated: false };
    const list = raw.slice(0, MAX_WISHLIST);
    const items = await steamStoreItems(list.map((x) => String(x.appid)), stats, { basicInfo: true });
    const world = await getWorld();
    const byApp = new Map(world.games.filter((g) => g.steamAppId).map((g) => [String(g.steamAppId), g.id]));
    const out: WishlistEntry[] = list.map((w) => {
      const id = String(w.appid);
      const it = items.get(id);
      const best = it?.best ?? null;
      const status: WishlistEntry['status'] = it?.isFree ? 'free' : best && best.final !== null ? 'priced' : 'unavailable';
      return {
        appid: id,
        name: it?.name ?? `App ${id}`,
        priority: w.priority ?? 0,
        addedAt: w.date_added ? new Date(w.date_added * 1000).toISOString() : null,
        storeUrl: `https://store.steampowered.com/app/${id}/`,
        image: it?.capsule ?? null,
        status,
        price: status === 'priced' ? best!.final : status === 'free' ? 0 : null,
        basePrice: status === 'priced' ? best!.original : null,
        discount: status === 'priced' ? best!.discount : 0,
        discountEndsAt: status === 'priced' && best!.discount > 0 ? best!.discountEndsAt : null,
        reviewPercent: it?.reviews?.percentPositive ?? null,
        reviewLabel: it?.reviews?.label ?? null,
        reviewCount: it?.reviews?.total ?? null,
        gameId: byApp.get(id) ?? null,
      };
    });
    return { status: 'ok', total: raw.length, items: out, fetchedAt: new Date().toISOString(), truncated: raw.length > list.length };
  });
}

export interface LibraryResult {
  status: 'ok' | 'no_key' | 'private_or_empty';
  total: number;
  /** GAME FIT 추적 게임 중 보유한 게임 id */
  matched: string[];
}

export async function steamLibrary(steamId: string): Promise<LibraryResult> {
  const key = apiKey();
  if (!key) return { status: 'no_key', total: 0, matched: [] };
  return cached(`library:${steamId}`, async () => {
    const j = await fetchJson<{ response?: { game_count?: number; games?: { appid: number }[] } }>(
      `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${steamId}&include_played_free_games=1`,
      { source: 'steam_user', minIntervalMs: 200, stats: newStats(), maxRetries: 1 },
    );
    const games = j.response?.games ?? [];
    if (!games.length) return { status: 'private_or_empty', total: 0, matched: [] };
    const owned = new Set(games.map((g) => String(g.appid)));
    const world = await getWorld();
    const matched = world.games.filter((g) => g.steamAppId && owned.has(String(g.steamAppId))).map((g) => g.id);
    return { status: 'ok', total: j.response?.game_count ?? games.length, matched };
  });
}
