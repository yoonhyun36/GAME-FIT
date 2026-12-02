import 'server-only';
import { cookies } from 'next/headers';
import { STEAM_COOKIE, readSteamSession, steamSessionSecret } from '@/lib/steamSession';

/** 요청 쿠키에서 서명 확인된 SteamID 를 꺼낸다 (없거나 위조면 null) */
export async function currentSteamId(): Promise<string | null> {
  const jar = await cookies();
  return readSteamSession(steamSessionSecret(), jar.get(STEAM_COOKIE)?.value);
}
