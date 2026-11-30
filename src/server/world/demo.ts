import { toDay, type DayNum } from '@/lib/date';
import { CATALOG, SEQUELS } from '../data/catalog';
import { buildSeries, statsAt, type GameSeries } from '../data/generator';
import { allOccurrences } from '../data/events';
import type { World } from './types';

const cache = new Map<string, World>();

/**
 * 데모 World (가상 데이터)
 * @param today 가격 이력 생성 종료일
 * @param anchor 데모 시나리오(짧은 추적 기간)의 기준일
 */
export function demoWorld(today: DayNum, anchor: DayNum = today): World {
  const key = `demo:${today}:${anchor}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const series = new Map<string, GameSeries>();
  for (const g of CATALOG) {
    if (toDay(g.releaseDate) > today) continue;
    series.set(g.id, buildSeries(g, today, anchor));
  }
  const w: World = {
    mode: 'demo',
    version: key,
    today,
    games: CATALOG,
    byId: new Map(CATALOG.map((g) => [g.id, g])),
    series,
    occurrences: allOccurrences(),
    sequels: SEQUELS,
    statsAt: (g, day) => statsAt(g, day),
  };
  cache.set(key, w);
  if (cache.size > 6) cache.delete(cache.keys().next().value!);
  return w;
}
