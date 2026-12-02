import { NextResponse, type NextRequest } from 'next/server';
import { STEAM_COOKIE, STEAM_SESSION_DAYS, createSteamSession, steamSessionSecret } from '@/lib/steamSession';
import { siteOrigin, verifyAssertion } from '@/server/steam/openid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Steam 로그인 후 돌아오는 주소: Steam 서버에 응답을 재확인한 뒤 SteamID 만 서명 쿠키로 저장 */
export async function GET(req: NextRequest) {
  const secret = steamSessionSecret();
  const back = (q: string) => NextResponse.redirect(new URL(`/wishlist?steam=${q}`, req.url), 303);
  if (!secret) return back('not_configured');
  let result;
  try {
    result = await verifyAssertion(req.nextUrl.searchParams, siteOrigin(req.nextUrl.origin));
  } catch {
    return back('error');
  }
  if (!result.ok) return back(req.nextUrl.searchParams.get('openid.mode') === 'cancel' ? 'cancel' : 'error');
  const res = back('connected');
  res.cookies.set(STEAM_COOKIE, await createSteamSession(secret, result.steamId), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: STEAM_SESSION_DAYS * 86400,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
