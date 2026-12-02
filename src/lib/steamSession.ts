import { constantEq, sign } from './adminToken';

/**
 * Steam 연동 세션 쿠키: Steam 로그인(OpenID)으로 확인한 SteamID 만 서명해서 보관한다.
 * 형식: s1.<SteamID64>.<만료 epoch초>.<서명>
 * 비밀번호·토큰 등 Steam 계정 정보는 GAME FIT 으로 전달되지도, 저장되지도 않는다.
 */
export const STEAM_COOKIE = 'gf_steam';
export const STEAM_SESSION_DAYS = 30;
const STEAMID = /^7656119\d{10}$/;

export function steamSessionSecret(): string | undefined {
  const s = process.env.STEAM_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 32 ? s : undefined;
}

export async function createSteamSession(secret: string, steamId: string, ttlSeconds = STEAM_SESSION_DAYS * 86400) {
  if (!STEAMID.test(steamId)) throw new Error('invalid steamid');
  const payload = `s1.${steamId}.${Math.floor(Date.now() / 1000) + ttlSeconds}`;
  return `${payload}.${await sign(secret, payload)}`;
}

export async function readSteamSession(secret: string | undefined, token: string | undefined): Promise<string | null> {
  if (!secret || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 's1' || !STEAMID.test(parts[1])) return null;
  const exp = Number(parts[2]);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  return constantEq(await sign(secret, parts.slice(0, 3).join('.')), parts[3]) ? parts[1] : null;
}
