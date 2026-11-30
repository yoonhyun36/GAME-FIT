import { NextResponse, type NextRequest } from 'next/server';
import { CATALOG } from '@/server/data/catalog';

const IDS = new Set(CATALOG.map((g) => g.id));

/** 존재하지 않는 게임 상세 주소는 스트리밍 시작 전에 404 상태로 응답한다 */
export function middleware(req: NextRequest) {
  const id = decodeURIComponent(req.nextUrl.pathname.split('/')[2] ?? '');
  if (!IDS.has(id)) {
    return NextResponse.rewrite(new URL('/game-not-found', req.url), { status: 404 });
  }
  return NextResponse.next();
}

export const config = { matcher: ['/game/:id'] };
