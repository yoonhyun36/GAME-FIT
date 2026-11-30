import { roundPrice } from './format';

export interface SurvivalLike {
  grid: number[];
  survival: number[][]; // [day-1][gridIndex]
  basePrice: number;
  currentPrice: number;
}

function gridIndexFor(p: SurvivalLike, target: number): number {
  for (let j = 0; j < p.grid.length; j++) {
    if (roundPrice(p.basePrice * (1 - p.grid[j] / 100)) <= target) return j;
  }
  return -1;
}

/** day 일 이내에 목표 가격 이하가 될 확률 (시뮬레이션) */
export function probReach(p: SurvivalLike, target: number, day: number): number {
  if (target >= p.currentPrice) return 1;
  const j = gridIndexFor(p, target);
  if (j < 0) return 0;
  const d = Math.max(1, Math.min(day, p.survival.length));
  return p.survival[d - 1][j];
}

/** 목표 가격 도달 확률이 threshold 이상이 되는 첫 날 */
export function daysToReach(p: SurvivalLike, target: number, threshold = 0.5): number | null {
  if (target >= p.currentPrice) return 0;
  const j = gridIndexFor(p, target);
  if (j < 0) return null;
  for (let d = 1; d <= p.survival.length; d++) if (p.survival[d - 1][j] >= threshold) return d;
  return null;
}

/** 이 가격 이하로 떨어지려면 필요한 할인율 */
export function requiredDiscount(base: number, target: number) {
  return Math.max(0, Math.round((1 - target / base) * 100));
}
