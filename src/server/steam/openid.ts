import 'server-only';

/**
 * Steam 공식 로그인 (OpenID 2.0) — https://steamcommunity.com/dev
 * 이용자는 Steam 사이트에서 직접 로그인하고, Steam 은 SteamID 만 돌려준다.
 * 돌아온 응답은 반드시 Steam 서버에 다시 확인(check_authentication)한 뒤에만 믿는다.
 */
export const STEAM_OPENID = 'https://steamcommunity.com/openid/login';
const NS = 'http://specs.openid.net/auth/2.0';
const CLAIMED = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/;

export function loginUrl(origin: string): string {
  const q = new URLSearchParams({
    'openid.ns': NS,
    'openid.mode': 'checkid_setup',
    'openid.return_to': `${origin}/api/steam/callback`,
    'openid.realm': origin,
    'openid.identity': `${NS}/identifier_select`,
    'openid.claimed_id': `${NS}/identifier_select`,
  });
  return `${STEAM_OPENID}?${q}`;
}

export type VerifyResult = { ok: true; steamId: string } | { ok: false; reason: string };

/** 응답 파라미터를 검사하고 Steam 서버에 진위를 확인한다. fetchImpl 은 테스트용. */
export async function verifyAssertion(params: URLSearchParams, origin: string, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<VerifyResult> {
  if (params.get('openid.mode') !== 'id_res') return { ok: false, reason: params.get('openid.mode') === 'cancel' ? '로그인을 취소했습니다' : '잘못된 로그인 응답' };
  if (params.get('openid.op_endpoint') !== STEAM_OPENID) return { ok: false, reason: '로그인 제공자 불일치' };
  const returnTo = params.get('openid.return_to') ?? '';
  if (returnTo !== `${origin}/api/steam/callback`) return { ok: false, reason: '돌아올 주소 불일치' };
  const claimed = params.get('openid.claimed_id') ?? '';
  const m = claimed.match(CLAIMED);
  if (!m || params.get('openid.identity') !== claimed) return { ok: false, reason: 'SteamID 형식 오류' };
  // 오래된 응답 재사용 방지: 응답 시각이 5분 이내여야 한다 (Steam 쪽에서도 nonce 를 한 번만 인정)
  const nonceAt = Date.parse((params.get('openid.response_nonce') ?? '').slice(0, 20));
  if (!Number.isFinite(nonceAt) || Math.abs(now - nonceAt) > 5 * 60000) return { ok: false, reason: '로그인 응답이 만료되었습니다' };
  const signed = (params.get('openid.signed') ?? '').split(',');
  for (const k of ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle']) {
    if (!signed.includes(k)) return { ok: false, reason: '서명 범위 부족' };
  }
  const body = new URLSearchParams();
  for (const [k, v] of params) if (k.startsWith('openid.')) body.set(k, v);
  body.set('openid.mode', 'check_authentication');
  const res = await fetchImpl(STEAM_OPENID, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'GAME-FIT/1.0' },
    body: body.toString(),
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return { ok: false, reason: `Steam 확인 실패 (HTTP ${res.status})` };
  const text = await res.text();
  if (!/^is_valid:true$/m.test(text)) return { ok: false, reason: 'Steam 이 로그인 응답을 인정하지 않았습니다' };
  return { ok: true, steamId: m[1] };
}

/** 사이트 주소: SITE_URL 이 있으면 그것을, 없으면 요청 주소를 쓴다 */
export function siteOrigin(reqOrigin: string): string {
  const env = process.env.SITE_URL?.replace(/\/+$/, '');
  return env && /^https?:\/\/[^/]+$/.test(env) ? env : reqOrigin;
}
