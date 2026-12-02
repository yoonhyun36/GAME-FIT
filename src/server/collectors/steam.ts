import { fetchJson, type CallStats } from './http';

/**
 * Steam 연동 (한국 스토어 cc=kr)
 * - appdetails?filters=price_overview : 여러 앱의 현재가를 한 번에 조회 (KRW, 실제 한국 판매가)
 * - appdetails (l=koreana)            : 메타데이터, 한국어 지원, 에디션(패키지) 목록
 * - packagedetails                    : 에디션·번들 가격과 포함 앱 (1건씩)
 * - IStoreBrowseService/GetItems      : 평가 요약(긍정 비율) + 할인 종료 시각 (공식 Web API)
 * - ISteamUserStats/GetNumberOfCurrentPlayers : 현재 동시 접속자
 * Valve가 스토어 엔드포인트의 공식 문서를 제공하지 않으므로 보수적인 간격으로 호출한다.
 */
const STORE = 'https://store.steampowered.com';
const MIN_INTERVAL = Number(process.env.STEAM_MIN_INTERVAL_MS ?? 1600);

export interface SteamPrice {
  appid: string;
  status: 'priced' | 'free' | 'unavailable';
  currency?: string;
  initial?: number; // 원 단위
  final?: number;
  discount?: number;
}

export async function steamPrices(appids: string[], stats: CallStats): Promise<Map<string, SteamPrice>> {
  const out = new Map<string, SteamPrice>();
  for (let i = 0; i < appids.length; i += 25) {
    const chunk = appids.slice(i, i + 25);
    const j = await fetchJson<Record<string, { success: boolean; data?: unknown }>>(
      `${STORE}/api/appdetails?appids=${chunk.join(',')}&cc=kr&filters=price_overview`,
      { source: 'steam_store', minIntervalMs: MIN_INTERVAL, stats },
    );
    for (const id of chunk) {
      const r = j[id];
      if (!r || !r.success) {
        out.set(id, { appid: id, status: 'unavailable' });
        continue;
      }
      const po = (r.data as { price_overview?: { currency: string; initial: number; final: number; discount_percent: number } }).price_overview;
      if (!po) out.set(id, { appid: id, status: 'free' });
      else out.set(id, { appid: id, status: 'priced', currency: po.currency, initial: Math.round(po.initial / 100), final: Math.round(po.final / 100), discount: po.discount_percent });
    }
  }
  return out;
}

export interface SteamMeta {
  appid: string;
  name: string;
  type: string;
  description: string | null;
  headerImage: string | null;
  releaseDate: string | null; // YYYY-MM-DD
  releaseDateText: string | null;
  comingSoon: boolean;
  developers: string[];
  publishers: string[];
  genres: string[];
  categories: string[];
  categoryIds: number[];
  koreanSupport: 'full' | 'subtitles' | 'none' | 'unknown';
  languagesRaw: string | null;
  isFree: boolean;
  recommendations: number | null;
  metacritic: number | null;
  packages: { packageId: string; title: string }[];
}

