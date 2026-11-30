import type { BacktestMetrics, BacktestReport, ModelId } from '@/lib/types';
import { fromDay, type DayNum } from '@/lib/date';
import { buildDataset, getAllSeries, type GameView } from './dataset';
import { MODEL_CONFIGS, firstLikelyDropDay, predictCore, summarizeHorizon } from './model';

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

export function runBacktest(today: DayNum): BacktestReport {
  getAllSeries(today); // 전체 이력 1회 생성 (정답 계산용)
  const last = today - HORIZON;
  const first = today - 730;
  const split = today - 365;
  const rows: Row[] = [];
  const cutoffs: DayNum[] = [];
  for (let c = first; c <= last; c += STEP) cutoffs.push(c);
  for (const c of cutoffs) {
    const ds = buildDataset(c, today);
    for (const v of ds.list) {
      if (v.ageDays < 14 || v.trackDays < 14) continue;
      const out = actualOutcome(v, today, HORIZON);
      const short = v.trackDays < 365;
      const common = { cutoff: c, gameId: v.id, short, base: v.base, current: v.currentPrice, actualMin: out.min, actualDrop: out.drop, actualDay: out.day };
      for (const m of ['A', 'B', 'C', 'D'] as ModelId[]) {
        const core = predictCore(ds, v.id, MODEL_CONFIGS[m], { maxDay: HORIZON });
        const hp = summarizeHorizon(core, HORIZON);
        rows.push({ ...common, model: m, predMin: hp.expectedMin, prob: hp.probCheaper, predDay: firstLikelyDropDay(core, HORIZON) });
      }
      rows.push({ ...common, model: 'naive', predMin: v.currentPrice, prob: 0, predDay: null });
      const sn = seasonalNaive(v, HORIZON);
      rows.push({ ...common, model: 'seasonal', predMin: sn.min, prob: sn.prob, predDay: sn.day });
    }
  }
  const sel = rows.filter((r) => r.cutoff < split);
  const test = rows.filter((r) => r.cutoff >= split);
  const models: Row['model'][] = ['A', 'B', 'C', 'D', 'naive', 'seasonal'];
  const selection = models.map((m) => metrics(sel, m, LABELS[m]));
  const testM = models.map((m) => metrics(test, m, LABELS[m]));
  const candidates = selection.filter((m) => ['A', 'B', 'C', 'D'].includes(m.modelId as string));
  candidates.sort((a, b) => a.mae - b.mae || a.brier - b.brier);
  const chosen = candidates[0];
  const selCut = cutoffs.filter((c) => c < split);
  const testCut = cutoffs.filter((c) => c >= split);
  return {
    generatedFor: fromDay(today),
    horizon: HORIZON,
    selectionPeriod: { from: fromDay(selCut[0]), to: fromDay(selCut[selCut.length - 1]), cutoffs: selCut.length },
    testPeriod: { from: fromDay(testCut[0]), to: fromDay(testCut[testCut.length - 1]), cutoffs: testCut.length },
    selection,
    test: testM,
    selectedModel: chosen.modelId as ModelId,
    selectionReason: `선정 구간에서 ${HORIZON}일 누적 최저가 평균 절대 오차(MAE)가 가장 낮은 모델(${chosen.label}, MAE ₩${Math.round(chosen.mae).toLocaleString('ko-KR')})을 선택했습니다. 검증 구간 결과는 선택에 사용하지 않았습니다.`,
    isSyntheticData: true,
    leakageChecks: [
      '기준일마다 그 날까지의 가격 이력만 담은 데이터셋을 새로 구성 (미래 가격 미포함)',
      '기준일 이후 출시되었거나 추적이 시작된 게임은 유사 게임 후보에서 제외',
      '이용자 수·리뷰 수 등 통계는 기준일 시점 값을 사용',
      '할인 행사는 기준일 이전에 공지된 일정만 확정 일정으로 사용, 나머지는 과거 반복 패턴으로 추정',
      'DLC·후속작 일정은 기준일 이전 공지분만 사용',
      '모델 선택은 선정 구간 결과만 사용, 검증 구간은 공개용 성능 측정에만 사용',
    ],
  };
}
