import { NextResponse } from 'next/server';
import { steamSessionSecret } from '@/lib/steamSession';
import { currentSteamId } from '@/server/steam/session';
import { hasSteamApiKey, steamProfile } from '@/server/steam/account';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  if (!steamSessionSecret()) return NextResponse.json({ configured: false, connected: false }, { headers });
  const id = await currentSteamId();
  if (!id) return NextResponse.json({ configured: true, connected: false, libraryAvailable: hasSteamApiKey() }, { headers });
  return NextResponse.json({ configured: true, connected: true, profile: await steamProfile(id), libraryAvailable: hasSteamApiKey() }, { headers });
}