function parseKoreanDate(s: string): string | null {
  const m = s.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

/** supported_languages: '영어<strong>*</strong>, 한국어<strong>*</strong> ...' (* = 음성 지원) */
export function parseKorean(raw: string | null | undefined): SteamMeta['koreanSupport'] {
  if (!raw) return 'unknown';
  const parts = raw.split(/,\s*|<br>/);
  const ko = parts.find((p) => p.replace(/<[^>]+>/g, '').replace('*', '').trim().startsWith('한국어'));
  if (!ko) return 'none';
  return ko.includes('*') ? 'full' : 'subtitles';
}

export async function steamMeta(appid: string, stats: CallStats): Promise<SteamMeta | null> {
  const j = await fetchJson<Record<string, { success: boolean; data?: Record<string, unknown> }>>(
    `${STORE}/api/appdetails?appids=${appid}&cc=kr&l=koreana`,
    { source: 'steam_store', minIntervalMs: MIN_INTERVAL, stats },
  );
  const r = j[appid];
  if (!r?.success || !r.data) return null;
  const d = r.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const rd = (d.release_date ?? {}) as { coming_soon?: boolean; date?: string };
  const packages: SteamMeta['packages'] = [];
  for (const g of (d.package_groups ?? []) as { subs?: { packageid: number; option_text: string; is_free_license?: boolean }[] }[]) {
    for (const s of g.subs ?? []) {
      if (s.is_free_license) continue;
      packages.push({ packageId: String(s.packageid), title: String(s.option_text).replace(/<[^>]+>/g, '').replace(/\s*-\s*(₩|\$).*$/, '').trim() });
    }
  }
  return {
    appid,
    name: String(d.name ?? ''),
    type: String(d.type ?? ''),
    description: d.short_description ? String(d.short_description).replace(/<[^>]+>/g, '').trim() : null,
    headerImage: d.header_image ? String(d.header_image) : null,
    releaseDate: rd.date ? parseKoreanDate(rd.date) : null,
    releaseDateText: rd.date ?? null,
    comingSoon: !!rd.coming_soon,
    developers: (d.developers ?? []) as string[],
    publishers: (d.publishers ?? []) as string[],
    genres: ((d.genres ?? []) as { description: string }[]).map((g) => g.description),
    categories: ((d.categories ?? []) as { description: string }[]).map((c) => c.description),
    categoryIds: ((d.categories ?? []) as { id: number }[]).map((c) => Number(c.id)),
    koreanSupport: parseKorean(d.supported_languages as string | undefined),
    languagesRaw: (d.supported_languages as string | undefined) ?? null,
    isFree: !!d.is_free,
    recommendations: (d.recommendations as { total?: number } | undefined)?.total ?? null,
    metacritic: (d.metacritic as { score?: number } | undefined)?.score ?? null,
    packages,
  };
}

export interface SteamPackage {
  packageId: string;
  name: string;
  currency: string | null;
  initial: number | null;
  final: number | null;
  discount: number | null;
  apps: { id: string; name: string }[];
}

export async function steamPackage(packageId: string, stats: CallStats): Promise<SteamPackage | null> {
  const j = await fetchJson<Record<string, { success: boolean; data?: Record<string, any> }>>( // eslint-disable-line @typescript-eslint/no-explicit-any
    `${STORE}/api/packagedetails?packageids=${packageId}&cc=kr`,
    { source: 'steam_store', minIntervalMs: MIN_INTERVAL, stats },
  );
  const r = j[packageId];
  if (!r?.success || !r.data) return null;
  const p = r.data.price as { currency: string; initial: number; final: number; discount_percent: number } | undefined;
  return {
    packageId,
    name: String(r.data.name ?? ''),
    currency: p?.currency ?? null,
    initial: p ? Math.round(p.initial / 100) : null,
    final: p ? Math.round(p.final / 100) : null,
    discount: p?.discount_percent ?? null,
    apps: ((r.data.apps ?? []) as { id: number; name: string }[]).map((a) => ({ id: String(a.id), name: a.name })),
  };
}

export async function steamCurrentPlayers(appid: string, stats: CallStats): Promise<number | null> {
  const j = await fetchJson<{ response?: { player_count?: number; result?: number } }>(
    `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`,
    { source: 'steam_webapi', minIntervalMs: 1000, stats, maxRetries: 1 },
  );
  return j.response?.result === 1 ? (j.response.player_count ?? null) : null;
}

/** Steam 카테고리 ID → 멀티플레이 정보 */
export function multiplayerFrom(ids: number[]) {
  const has = (...x: number[]) => x.some((i) => ids.includes(i));
  return {
    coop: has(9, 38, 39, 48),
    pvp: has(49, 36, 37, 47),
    online: has(36, 38),
    crossplay: has(27),
    singlePlayer: has(2),
  };
}

/* ------------------------------------------------------------------
 * IStoreBrowseService/GetItems (Steam 공식 Web API, 키 불필요)
 * 한 번에 여러 앱의 평가 요약(긍정 비율·등급)과 구매 옵션별 할인 종료 시각을 준다.
 * ------------------------------------------------------------------ */
export interface SteamPurchaseOption {
  packageId: string | null;
  bundleId: string | null;
  name: string;
  final: number | null; // 원
  original: number | null;
  discount: number;
  /** 진행 중인 할인의 종료 시각 (ISO). Steam이 알려주지 않으면 null */
  discountEndsAt: string | null;
}

export interface SteamStoreItem {
  appid: string;
  name: string | null;
  visible: boolean;
  isFree: boolean;
  reviews: { total: number; percentPositive: number; label: string } | null;
  best: SteamPurchaseOption | null;
  options: SteamPurchaseOption[];
  capsule: string | null;
}

interface RawOption {
  packageid?: number;
  bundleid?: number;
  purchase_option_name?: string;
  final_price_in_cents?: string;
  original_price_in_cents?: string;
  discount_pct?: number;
  active_discounts?: { discount_end_date?: number }[];
}

function toOption(o: RawOption): SteamPurchaseOption {
  const ends = (o.active_discounts ?? []).map((d) => d.discount_end_date ?? 0).filter((x) => x > 0);
  const final = o.final_price_in_cents !== undefined ? Math.round(Number(o.final_price_in_cents) / 100) : null;
  return {
    packageId: o.packageid ? String(o.packageid) : null,
    bundleId: o.bundleid ? String(o.bundleid) : null,
    name: String(o.purchase_option_name ?? ''),
    final,
    original: o.original_price_in_cents !== undefined ? Math.round(Number(o.original_price_in_cents) / 100) : final,
    discount: o.discount_pct ?? 0,
    discountEndsAt: ends.length ? new Date(Math.min(...ends) * 1000).toISOString() : null,
  };
}

export function parseStoreItem(it: Record<string, any>): SteamStoreItem | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!it || it.success !== 1 || !it.appid) return null;
  const sf = it.reviews?.summary_filtered as { review_count?: number; percent_positive?: number; review_score_label?: string } | undefined;
  const asset = it.assets as { asset_url_format?: string; header?: string; small_capsule?: string } | undefined;
  const capsule = asset?.asset_url_format && (asset.header || asset.small_capsule)
    ? `https://shared.akamai.steamstatic.com/store_item_assets/${asset.asset_url_format.replace('${FILENAME}', asset.header ?? asset.small_capsule!)}`
    : null;
  return {
    appid: String(it.appid),
    name: it.name ? String(it.name) : null,
    visible: it.visible !== false,
    isFree: !!it.is_free,
    reviews: sf && sf.review_count ? { total: sf.review_count, percentPositive: sf.percent_positive ?? 0, label: sf.review_score_label ?? '' } : null,
    best: it.best_purchase_option ? toOption(it.best_purchase_option) : null,
    options: ((it.purchase_options ?? []) as RawOption[]).map(toOption),
    capsule,
  };
}

