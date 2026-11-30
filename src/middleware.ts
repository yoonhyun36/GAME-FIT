import { NextResponse, type NextRequest } from 'next/server';
import { CATALOG } from '@/server/data/catalog';
import { ADMIN_COOKIE, verifyAdminToken } from '@/lib/adminToken';

const DEMO_IDS = new Set(CATALOG.map((g) => g.id));
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;

  // 관리자 영역 보호 (로그인 페이지·로그인 API 제외)
  if ((path.startsWith('/admin') && path !== '/admin/login') || (path.startsWith('/api/admin') && path !== '/api/admin/login')) {
    const ok = await verifyAdminToken(process.env.ADMIN_SESSION_SECRET, req.cookies.get(ADMIN_COOKIE)?.value);
    if (!ok) {
      if (path.startsWith('/api/')) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
      const url = req.nextUrl.clone();
      url.pathname = '/admin/login';
      url.search = '';
      return NextResponse.redirect(url);
    }
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }

  // 게임 상세: 데모 모드는 카탈로그에 없는 주소를 스트리밍 전에 404 로 응답.
  // 실데이터 모드는 운영자가 게임을 추가할 수 있으므로 형식만 검사하고 페이지에서 판단한다.
  if (path.startsWith('/game/')) {
    const id = decodeURIComponent(path.split('/')[2] ?? '');
    const live = (process.env.DATA_MODE ?? '').toLowerCase() === 'live' && !!process.env.DATABASE_URL;
    if (!SLUG.test(id) || (!live && !DEMO_IDS.has(id))) {
      return NextResponse.rewrite(new URL('/game-not-found', req.url), { status: 404 });
    }
  }
  return NextResponse.next();
}

export const config = { matcher: ['/game/:id', '/admin', '/admin/:path*', '/api/admin/:path*'] };
