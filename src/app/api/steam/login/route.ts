import { NextResponse, type NextRequest } from 'next/server';
import { steamSessionSecret } from '@/lib/steamSession';
import { loginUrl, siteOrigin } from '@/server/steam/openid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Steam 공식 로그인 페이지로 이동 (비밀번호는 Steam 사이트에서만 입력) */
export function GET(req: NextRequest) {
  if (!steamSessionSecret()) {
    return NextResponse.redirect(new URL('/wishlist?steam=not_configured', req.url), 303);
  }
  return NextResponse.redirect(loginUrl(siteOrigin(req.nextUrl.origin)), 303);
}