export async function steamStoreItems(
  appids: string[],
  stats: CallStats,
  opts: { basicInfo?: boolean } = {},
): Promise<Map<string, SteamStoreItem>> {
  const out = new Map<string, SteamStoreItem>();
  for (let i = 0; i < appids.length; i += 50) {
    const chunk = appids.slice(i, i + 50);
    const input = {
      ids: chunk.map((a) => ({ appid: Number(a) })),
      context: { language: 'koreana', country_code: 'KR' },
      data_request: { include_reviews: true, include_all_purchase_options: true, include_assets: !!opts.basicInfo },
    };
    const j = await fetchJson<{ response?: { store_items?: Record<string, unknown>[] } }>(
      `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`,
      { source: 'steam_webapi', minIntervalMs: 1000, stats },
    );
    for (const raw of j.response?.store_items ?? []) {
      const it = parseStoreItem(raw);
      if (it) out.set(it.appid, it);
    }
  }
  return out;
}

/**
 * 수집한 가격(Steam 표시가)과 같은 구매 옵션을 찾아 그 할인의 종료 시각을 돌려준다.
 * 기본 상품: 가격·할인율이 일치하는 옵션 / 에디션(sub:패키지ID): 같은 패키지
 */
export function matchDiscountEnd(item: SteamStoreItem, target: { packageId?: string; final: number | null; discount: number | null }): string | null {
  if (!target.discount || target.final === null) return null;
  const all = [...(item.best ? [item.best] : []), ...item.options];
  const hit = target.packageId
    ? all.find((o) => o.packageId === target.packageId)
    : all.find((o) => o.final === target.final && o.discount === target.discount);
  return hit && hit.discount > 0 ? hit.discountEndsAt : null;
}
