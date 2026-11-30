import type { BacktestMetrics, BacktestReport, ModelId } from '@/lib/types';
import { fromDay, type DayNum } from '@/lib/date';
import { recommend } from '@/lib/recommend';
import { buildDataset, type GameView } from './dataset';
import { MODEL_CONFIGS, firstLikelyDropDay, predictCore, summarizeHorizon } from './model';
import type { World } from '../world/types';

/**
 * 시간 순서 백테스트 (walk-forward)
 * ------------------------------------------------------------
 * - 각 기준일(cutoff)마다 그 날까지의 데이터만으로 데이터셋을 새로 구성해 예측한다.
 * - 정답은 cutoff 이후 h일 동안의 실제(데모) 최저가.
 * - 선정 구간(앞쪽 1년)에서 모델을 고르고, 검증 구간(뒤쪽 1년)의 성능을 별도로 공개한다.
 *   → 모델 선택에 검증 구간 결과가 사용되지 않는다.
 * 주의: 데모 모드에서는 가상 데이터로 실행되므로 실제 시장 성능이 아니다.
 */

interface Row {
  model: ModelId | 'naive' | 'seasonal';
  cutoff: DayNum;
  gameId: string;
  short: boolean;
  base: number;
  current: number;
  predMin: number;
  actualMin: number;
  prob: number;
  actualDrop: boolean;
  predDay: number | null;
  actualDay: number | null;
  /** 추천을 따랐을 때 지불 가격 */
  strategyPrice: number;
  waited: boolean;
}

/** 대기 추천이면 '예상 최저가 이하로 떨어진 첫날' 또는 기간 마지막 날 구매, 아니면 즉시 구매 */
function strategyPrice(v: GameView, today: DayNum, h: number, wait: boolean, target: number): number {
  if (!wait) return v.currentPrice;
  const s = v.series;
  let last = v.currentPrice;
  for (let d = 1; d <= h; d++) {
    const day = v.cutoff + d;
    if (day > today) break;
    last = s.bestPrice[day - s.trackStart];
    if (last <= target) return last;
  }
  return last;
}

const HORIZON = 30;
const STEP = 14;

function actualOutcome(v: GameView, today: DayNum, h: number) {
  const s = v.series;
  let mn = v.currentPrice;
  let first: number | null = null;
  for (let d = 1; d <= h; d++) {
    const day = v.cutoff + d;
    if (day > today) break;
    const p = s.bestPrice[day - s.trackStart];
    if (p < mn) mn = p;
    if (first === null && p < v.currentPrice) first = d;
  }
  return { min: mn, drop: first !== null, day: first };
}

function seasonalNaive(v: GameView, h: number) {
  // 작년 같은 기간의 최저가 패턴을 그대로 반복한다고 가정 (단순 과거 할인 패턴 모델)
  const s = v.series;
  const from = v.cutoff - 364;
  if (from < s.trackStart) return { min: v.currentPrice, prob: 0, day: null as number | null };
  const refBase = s.bestPrice[from - s.trackStart];
  let mn = Infinity;
  let first: number | null = null;
  for (let d = 1; d <= h; d++) {
    const p = s.bestPrice[from + d - s.trackStart];
    if (p < mn) mn = p;
    if (first === null && p < refBase) first = d;
  }
  const minPrice = Math.min(v.currentPrice, mn);
  return { min: minPrice, prob: minPrice < v.currentPrice ? 1 : 0, day: minPrice < v.currentPrice ? first : null };
}

