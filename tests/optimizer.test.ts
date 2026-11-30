import { describe, expect, it } from 'vitest';
import type { HorizonPrediction } from '@/lib/types';
import { optimizePlan, PRIORITY_VALUE } from '@/lib/optimizer';

const hp = (days: number, current: number, min: number, p: number): HorizonPrediction => ({
  days, expectedMin: min, rangeLow: min, rangeHigh: current, median: min, expectedDiscount: 0, probCheaper: p, probNewAtl: 0, probDeep: 0,
  expectedSavings: current - min, confidence: 50, bestWindow: p >= 0.5 ? { start: '2026-12-18', end: '2027-01-01', label: 'Steam 겨울 할인', prob: p } : undefined,
});
const game = (id: string, price: number, min: number, p: number, priority: number) => ({
  id, title: id, currentPrice: price, priority, horizons: [7, 30, 60, 90].map((d) => hp(d, price, min, p)),
});

const games = [
  game('a', 60000, 30000, 0.9, 5), // 대기 유리
  game('b', 20000, 19500, 0.2, 4), // 지금 구매
  game('c', 50000, 49000, 0.3, 1),
  game('d', 40000, 20000, 0.8, 2),
];

describe('구매 최적화', () => {
  it('예산을 넘지 않는다', () => {
    for (const budget of [0, 10000, 30000, 50000, 80000, 200000]) {
      const r = optimizePlan({ games, budget, horizonDays: 30, conservative: false, today: '2026-12-01' });
      expect(r.budgetUsed).toBeLessThanOrEqual(budget);
    }
  });
  it('예산이 늘면 선택된 우선순위 가치가 줄지 않는다', () => {
    let prev = -1;
    for (const budget of [0, 20000, 40000, 60000, 90000, 150000]) {
      const r = optimizePlan({ games, budget, horizonDays: 30, conservative: false, today: '2026-12-01' });
      const v = r.items.filter((i) => i.action !== 'skip').reduce((a, i) => a + PRIORITY_VALUE[i.priority], 0);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
  it('할인 가능성이 높고 절약 폭이 크면 대기, 아니면 지금 구매로 분류한다', () => {
    const r = optimizePlan({ games, budget: 1_000_000, horizonDays: 30, conservative: false, today: '2026-12-01' });
    expect(r.items.find((i) => i.id === 'a')!.action).toBe('wait');
    expect(r.items.find((i) => i.id === 'b')!.action).toBe('buy_now');
    expect(r.totalNow).toBe(170000);
    expect(r.planCost).toBe(30000 + 20000 + 50000 + 20000);
    expect(r.savings).toBe(r.totalNow - r.planCost);
  });
  it('예산이 부족하면 우선순위가 높은 게임을 먼저 담는다', () => {
    const r = optimizePlan({ games, budget: 32000, horizonDays: 30, conservative: false, today: '2026-12-01' });
    expect(r.items.find((i) => i.id === 'a')!.action).not.toBe('skip');
    expect(r.items.find((i) => i.id === 'c')!.action).toBe('skip');
  });
  it('보수적 계산은 대기 게임도 현재가로 예산을 잡는다', () => {
    const r = optimizePlan({ games: [games[0]], budget: 40000, horizonDays: 30, conservative: true, today: '2026-12-01' });
    expect(r.items[0].action).toBe('skip');
    const r2 = optimizePlan({ games: [games[0]], budget: 40000, horizonDays: 30, conservative: false, today: '2026-12-01' });
    expect(r2.items[0].action).toBe('wait');
  });
  it('월별 계획은 예상 구매일 기준으로 묶인다', () => {
    const r = optimizePlan({ games, budget: 1_000_000, horizonDays: 30, conservative: false, today: '2026-12-01' });
    expect(r.months.map((m) => m.month)).toEqual(['2026-12']);
    expect(r.months[0].total).toBe(r.planCost);
  });
});
