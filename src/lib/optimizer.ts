import type { HorizonPrediction } from './types';
import { addDays } from './date';
import { horizonFor } from './recommend';

/**
 * 구매 최적화 (예산 제약 하 구매 조합 + 시점 계획)
 * 1) 게임별로 '지금 구매'와 '할인 대기' 중 기대 비용이 낮은 행동을 고른다 (대기는 절약 기대치·확률 기준 충족 시).
 * 2) 우선순위 가중치 합을 최대화하는 0/1 배낭 문제를 동적 계획법으로 풀어 예산 내 조합을 선택한다.
 *    (동점이면 총비용이 낮은 조합)
 * 3) 선택된 게임을 예상 구매 시점 기준 월별로 묶어 타임라인을 만든다.
 */

export interface OptimizerGame {
  id: string;
  title: string;
  currentPrice: number;
  priority: number; // 1~5
  horizons: HorizonPrediction[];
  /** false 면 가격 이력 부족 → 대기 이점을 추정하지 않고 현재가 기준으로 계획 */
  predictionAvailable?: boolean;
}

export interface OptimizerInput {
  games: OptimizerGame[];
  budget: number;
  horizonDays: number;
  conservative: boolean;
  today: string;
}

export interface PlanItem {
  id: string;
  title: string;
  action: 'buy_now' | 'wait' | 'skip';
  priority: number;
  currentPrice: number;
  plannedPrice: number;
  budgetCost: number;
  expectedDate: string;
  window?: { start: string; end: string; label: string; prob: number };
  probCheaper: number;
  savings: number;
  reason: string;
}

export interface PlanResult {
  items: PlanItem[];
  totalNow: number;
  planCost: number;
  planWorstCase: number;
  savings: number;
  budget: number;
  budgetUsed: number;
  skippedCount: number;
  months: { month: string; total: number; items: PlanItem[] }[];
}

export const PRIORITY_VALUE: Record<number, number> = { 5: 16, 4: 8, 3: 4, 2: 2, 1: 1 };

export function optimizePlan(input: OptimizerInput): PlanResult {
  const { games, budget, horizonDays, conservative, today } = input;
  const decided = games.map((g) => {
    const h = horizonFor(g.horizons, horizonDays);
    const savingsPct = g.currentPrice > 0 ? h.expectedSavings / g.currentPrice : 0;
    const noPred = g.predictionAvailable === false;
    const wait = !noPred && h.days > 0 && h.probCheaper >= 0.5 && savingsPct >= 0.08;
    const plannedPrice = wait ? h.expectedMin : g.currentPrice;
    const date = wait ? h.bestWindow?.start ?? addDays(today, Math.round(h.days / 2)) : today;
    const item: PlanItem = {
      id: g.id,
      title: g.title,
      action: wait ? 'wait' : 'buy_now',
      priority: g.priority,
      currentPrice: g.currentPrice,
      plannedPrice,
      budgetCost: wait && conservative ? g.currentPrice : plannedPrice,
      expectedDate: date,
      window: wait ? h.bestWindow : undefined,
      probCheaper: h.probCheaper,
      savings: g.currentPrice - plannedPrice,
      reason: noPred
        ? '가격 이력이 부족해 할인 대기 효과를 추정하지 않음 (현재가 기준)'
        : wait
        ? `${horizonDays}일 내 현재가보다 저렴해질 확률 ${Math.round(h.probCheaper * 100)}% · 평균 ${Math.round(savingsPct * 100)}% 절약 예상`
        : h.probCheaper < 0.5
          ? '추가 할인 가능성이 낮아 지금 구매가 유리할 것으로 예상'
          : '예상 절약 폭이 작아(8% 미만) 지금 구매해도 무방',
    };
    return item;
  });

  // 0/1 배낭: minCost[v] = 가치 v 를 달성하는 최소 비용
  const values = decided.map((d) => PRIORITY_VALUE[d.priority] ?? 1);
  const totalV = values.reduce((a, b) => a + b, 0);
  const INF = Number.POSITIVE_INFINITY;
  const minCost = new Array<number>(totalV + 1).fill(INF);
  minCost[0] = 0;
  const choice: Uint8Array[] = decided.map(() => new Uint8Array(totalV + 1));
  decided.forEach((d, i) => {
    const val = values[i];
    for (let v = totalV; v >= val; v--) {
      const c = minCost[v - val] + d.budgetCost;
      if (c < minCost[v]) {
        minCost[v] = c;
        choice[i][v] = 1;
      }
    }
  });
  let bestV = 0;
  for (let v = totalV; v >= 0; v--) if (minCost[v] <= budget) { bestV = v; break; }
  // 역추적
  const chosen = new Set<number>();
  let v = bestV;
  for (let i = decided.length - 1; i >= 0 && v > 0; i--) {
    if (choice[i][v]) {
      chosen.add(i);
      v -= values[i];
    }
  }
  const items = decided.map((d, i) =>
    chosen.has(i) ? d : { ...d, action: 'skip' as const, reason: '예산 한도로 이번 계획에서 보류 (우선순위가 더 높은 게임 우선)' },
  );
  const active = items.filter((i) => i.action !== 'skip');
  const months = new Map<string, PlanItem[]>();
  for (const it of active) {
    const m = it.expectedDate.slice(0, 7);
    if (!months.has(m)) months.set(m, []);
    months.get(m)!.push(it);
  }
  return {
    items,
    totalNow: games.reduce((a, g) => a + g.currentPrice, 0),
    planCost: active.reduce((a, i) => a + i.plannedPrice, 0),
    planWorstCase: active.reduce((a, i) => a + i.currentPrice, 0),
    savings: active.reduce((a, i) => a + i.savings, 0),
    budget,
    budgetUsed: active.reduce((a, i) => a + i.budgetCost, 0),
    skippedCount: items.length - active.length,
    months: [...months.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, list]) => ({ month, items: list, total: list.reduce((a, i) => a + i.plannedPrice, 0) })),
  };
}
