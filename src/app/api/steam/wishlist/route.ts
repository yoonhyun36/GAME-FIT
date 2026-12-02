import { NextResponse } from 'next/server';
import { currentSteamId } from '@/server/steam/session';
import { steamWishlist } from '@/server/steam/account';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  const id = await currentSteamId();
  if (!id) return NextResponse.json({ error: 'Steam 계정이 연결되지 않았습니다' }, { status: 401, headers });
  try {
    return NextResponse.json(await steamWishlist(id), { headers });
  } catch {
    return NextResponse.json({ error: 'Steam 에서 정보를 가져오지 못했습니다. 잠시 후 다시 시도하세요.' }, { status: 502, headers });
  }
}
