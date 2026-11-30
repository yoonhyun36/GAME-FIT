import type {
  ConfidenceView,
  DataSufficiency,
  FactorView,
  HorizonPrediction,
  ModelId,
  OpportunityView,
  PredictionResult,
  SourceWeights,
} from '@/lib/types';
import { fromDay, toDay, type DayNum } from '@/lib/date';
import { krwPlain, roundPrice } from '@/lib/format';
import { CATALOG, SEQUELS } from '../data/catalog';
import { knownEvents, SERIES_BY_ID } from '../data/events';
import { GROUP_LABEL, MONTH, groupOf, type Dataset, type GameView, type Group, type Obs } from './dataset';
import { similarGames, type SimilarEntry } from './similarity';

/**
 * 규칙 기반 복합 가격 예측 모델
 * ------------------------------------------------------------
 * 1) 미래 '할인 기회'를 나열한다: 플랫폼 행사(확정/예측), 퍼블리셔 세일, 일반 할인(갱신 과정),
 *    출시 기념일·DLC·후속작 출시(외부 요인)
 * 2) 각 기회의 참여 확률과 할인 깊이를 추정한다.
 *    - 자체 이력 추정치와 사전 정보(퍼블리셔·개발사·시리즈·유사 게임·시장)를 가중 결합
 *    - 자체 관측치 수 n 에 대해 w_own = n / (n + k) × 규칙성 보정
 *      → 자체 기록이 적을수록 유사 게임 비중이 커지고, 반복 패턴이 뚜렷할수록 자체 비중이 커진다.
 *    - 사전 정보는 '출시 후 경과 개월' 기준으로 정규화하여, 같은 수명주기 시점의 데이터만 비교한다.
 * 3) 기간 [오늘, 오늘+d] 의 최대 할인율 M_d 분포를 계산한다.
 *      P(M_d >= x) = 1 - [현재 할인 < x] × Π_i (1 - 시작확률_i(d) × 참여확률_i × P(깊이_i >= x))
 *    d 가 커질수록 각 항이 단조 증가하므로 더 긴 기간의 누적 최저가는 절대 더 높아지지 않는다.
 *
 * 머신러닝 확장: 2)의 참여확률·깊이 추정 함수를 학습 모델로 교체하면 동일한 3) 결합 구조를 유지한 채 확장 가능.
 */

export const GRID = [0, 5, 10, 15, 20, 25, 30, 33, 35, 40, 45, 50, 55, 60, 65, 67, 70, 75, 80, 85, 90, 95];

export interface ModelConfig {
  id: ModelId;
  name: string;
  description: string;
  usePublisher: boolean;
  usePublisherSales: boolean;
  useDeveloper: boolean;
  useSeries: boolean;
  useSimilar: boolean;
  useMarket: boolean;
  useConfirmations: boolean;
  useExternal: boolean;
  k: number;
}

const OFF = {
  usePublisher: false,
  usePublisherSales: false,
  useDeveloper: false,
  useSeries: false,
  useSimilar: false,
  useMarket: false,
  useConfirmations: false,
  useExternal: false,
};

export const MODEL_CONFIGS: Record<ModelId, ModelConfig> = {
  A: { id: 'A', name: '모델 A', description: '해당 게임의 과거 가격 기록만 활용', ...OFF, k: 3 },
  B: { id: 'B', name: '모델 B', description: '해당 게임 + 동일 퍼블리셔 데이터 활용', ...OFF, usePublisher: true, usePublisherSales: true, k: 3 },
  C: { id: 'C', name: '모델 C', description: '해당 게임 + 유사 게임 데이터 활용 (출시 후 경과 기간 정규화)', ...OFF, useSimilar: true, k: 3 },
  D: {
    id: 'D', name: '모델 D', description: '모든 분석 요소 종합 (퍼블리셔·개발사·시리즈·유사 게임·시장 추세·공지된 행사·외부 요인)',
    usePublisher: true, usePublisherSales: true, useDeveloper: true, useSeries: true, useSimilar: true, useMarket: true, useConfirmations: true, useExternal: true, k: 3,
  },
};

type SourceKey = 'publisher' | 'developer' | 'series' | 'similar' | 'market';
const BASE_W: Record<SourceKey, number> = { similar: 0.4, publisher: 0.22, series: 0.12, developer: 0.1, market: 0.16 };

interface Source {
  key: SourceKey;
  games: { v: GameView; w: number }[];
}

function buildSources(ds: Dataset, t: GameView, cfg: ModelConfig, sim: SimilarEntry[]): Source[] {
  const others = ds.list.filter((o) => o.id !== t.id && o.trackDays >= 60);
  const out: Source[] = [];
  if (cfg.useSimilar && sim.length) out.push({ key: 'similar', games: sim.map((s) => ({ v: ds.games.get(s.id)!, w: s.score })) });
  if (cfg.usePublisher) {
    const g = others.filter((o) => o.game.publisher === t.game.publisher);
    if (g.length) out.push({ key: 'publisher', games: g.map((v) => ({ v, w: 1 })) });
  }
  if (cfg.useDeveloper) {
    const g = others.filter((o) => o.game.developer === t.game.developer);
    if (g.length) out.push({ key: 'developer', games: g.map((v) => ({ v, w: 1 })) });
  }
  if (cfg.useSeries && t.game.series) {
    const g = others.filter((o) => o.game.series === t.game.series);
    if (g.length) out.push({ key: 'series', games: g.map((v) => ({ v, w: 1 })) });
  }
  if (cfg.useMarket && others.length) out.push({ key: 'market', games: others.map((v) => ({ v, w: 1 })) });
  return out;
}