function metrics(rows: Row[], model: Row['model'], label: string): BacktestMetrics {
  const r = rows.filter((x) => x.model === model);
  const n = r.length || 1;
  const mae = r.reduce((a, x) => a + Math.abs(x.predMin - x.actualMin), 0) / n;
  const maePct = (r.reduce((a, x) => a + Math.abs(x.predMin - x.actualMin) / x.base, 0) / n) * 100;
  const dir = r.reduce((a, x) => a + ((x.prob >= 0.5) === x.actualDrop ? 1 : 0), 0) / n;
  const brier = r.reduce((a, x) => a + (x.prob - (x.actualDrop ? 1 : 0)) ** 2, 0) / n;
  const timing = r.filter((x) => x.predDay !== null && x.actualDay !== null);
  const bins = Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, hi: (i + 1) / 10, p: 0, o: 0, c: 0 }));
  for (const x of r) {
    const b = bins[Math.min(9, Math.floor(x.prob * 10))];
    b.p += x.prob;
    b.o += x.actualDrop ? 1 : 0;
    b.c++;
  }
  const waits = r.filter((x) => x.waited);
  const short = r.filter((x) => x.short);
  const long = r.filter((x) => !x.short);
  const segMae = (s: Row[]) => (s.length ? s.reduce((a, x) => a + Math.abs(x.predMin - x.actualMin), 0) / s.length : null);
  return {
    modelId: model,
    label,
    n: r.length,
    mae,
    maePct,
    directionAccuracy: dir,
    brier,
    timingErrorDays: timing.length ? timing.reduce((a, x) => a + Math.abs(x.predDay! - x.actualDay!), 0) / timing.length : null,
    timingN: timing.length,
    calibration: bins.map((b) => ({ bin: `${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}%`, predicted: b.c ? b.p / b.c : 0, observed: b.c ? b.o / b.c : 0, count: b.c })),
    shortHistoryMae: segMae(short),
    longHistoryMae: segMae(long),
    strategySavings: r.length ? r.reduce((a, x) => a + (x.current - x.strategyPrice), 0) / r.length : null,
    strategySavingsPct: r.length ? (r.reduce((a, x) => a + (x.current - x.strategyPrice) / Math.max(1, x.current), 0) / r.length) * 100 : null,
    waitShare: r.length ? waits.length / r.length : null,
    waitSuccessRate: waits.length ? waits.filter((x) => x.strategyPrice < x.current).length / waits.length : null,
  };
}

const LABELS: Record<Row['model'], string> = {
  A: '모델 A · 자체 가격 기록',
  B: '모델 B · 자체 + 동일 퍼블리셔',
  C: '모델 C · 자체 + 유사 게임',
  D: '모델 D · 종합 모델',
  naive: '기준선 · 현재가 유지',
  seasonal: '기준선 · 작년 동기 패턴 반복',
};

const MIN_ROWS = 60;

