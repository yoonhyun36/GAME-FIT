import 'server-only';
import { toDay, todayIso } from '@/lib/date';
import { getDb, resetDb } from '../db/client';
import { getServerConfig } from '../config';
import { demoWorld } from './demo';
import { loadLiveWorld } from './live';
import type { World } from './types';

/**
 * 요청마다 외부 API를 호출하지 않는다. 실데이터 모드는 DB에서 읽은 결과를 짧게(기본 5분) 캐시한다.
 */
let cached: { w: World; at: number } | null = null;
let inflight: Promise<World> | null = null;
let lastError: string | null = null;
const instanceStartedAt = new Date().toISOString();
let lastLoadMs: number | null = null;
let loads = 0;
const TTL = Number(process.env.WORLD_CACHE_SECONDS ?? 300) * 1000;

export async function getWorld(): Promise<World> {
  const cfg = getServerConfig();
  if (cfg.mode !== 'live') return demoWorld(toDay(todayIso()));
  if (cached && Date.now() - cached.at < TTL) return cached.w;
  // 같은 시점에 여러 곳(레이아웃·페이지)이 요청해도 DB 로드는 한 번만
  if (!inflight) {
    const t0 = Date.now();
    inflight = loadLiveWorld(getDb())
      .then((w) => {
        cached = { w, at: Date.now() };
        lastLoadMs = Date.now() - t0;
        loads++;
        lastError = null;
        return w;
      })
      .catch((e) => {
        lastError = (e as Error).message;
        if (/시간 초과/.test(lastError)) resetDb(); // 멈춘 연결 폐기
        throw e;
      })
      .finally(() => {
        inflight = null;
      });
  }
  try {
    return await inflight;
  } catch (e) {
    if (cached) return cached.w; // 일시 장애 시 마지막 정상 데이터 사용
    throw new Error(`실데이터를 불러오지 못했습니다: ${(e as Error).message}`);
  }
}

export function invalidateWorld() {
  cached = null;
}

/** 진단용: 이 서버 인스턴스의 시작 시각·DB 로드 횟수·마지막 로드 시간 */
export function worldStats() {
  return { instanceStartedAt, loads, lastLoadMs, cacheAgeSec: cached ? Math.round((Date.now() - cached.at) / 1000) : null, lastError };
}

export function getWorldError() {
  return lastError;
}

export type { World } from './types';