function priorEstimate(sources: Source[], group: Group, ageM: number, kind: 'part' | 'depth') {
  const parts: Partial<Record<SourceKey, number>> = {};
  let num = 0;
  let den = 0;
  for (const s of sources) {
    let est: number | null = null;
    for (const win of [3, 8, 24, 240]) {
      let n = 0, k = 0, dsum = 0, dn = 0;
      for (const { v, w } of s.games) {
        const q = v.agg.query(group, ageM - win, ageM + win);
        n += w * q.n; k += w * q.k; dsum += w * q.ds; dn += w * q.dn;
      }
      const enough = kind === 'part' ? n >= 1.5 || (win === 240 && n > 0) : dn >= 1.5 || (win === 240 && dn > 0);
      if (enough) {
        est = kind === 'part' ? k / n : dsum / dn;
        break;
      }
    }
    if (est !== null) {
      parts[s.key] = est;
      num += BASE_W[s.key] * est;
      den += BASE_W[s.key];
    }
  }
  return { value: den > 0 ? num / den : null, parts };
}

function gapPrior(sources: Source[]): number | null {
  let num = 0, den = 0;
  for (const s of sources) {
    let n2 = 0, d2 = 0;
    for (const { v, w } of s.games) {
      if (v.regularGapMean !== null) { n2 += w * v.regularGapMean; d2 += w; }
    }
    if (d2 > 0) { num += BASE_W[s.key] * (n2 / d2); den += BASE_W[s.key]; }
  }
  return den > 0 ? num / den : null;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

function normCdf(z: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

function lognCdf(x: number, mean: number, cv: number) {
  if (x <= 0) return 0;
  const s2 = Math.log(1 + cv * cv);
  const mu = Math.log(mean) - s2 / 2;
  return normCdf((Math.log(x) - mu) / Math.sqrt(s2));
}

/** 이산 정규 분포로 할인 깊이 분포를 만들고 생존함수 P(D >= GRID[j]) 반환 */
function depthSurvival(mean: number, sd: number): Float64Array {
  const w = new Float64Array(GRID.length);
  let tot = 0;
  for (let j = 1; j < GRID.length; j++) {
    const z = (GRID[j] - mean) / sd;
    w[j] = Math.exp(-0.5 * z * z);
    tot += w[j];
  }
  const s = new Float64Array(GRID.length);
  let acc = 0;
  for (let j = GRID.length - 1; j >= 1; j--) {
    acc += tot > 0 ? w[j] / tot : 0;
    s[j] = acc;
  }
  s[0] = 1;
  return s;
}

function ownDepthStats(list: { age: number; depth: number }[]) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a.age - b.age);
  let num = 0, den = 0;
  sorted.forEach((o, i) => {
    const w = Math.pow(0.6, sorted.length - 1 - i);
    num += w * o.depth;
    den += w;
  });
  const mean = num / den;
  const sd = sorted.length >= 3 ? Math.sqrt(sorted.reduce((a, o) => a + (o.depth - mean) ** 2, 0) / sorted.length) : null;
  let slope: number | null = null;
  if (sorted.length >= 3) {
    const ma = sorted.reduce((a, o) => a + o.age, 0) / sorted.length;
    const md = sorted.reduce((a, o) => a + o.depth, 0) / sorted.length;
    const cov = sorted.reduce((a, o) => a + (o.age - ma) * (o.depth - md), 0);
    const va = sorted.reduce((a, o) => a + (o.age - ma) ** 2, 0);
    slope = va > 0 ? cov / va : null;
  }
  return { mean, sd, n: sorted.length, lastAge: sorted[sorted.length - 1].age, slope };
}

interface Opp {
  label: string;
  kind: OpportunityView['kind'];
  status: 'confirmed' | 'predicted';
  start: DayNum;
  end: DayNum;
  pAct: number;
  depth: number;
  surv: Float64Array;
  timing: Float64Array; // index d (0..maxDay) = 해당 일까지 기회가 시작되었을 확률
  source: 'calendar' | 'publisher' | 'regular' | 'external';
}

export interface PredictOptions {
  maxDay?: number;
  lite?: boolean;
}

export interface PredictionCore {
  view: GameView;
  cfg: ModelConfig;
  maxDay: number;
  survival: Float64Array[]; // [d] -> grid
  prices: number[];
  opps: Opp[];
  weights: SourceWeights;
  sim: SimilarEntry[];
  sources: Source[];
  wOwn: number;
}