export function runBacktest(world: World): BacktestReport {
  const today = world.today;
  const minHistory = world.mode === 'live' ? world.live?.minHistoryDays ?? 90 : 14;
  const last = today - HORIZON;
  const first = today - 730;
  const rows: Row[] = [];
  const cutoffs: DayNum[] = [];
  for (let c = first; c <= last; c += STEP) cutoffs.push(c);
  const used: DayNum[] = [];
  for (const c of cutoffs) {
    const ds = buildDataset(world, c);
    let any = false;
    for (const v of ds.list) {
      if (v.ageDays < 14 || v.trackDays < minHistory) continue;
      any = true;
      const out = actualOutcome(v, today, HORIZON);
      const short = v.trackDays < 365;
      const common = { cutoff: c, gameId: v.id, short, base: v.base, current: v.currentPrice, actualMin: out.min, actualDrop: out.drop, actualDay: out.day };
      for (const m of ['A', 'B', 'C', 'D'] as ModelId[]) {
        const core = predictCore(ds, v.id, MODEL_CONFIGS[m], { maxDay: HORIZON });
        const hp = summarizeHorizon(core, HORIZON);
        const rec = recommend({ currentPrice: v.currentPrice, basePrice: v.base, atlPrice: v.atlPrice, currentDiscount: v.currentPct, today: fromDay(c) }, hp);
        const waited = rec.status === 'wait';
        rows.push({ ...common, model: m, predMin: hp.expectedMin, prob: hp.probCheaper, predDay: firstLikelyDropDay(core, HORIZON), waited, strategyPrice: strategyPrice(v, today, HORIZON, waited, hp.expectedMin) });
      }
      rows.push({ ...common, model: 'naive', predMin: v.currentPrice, prob: 0, predDay: null, waited: false, strategyPrice: v.currentPrice });
      const sn = seasonalNaive(v, HORIZON);
      const snWait = sn.min <= v.currentPrice * 0.85;
      rows.push({ ...common, model: 'seasonal', predMin: sn.min, prob: sn.prob, predDay: sn.day, waited: snWait, strategyPrice: strategyPrice(v, today, HORIZON, snWait, sn.min) });
    }
    if (any) used.push(c);
  }
  const perModel = rows.filter((r) => r.model === 'D').length;
  // 데모: 앞 1년 선정 / 뒤 1년 검증. 실데이터: 사용 가능한 기준일을 시간 순으로 반분
  const split = world.mode === 'demo' ? today - 365 : used.length ? used[Math.floor(used.length / 2)] : today;
  const sel = rows.filter((r) => r.cutoff < split);
  const test = rows.filter((r) => r.cutoff >= split);
  const models: Row['model'][] = ['A', 'B', 'C', 'D', 'naive', 'seasonal'];
  const selection = models.map((m) => metrics(sel, m, LABELS[m]));
  const testM = models.map((m) => metrics(test, m, LABELS[m]));
  const enough = perModel >= MIN_ROWS && sel.length > 0 && test.length > 0;
  const candidates = selection.filter((m) => ['A', 'B', 'C', 'D'].includes(m.modelId as string) && m.n > 0);
  candidates.sort((a, b) => a.mae - b.mae || a.brier - b.brier);
  const chosen = enough ? candidates[0] : undefined;
  const selCut = used.filter((c) => c < split);
  const testCut = used.filter((c) => c >= split);
  const period = (list: DayNum[]) => ({ from: list.length ? fromDay(list[0]) : '-', to: list.length ? fromDay(list[list.length - 1]) : '-', cutoffs: list.length });
  return {
    status: enough ? 'ok' : 'insufficient',
    dataMode: world.mode,
    rowsAvailable: perModel,
    minRowsRequired: MIN_ROWS,
    generatedFor: fromDay(today),
    horizon: HORIZON,
    selectionPeriod: period(selCut),
    testPeriod: period(testCut),
    selection,
    test: testM,
    selectedModel: (chosen?.modelId as ModelId | undefined) ?? 'D',
    selectionReason: chosen
      ? `선정 구간에서 ${HORIZON}일 누적 최저가 평균 절대 오차(MAE)가 가장 낮은 모델(${chosen.label}, MAE ₩${Math.round(chosen.mae).toLocaleString('ko-KR')})을 선택했습니다. 검증 구간 결과는 선택에 사용하지 않았습니다.`
      : `검증 가능한 예측이 ${perModel}건으로 최소 기준(${MIN_ROWS}건)에 못 미쳐 모델을 선정하지 않았습니다. 기본값으로 모델 D(종합 모델)를 사용하며, 이는 실데이터로 검증된 선택이 아닙니다.`,
    isSyntheticData: world.mode === 'demo',
    leakageChecks: [
      '기준일마다 그 날까지의 가격 이력만 담은 데이터셋을 새로 구성 (미래 가격 미포함)',
      '기준일 이후 출시되었거나 추적이 시작된 게임은 유사 게임 후보에서 제외',
      '이용자 수·리뷰 수 등 통계는 기준일 시점 값만 사용 (시점 값이 없으면 유사도 계산에서 제외)',
      '할인 행사는 기준일 이전에 공지된 일정만 확정 일정으로 사용, 나머지는 과거 반복 패턴으로 추정',
      'DLC·후속작 일정은 기준일 이전 공지분만 사용',
      '모델 선택은 선정 구간 결과만 사용, 검증 구간은 공개용 성능 측정에만 사용',
      '서비스에서 생성한 예측은 predictions 테이블에 원본 그대로 저장(수정·삭제 차단)하고, 실제 결과는 prediction_results 에 별도 기록',
    ],
  };
}
