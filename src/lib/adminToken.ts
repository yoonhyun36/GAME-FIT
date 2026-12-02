/**
 * 관리자 세션 토큰 (HMAC-SHA256 서명). Web Crypto 를 써서 미들웨어(Edge)와 서버(Node) 모두에서 동작한다.
 * 형식: v1.<만료 epoch초>.<서명(base64url)>
 */
const enc = new TextEncoder();

function b64url(buf: ArrayBuffer) {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sign(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export const ADMIN_COOKIE = 'gf_admin';

export async function createAdminToken(secret: string, ttlSeconds = 12 * 3600) {
  const payload = `v1.${Math.floor(Date.now() / 1000) + ttlSeconds}`;
  return `${payload}.${await sign(secret, payload)}`;
}

export async function verifyAdminToken(secret: string | undefined, token: string | undefined): Promise<boolean> {
  if (!secret || secret.length < 32 || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  return constantEq(await sign(secret, `${parts[0]}.${parts[1]}`), parts[2]);
}

export function constantEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