export function predictCore(ds: Dataset, gameId: string, cfg: ModelConfig, opts: PredictOptions = {}): PredictionCore {
  const t = ds.games.get(gameId);
  if (!t) throw new Error(`데이터셋에 없는 게임: ${gameId}`);
  const maxDay = opts.maxDay ?? 180;
  const cutoff = ds.cutoff;
  const sim = cfg.useSimilar ? similarGames(ds, gameId) : [];
  const sources = buildSources(ds, t, cfg, sim);
  const regularity = t.regularGapCv !== null ? clamp(1 - t.regularGapCv, 0, 1) : 0.5;
  const boost = 0.75 + 0.5 * regularity;
  const ownW = (n: number) => (sources.length === 0 ? 1 : Math.min(0.95, (n / (n + cfg.k)) * boost));
  const ageAt = (d: DayNum) => (d - t.release) / MONTH;

  const opps: Opp[] = [];
  const evtObs = t.obs.filter((o) => !['anniv', 'dlc', 'sequel'].includes(o.group));
  const allPartRate = evtObs.length ? (evtObs.filter((o) => o.participated).length + 1) / (evtObs.length + 2) : null;
  const ownAllDepth = ownDepthStats(t.runs.map((r) => ({ age: ageAt(r.start), depth: r.pct })));

  const estimateDepth = (ownList: { age: number; depth: number }[], group: Group, aF: number) => {
    const own = ownDepthStats(ownList);
    const prior = sources.length ? priorEstimate(sources, group, aF, 'depth').value : null;
    let ownEst: number | null = null;
    if (own) {
      let drift = 0;
      if (prior !== null) {
        const priorThen = priorEstimate(sources, group, own.lastAge, 'depth').value;
        if (priorThen !== null) drift = clamp(prior - priorThen, -5, 12);
      } else if (own.slope !== null) {
        drift = clamp(own.slope * (aF - own.lastAge), -5, 10);
      }
      ownEst = own.mean + drift;
    }
    const w = own ? ownW(own.n) : 0;
    let depth: number;
    if (ownEst !== null && prior !== null) depth = w * ownEst + (1 - w) * prior;
    else depth = ownEst ?? prior ?? 0;
    const sd = clamp(own?.sd !== null && own?.sd !== undefined ? own.sd * 0.6 + 4 : 8, 4, 14);
    return { depth: clamp(depth, 0, 90), sd };
  };

  const makeTiming = (startOff: number, unc: number) => {
    const arr = new Float64Array(maxDay + 1);
    for (let d = 0; d <= maxDay; d++) {
      if (unc <= 0) arr[d] = d >= startOff ? 1 : 0;
      else arr[d] = normCdf((d - startOff + 0.5) / Math.max(2, unc / 2));
    }
    return arr;
  };

  // 1) 플랫폼·판매처·퍼블리셔 행사
  const events = knownEvents(cutoff, maxDay, cfg.useConfirmations).filter(
    (e) =>
      (e.status === 'confirmed' || e.status === 'predicted') &&
      e.start > cutoff &&
      e.stores.some((s) => t.game.stores.includes(s)) &&
      (e.kind !== 'publisher' || (cfg.usePublisherSales && e.publisher === t.game.publisher)),
  );
  // 동일 시리즈의 예측 일정이 확정 일정과 겹치면 하나만 사용
  const seen = new Set<string>();
  for (const e of events) {
    const k = `${e.seriesId}-${Math.round(e.start / 120)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const startOff = e.start - cutoff;
    if (startOff > maxDay + (e.uncertainty || 0)) continue;
    const group = groupOf(e.seriesId);
    const aF = ageAt(e.start);
    const sObs = evtObs.filter((o) => o.seriesId === e.seriesId);
    const gObs = evtObs.filter((o) => o.group === group);
    const priorP = sources.length ? priorEstimate(sources, group, aF, 'part').value : null;
    const base = priorP ?? allPartRate ?? 0.3;
    const gRate = (gObs.filter((o) => o.participated).length + 2 * base) / (gObs.length + 2);
    let p = (sObs.filter((o) => o.participated).length + 2 * gRate) / (sObs.length + 2);
    if (aF < 1.5) p *= 0.3;
    const ownList = gObs.filter((o) => o.participated).map((o) => ({ age: o.ageMonths, depth: o.depth }));
    const fallbackOwn = ownList.length ? ownList : ownAllDepth ? t.runs.map((r) => ({ age: ageAt(r.start), depth: r.pct })) : [];
    const { depth, sd } = estimateDepth(fallbackOwn, group, aF);
    if (depth < 5) continue;
    opps.push({
      label: e.name.replace(' (예측)', ''),
      kind: e.kind === 'publisher' ? 'publisher_sale' : 'platform_event',
      status: e.status === 'confirmed' ? 'confirmed' : 'predicted',
      start: e.start,
      end: e.end,
      pAct: clamp(p, 0, 0.98),
      depth,
      surv: depthSurvival(depth, sd),
      timing: makeTiming(startOff, e.uncertainty),
      source: e.kind === 'publisher' ? 'publisher' : 'calendar',
    });
  }

  // 2) 일반 할인 (갱신 과정: 마지막 일반 할인 이후 경과 기간 반영)
  {
    const ownMean = t.regularGapN >= 2 ? t.regularGapMean : null;
    const prior = sources.length ? gapPrior(sources) : null;
    const w = ownMean !== null ? ownW(t.regularGapN) : 0;
    let meanGap: number | null = ownMean !== null && prior !== null ? w * ownMean + (1 - w) * prior : ownMean ?? prior;
    if (meanGap === null && t.regularRuns.length >= 1) meanGap = 300;
    if (meanGap !== null) {
      meanGap = clamp(meanGap, 25, 900);
      const cv = clamp(t.regularGapCv ?? 0.5, 0.25, 1.2);
      const from = t.lastRegularStart ?? Math.max(t.trackStart, t.release + 90);
      const s = Math.max(0, cutoff - from);
      const Fs = lognCdf(s, meanGap, cv);
      const timing = new Float64Array(maxDay + 1);
      for (let d = 0; d <= maxDay; d++) {
        timing[d] = 1 - Fs > 1e-3 ? (lognCdf(s + d, meanGap, cv) - Fs) / (1 - Fs) : 1 - Math.exp(-d / (meanGap * 0.5));
      }
      const aF = ageAt(cutoff + 15);
      const own = t.regularRuns.map((r) => ({ age: ageAt(r.start), depth: r.pct }));
      const { depth, sd } = estimateDepth(own, 'regular', aF);
      if (depth >= 5 && cutoff - t.release > 60) {
        let mid = maxDay;
        for (let d = 1; d <= maxDay; d++) if (timing[d] >= 0.5) { mid = d; break; }
        opps.push({
          label: '판매처 일반 할인 (주중·주말 특가 등)',
          kind: 'regular',
          status: 'predicted',
          start: cutoff + Math.max(1, mid - 3),
          end: cutoff + mid + 4,
          pAct: 1,
          depth,
          surv: depthSurvival(depth, sd),
          timing,
          source: 'regular',
        });
      }
    }
  }

  // 3) 외부 요인 (출시 기념일, DLC, 후속작)
  if (cfg.useExternal) {
    const groupOpp = (group: Group, label: string, kind: Opp['kind'], start: DayNum, end: DayNum, unc: number) => {
      const own = t.obs.filter((o) => o.group === group);
      const priorP = sources.length ? priorEstimate(sources, group, ageAt(start), 'part').value : null;
      const base = priorP ?? 0.2;
      const p = (own.filter((o) => o.participated).length + 2 * base) / (own.length + 2);
      const ownList = own.filter((o) => o.participated).map((o) => ({ age: o.ageMonths, depth: o.depth }));
      const { depth, sd } = estimateDepth(ownList.length ? ownList : t.runs.map((r) => ({ age: ageAt(r.start), depth: r.pct })), group, ageAt(start));
      if (depth < 5 || p < 0.05) return;
      opps.push({ label, kind, status: 'predicted', start, end, pAct: clamp(p, 0, 0.95), depth, surv: depthSurvival(depth, sd), timing: makeTiming(start - cutoff, unc), source: 'external' });
    };
    for (let k = 1; k < 25; k++) {
      const ann = t.release + Math.round(k * 365.25);
      if (ann - 2 <= cutoff) continue;
      if (ann - 2 - cutoff > maxDay) break;
      groupOpp('anniv', `출시 ${k}주년 기념 할인 가능성`, 'anniversary', ann - 2, ann + 5, 2);
      break;
    }
    for (const dlc of t.game.dlcs) {
      const d = toDay(dlc.date);
      if (d - 120 > cutoff || d <= cutoff || d - cutoff > maxDay) continue; // 출시 120일 전 공지된 것으로 간주
      groupOpp('dlc', `${dlc.name} 출시 연계 할인 가능성`, 'dlc', d - 3, d + 10, 0);
    }
    for (const sq of SEQUELS.filter((x) => x.from === t.id)) {
      const seq = CATALOG.find((g) => g.id === sq.to);
      if (!seq) continue;
      const d = toDay(seq.releaseDate);
      if (d - 180 > cutoff || d <= cutoff || d - cutoff > maxDay) continue; // 출시 180일 전 공지된 것으로 간주
      groupOpp('sequel', `후속작 ${seq.title} 출시 연계 할인 가능성`, 'sequel', d - 2, d + 14, 0);
    }
  }

  // 4) 누적 최대 할인율 분포 결합
  const survival: Float64Array[] = [];
  const cur = t.currentPct;
  for (let d = 0; d <= maxDay; d++) {
    const S = new Float64Array(GRID.length);
    for (let j = 0; j < GRID.length; j++) {
      if (GRID[j] <= cur) { S[j] = 1; continue; }
      let notP = 1;
      for (const o of opps) notP *= 1 - o.timing[d] * o.pAct * o.surv[j];
      S[j] = 1 - notP;
    }
    // 수치 안정성: 단조성 보정
    for (let j = 1; j < GRID.length; j++) if (S[j] > S[j - 1]) S[j] = S[j - 1];
    if (d > 0) for (let j = 0; j < GRID.length; j++) if (S[j] < survival[d - 1][j]) S[j] = survival[d - 1][j];
    survival.push(S);
  }
  const prices = GRID.map((g) => roundPrice(t.base * (1 - g / 100)));

  // 5) 출처별 가중치 (요약 표시용)
  const nOwn = evtObs.length + t.regularRuns.length;
  const wOwn = ownW(nOwn);
  const weights: SourceWeights = { own: wOwn, publisher: 0, developer: 0, series: 0, similar: 0, market: 0 };
  const avail = sources.map((s) => s.key);
  const tot = avail.reduce((a, k) => a + BASE_W[k], 0);
  for (const k of avail) weights[k] = tot > 0 ? ((1 - wOwn) * BASE_W[k]) / tot : 0;
  if (!avail.length) weights.own = 1;

  return { view: t, cfg, maxDay, survival, prices, opps, weights, sim, sources, wOwn };
}

/* ---------------------------- 결과 요약 ---------------------------- */

export function summarizeHorizon(core: PredictionCore, h: number): HorizonPrediction {
  const t = core.view;
  const S = core.survival[Math.min(h, core.maxDay)];
  const P = core.prices;
  let expected = 0;
  let expDisc = 0;
  for (let j = 0; j < GRID.length; j++) {
    const pm = S[j] - (j + 1 < GRID.length ? S[j + 1] : 0);
    expected += pm * P[j];
    expDisc += pm * GRID[j];
  }
  const q = (p: number) => {
    let idx = 0;
    for (let j = 0; j < GRID.length; j++) if (S[j] >= p) idx = j;
    return P[idx];
  };
  const firstIdx = (pred: (j: number) => boolean) => {
    for (let j = 0; j < GRID.length; j++) if (pred(j)) return j;
    return -1;
  };
  const jCheaper = firstIdx((j) => P[j] < t.currentPrice);
  const jAtl = firstIdx((j) => P[j] < t.atlPrice);
  const jDeep = firstIdx((j) => P[j] <= t.currentPrice * 0.85);
  const probCheaper = jCheaper >= 0 ? S[jCheaper] : 0;
  const expectedMin = Math.min(t.currentPrice, roundPrice(expected));
  let bestWindow: HorizonPrediction['bestWindow'];
  if (jCheaper >= 0) {
    let best: Opp | null = null;
    let bestP = 0;
    for (const o of core.opps) {
      const c = o.timing[Math.min(h, core.maxDay)] * o.pAct * o.surv[jCheaper];
      if (c > bestP) { bestP = c; best = o; }
    }
    if (best && bestP >= 0.12) bestWindow = { start: fromDay(best.start), end: fromDay(best.end), label: best.label, prob: bestP };
  }
  return {
    days: h,
    expectedMin,
    rangeLow: q(0.1),
    rangeHigh: q(0.9),
    median: q(0.5),
    expectedDiscount: expDisc,
    probCheaper,
    probNewAtl: jAtl >= 0 ? S[jAtl] : 0,
    probDeep: jDeep >= 0 ? S[jDeep] : 0,
    expectedSavings: Math.max(0, t.currentPrice - expectedMin),
    confidence: confidenceScore(core, h).score,
    bestWindow,
  };
}

/** 'h일 이내에 현재가보다 저렴해질 확률 >= 50%' 가 되는 첫 날 (없으면 null) */
export function firstLikelyDropDay(core: PredictionCore, h: number): number | null {
  const P = core.prices;
  let j = -1;
  for (let i = 0; i < GRID.length; i++) if (P[i] < core.view.currentPrice) { j = i; break; }
  if (j < 0) return null;
  for (let d = 1; d <= Math.min(h, core.maxDay); d++) if (core.survival[d][j] >= 0.5) return d;
  return null;
}

export function confidenceScore(core: PredictionCore, h: number): ConfidenceView {
  const t = core.view;
  const reasons: string[] = [];
  let score = 0;
  const hist = Math.min(1, t.trackDays / 730);
  score += 35 * hist;
  reasons.push(`자체 가격 추적 기간 ${t.trackDays.toLocaleString()}일`);
  const runs = Math.min(1, t.runs.length / 8);
  score += 20 * runs;
  reasons.push(`과거 할인 기록 ${t.runs.length}회`);
  const reg = t.regularGapCv !== null ? clamp(1 - t.regularGapCv, 0, 1) : 0.3;
  score += 10 * reg;
  if (core.sim.length) {
    const avg = core.sim.slice(0, 5).reduce((a, s) => a + s.score, 0) / Math.min(5, core.sim.length);
    score += 20 * avg;
    reasons.push(`유사 게임 ${core.sim.length}개 (평균 유사도 ${Math.round(avg * 100)}%)`);
  }
  const pubSrc = core.sources.find((s) => s.key === 'publisher');
  if (pubSrc) score += 10 * Math.min(1, pubSrc.games.length / 3);
  if (core.opps.some((o) => o.status === 'confirmed' && o.start - core.view.cutoff <= h)) {
    score += 5;
    reasons.push('기간 내 공지된 행사 일정 포함');
  }
  score -= h <= 7 ? 0 : h <= 30 ? 5 : h <= 60 ? 10 : 15;
  if (h > 30) reasons.push('예측 기간이 길수록 불확실성 증가');
  score = clamp(Math.round(score), 5, 95);
  return { score, level: score >= 70 ? '높음' : score >= 45 ? '보통' : '낮음', reasons };
}

export function dataSufficiency(t: GameView): DataSufficiency {
  const days = t.trackDays;
  const n = t.runs.length;
  if (days < 90 || n < 1) {
    return {
      trackingDays: days, windowCount: n, status: 'insufficient',
      message: `가격 추적 기간이 ${days}일로 짧아 자체 이력만으로는 예측이 어렵습니다. 유사 게임·퍼블리셔·시장 데이터 비중을 높여 추정했으며 불확실성이 큽니다.`,
    };
  }
  if (days < 365 || n < 4) {
    return {
      trackingDays: days, windowCount: n, status: 'limited',
      message: `가격 이력이 ${days < 365 ? '1년 미만' : '충분하지만 할인 기록이 적어'} 자체 패턴의 신뢰도가 제한적입니다. 유사 게임 데이터를 함께 반영했습니다.`,
    };
  }
  return { trackingDays: days, windowCount: n, status: 'sufficient', message: `${(days / 365).toFixed(1)}년의 가격 이력과 ${n}회의 할인 기록을 활용했습니다.` };
}

function buildFactors(core: PredictionCore, horizon: number): FactorView[] {
  const t = core.view;
  const cfg = core.cfg;
  const cutoff = t.cutoff;
  const ageM = t.ageDays / MONTH;
  const factors: FactorView[] = [];
  const contrib = (pred: (o: Opp) => boolean) =>
    core.opps.filter(pred).reduce((a, o) => a + o.timing[Math.min(horizon, core.maxDay)] * o.pAct * Math.max(0, o.depth - t.currentPct), 0);
  const total = contrib(() => true) || 1;

  // 1. 과거 할인 주기
  const starts = t.runs.map((r) => r.start);
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  const cycle = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
  const since = t.currentPct >= 5 ? 0 : t.lastRunEnd !== null ? cutoff - t.lastRunEnd : null;
  factors.push(
    cycle === null
      ? { key: 'cycle', name: '과거 할인 주기', status: 'no_data', value: '할인 기록 2회 미만', effect: 'neutral', importance: 0, detail: '주기를 계산할 수 있는 할인 기록이 부족해 반영하지 않았습니다.' }
      : {
          key: 'cycle', name: '과거 할인 주기', status: 'used', value: `평균 ${Math.round(cycle)}일마다 할인 (총 ${t.runs.length}회)`,
          effect: since !== null && since >= cycle * 0.8 ? 'down' : 'neutral', importance: core.wOwn,
          detail: since !== null && since >= cycle * 0.8 ? '평균 주기에 근접해 가까운 시일 내 할인 가능성이 높아지는 구간입니다.' : '평균 할인 주기를 기준으로 다음 할인 시점을 추정했습니다.',
        },
  );
  // 2. 과거 할인율
  factors.push(
    t.avgDepth === null
      ? { key: 'depth', name: '과거 할인율', status: 'no_data', value: '할인 기록 없음', effect: 'neutral', importance: 0, detail: '할인 기록이 없어 자체 할인율은 반영하지 않았습니다.' }
      : {
          key: 'depth', name: '과거 할인율', status: 'used', value: `평균 ${Math.round(t.avgDepth)}% · 최대 ${t.maxDepth}%`,
          effect: t.avgDepth > t.currentPct + 10 ? 'down' : 'neutral', importance: core.wOwn,
          detail: `현재 할인율 ${t.currentPct}% 대비 과거 평균 할인율이 ${t.avgDepth > t.currentPct ? '높습니다' : '낮거나 비슷합니다'}.`,
        },
  );
  // 3. 마지막 할인 이후 경과 기간
  factors.push(
    since === null
      ? { key: 'since', name: '마지막 할인 이후 경과 기간', status: 'no_data', value: '할인 기록 없음', effect: 'neutral', importance: 0, detail: '추적 기간 중 할인이 없었습니다.' }
      : {
          key: 'since', name: '마지막 할인 이후 경과 기간', status: 'used', value: since === 0 ? '현재 할인 중' : `${since}일 경과`,
          effect: since === 0 ? 'neutral' : cycle && since >= cycle * 0.8 ? 'down' : 'neutral', importance: core.wOwn * 0.8,
          detail: since === 0 ? '현재 진행 중인 할인을 기준 가격으로 사용했습니다.' : '경과 기간이 길수록 일반 할인 발생 확률을 높게 계산합니다 (갱신 과정 모델).',
        },
  );
  // 4. 출시 이후 경과 기간
  const stage = ageM < 3 ? '출시 초기 — 할인 폭이 제한적인 시기' : ageM < 24 ? '성장기 — 할인 폭이 점차 커지는 시기' : '장기 판매 — 할인 패턴이 안정된 시기';
  factors.push({
    key: 'age', name: '게임 출시 이후 경과 기간', status: 'used', value: `${Math.floor(ageM)}개월 (${stage.split(' — ')[0]})`,
    effect: ageM < 3 ? 'up' : ageM < 24 ? 'down' : 'neutral', importance: 0.6,
    detail: `${stage}. 다른 게임 데이터는 같은 출시 후 경과 시점끼리 비교해 반영합니다.`,
  });
  // 5. 퍼블리셔 할인 패턴
  const pub = core.sources.find((s) => s.key === 'publisher');
  if (!cfg.usePublisher) factors.push({ key: 'publisher', name: '퍼블리셔의 할인 패턴', status: 'not_used_by_model', value: '이 모델에서는 미사용', effect: 'neutral', importance: 0, detail: '' });
  else if (!pub) factors.push({ key: 'publisher', name: '퍼블리셔의 할인 패턴', status: 'no_data', value: '동일 퍼블리셔 게임 데이터 없음', effect: 'neutral', importance: 0, detail: '비교할 동일 퍼블리셔 게임이 없어 반영하지 않았습니다.' });
  else {
    const avg = pub.games.reduce((a, g) => a + (g.v.avgDepth ?? 0), 0) / pub.games.length;
    const pubSale = SERIES_BY_ID.get(`pub-${t.game.publisher.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`);
    factors.push({
      key: 'publisher', name: '퍼블리셔의 할인 패턴', status: 'used',
      value: `동일 퍼블리셔 ${pub.games.length}개 게임 평균 할인율 ${Math.round(avg)}%${pubSale ? ` · 약 ${pubSale.periodDays}일 주기 세일` : ''}`,
      effect: avg > t.currentPct + 10 ? 'down' : 'neutral', importance: core.weights.publisher + contrib((o) => o.source === 'publisher') / total,
      detail: `${t.game.publisher}의 다른 게임들이 같은 출시 후 경과 시점에 보인 할인 참여율과 할인 폭을 반영했습니다.`,
    });
  }
  // 6. 유사 게임 할인 패턴
  if (!cfg.useSimilar) factors.push({ key: 'similar', name: '유사 게임의 할인 패턴', status: 'not_used_by_model', value: '이 모델에서는 미사용', effect: 'neutral', importance: 0, detail: '' });
  else if (!core.sim.length) factors.push({ key: 'similar', name: '유사 게임의 할인 패턴', status: 'no_data', value: '유사 게임 없음', effect: 'neutral', importance: 0, detail: '유사도 기준을 만족하는 게임이 없어 반영하지 않았습니다.' });
  else {
    const avg = core.sim.reduce((a, s) => a + (core.sources.find((x) => x.key === 'similar')!.games.find((g) => g.v.id === s.id)?.v.avgDepth ?? 0) * s.score, 0) / core.sim.reduce((a, s) => a + s.score, 0);
    factors.push({
      key: 'similar', name: '유사 게임의 할인 패턴', status: 'used', value: `유사 게임 ${core.sim.length}개 · 가중 평균 할인율 ${Math.round(avg)}%`,
      effect: avg > t.currentPct + 10 ? 'down' : 'neutral', importance: core.weights.similar,
      detail: '유사도가 높은 게임일수록 큰 가중치로, 같은 출시 후 경과 시점의 할인 데이터를 반영했습니다.',
    });
  }
  // 7. 플랫폼 할인 행사 일정
  const cal = core.opps.filter((o) => o.source === 'calendar' && o.start - cutoff <= horizon);
  const conf = cal.filter((o) => o.status === 'confirmed').length;
  factors.push(
    cal.length === 0
      ? { key: 'platform', name: '플랫폼별 할인 행사 일정', status: 'used', value: `향후 ${horizon}일 내 해당 판매처 행사 없음`, effect: 'up', importance: 0.3, detail: '예측 기간 안에 이 게임이 판매되는 플랫폼의 시즌 할인이 없거나 예상되지 않습니다.' }
      : {
          key: 'platform', name: '플랫폼별 할인 행사 일정', status: 'used',
          value: `향후 ${horizon}일 내 ${conf ? `공지 ${conf}건` : ''}${conf && cal.length - conf ? ', ' : ''}${cal.length - conf ? `예측 ${cal.length - conf}건` : ''} (가장 가까운: ${cal[0].label} ${fromDay(cal[0].start).slice(5).replace('-', '/')})`,
          effect: 'down', importance: contrib((o) => o.source === 'calendar') / total,
          detail: cfg.useConfirmations ? '공지된 일정은 확정 날짜로, 미공지 일정은 과거 반복 패턴으로 추정한 날짜로 반영했습니다.' : '이 모델은 공지 일정 없이 과거 반복 패턴으로만 행사 시기를 추정합니다.',
        },
  );
  // 8. DLC 및 후속작 출시
  const ext = core.opps.filter((o) => o.kind === 'dlc' || o.kind === 'sequel');
  if (!cfg.useExternal) factors.push({ key: 'dlc', name: 'DLC 및 후속작 출시', status: 'not_used_by_model', value: '이 모델에서는 미사용', effect: 'neutral', importance: 0, detail: '' });
  else if (!ext.length) factors.push({ key: 'dlc', name: 'DLC 및 후속작 출시', status: 'no_data', value: '공지된 DLC·후속작 일정 없음', effect: 'neutral', importance: 0, detail: '데이터에 등록된 향후 DLC·후속작 출시 일정이 없어 반영하지 않았습니다. 임의로 가정하지 않습니다.' });
  else factors.push({ key: 'dlc', name: 'DLC 및 후속작 출시', status: 'used', value: ext.map((o) => o.label).join(', '), effect: 'down', importance: contrib((o) => o.kind === 'dlc' || o.kind === 'sequel') / total, detail: '과거 DLC·후속작 출시 시기의 할인 사례를 반영했습니다.' });
  // 9. 출시 기념일
  const ann = core.opps.find((o) => o.kind === 'anniversary');
  let nextAnn = t.release;
  for (let k = 1; k < 30; k++) { nextAnn = t.release + Math.round(k * 365.25); if (nextAnn > cutoff) break; }
  if (!cfg.useExternal) factors.push({ key: 'anniversary', name: '게임 출시 기념일', status: 'not_used_by_model', value: '이 모델에서는 미사용', effect: 'neutral', importance: 0, detail: '' });
  else if (ann) factors.push({ key: 'anniversary', name: '게임 출시 기념일', status: 'used', value: `${fromDay(nextAnn)} (할인 참여 확률 ${Math.round(ann.pAct * 100)}%)`, effect: 'down', importance: contrib((o) => o.kind === 'anniversary') / total, detail: '이 게임 또는 유사·동일 퍼블리셔 게임의 과거 출시 기념일 할인 사례를 반영했습니다.' });
  else factors.push({ key: 'anniversary', name: '게임 출시 기념일', status: 'used', value: `다음 기념일 ${fromDay(nextAnn)}`, effect: 'neutral', importance: 0, detail: nextAnn - cutoff > core.maxDay ? '예측 기간 밖이므로 영향이 없습니다.' : '과거 기념일 할인 사례가 적어 영향이 미미합니다.' });
  // 10. 공식 가격 변경 공지
  factors.push({ key: 'price_notice', name: '공식 가격 변경 공지', status: 'no_data', value: '공지 데이터 없음', effect: 'neutral', importance: 0, detail: '확인된 정상가 변경 공지가 없어 반영하지 않았습니다. 임의로 가정하지 않습니다.' });

  const maxImp = Math.max(...factors.map((f) => f.importance), 0.0001);
  return factors.map((f) => ({ ...f, importance: Math.round((f.importance / maxImp) * 100) / 100 }));
}

export function toPredictionResult(core: PredictionCore, horizons = [7, 30, 60, 90]): PredictionResult {
  const t = core.view;
  const hs = horizons.filter((h) => h <= core.maxDay).map((h) => summarizeHorizon(core, h));
  // 기간별 누적 최저가 단조성 보장 (긴 기간 <= 짧은 기간)
  for (let i = 1; i < hs.length; i++) {
    if (hs[i].expectedMin > hs[i - 1].expectedMin) hs[i].expectedMin = hs[i - 1].expectedMin;
    hs[i].expectedSavings = Math.max(0, t.currentPrice - hs[i].expectedMin);
  }
  const curve = [];
  for (let d = 1; d <= core.maxDay; d++) {
    const h = summarizeHorizon(core, d);
    curve.push({ day: d, date: fromDay(t.cutoff + d), mean: h.expectedMin, p10: h.rangeLow, p50: h.median, p90: h.rangeHigh });
  }
  for (let i = 1; i < curve.length; i++) if (curve[i].mean > curve[i - 1].mean) curve[i].mean = curve[i - 1].mean;
  const opps: OpportunityView[] = core.opps
    .filter((o) => o.start - t.cutoff <= 90)
    .map((o) => ({
      label: o.label, kind: o.kind, start: fromDay(o.start), end: fromDay(o.end), status: o.status,
      prob: o.kind === 'regular' ? o.timing[Math.min(90, core.maxDay)] : o.pAct,
      expectedDiscount: Math.round(o.depth),
    }))
    .sort((a, b) => a.start.localeCompare(b.start));
  return {
    gameId: t.id,
    cutoff: fromDay(t.cutoff),
    modelId: core.cfg.id,
    isSimulation: true,
    basePrice: t.base,
    currentPrice: t.currentPrice,
    currentDiscount: t.currentPct,
    atlPrice: t.atlPrice,
    grid: GRID,
    curve,
    survival: core.survival.slice(1).map((s) => Array.from(s, (v) => Math.round(v * 1000) / 1000)),
    horizons: hs,
    opportunities: opps,
    factors: buildFactors(core, 90),
    weights: core.weights,
    confidence: confidenceScore(core, 30),
    dataSufficiency: dataSufficiency(t),
  };
}

export { GROUP_LABEL };
export type { Obs };
export const describeSavings = (n: number) => krwPlain(n);
