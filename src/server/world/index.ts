import 'server-only';
import { toDay, todayIso } from '@/lib/date';
import { getDb } from '../db/client';
import { getServerConfig } from '../config';
import { demoWorld } from './demo';
import { loadLiveWorld } from './live';
import type { World } from './types';

/**
 * 요청마다 외부 API를 호출하지 않는다. 실데이터 모드는 DB에서 읽은 결과를 짧게(기본 5분) 캐시한다.
 */
let cached: { w: World; at: number } | null = null;
let lastError: string | null = null;
const TTL = Number(process.env.WORLD_CACHE_SECONDS ?? 300) * 1000;

export async function getWorld(): Promise<World> {
  const cfg = getServerConfig();
  if (cfg.mode !== 'live') return demoWorld(toDay(todayIso()));
  if (cached && Date.now() - cached.at < TTL) return cached.w;
  try {
    const w = await loadLiveWorld(getDb());
    cached = { w, at: Date.now() };
    lastError = null;
    return w;
  } catch (e) {
    lastError = (e as Error).message;
    if (cached) return cached.w; // 일시 장애 시 마지막 정상 데이터 사용
    throw new Error(`실데이터를 불러오지 못했습니다: ${lastError}`);
  }
}

export function invalidateWorld() {
  cached = null;
}

export function getWorldError() {
  return lastError;
}

export type { World } from './types';
