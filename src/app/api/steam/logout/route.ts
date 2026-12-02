import { NextResponse } from 'next/server';
import { STEAM_COOKIE } from '@/lib/steamSession';
import { currentSteamId } from '@/server/steam/session';
import { forgetSteamCache } from '@/server/steam/account';

export const runtime = 'nodejs';

/** 연결 해제: 쿠키와 메모리 캐시 삭제 */
export async function POST() {
  const id = await currentSteamId();
  if (id) forgetSteamCache(id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(STEAM_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
