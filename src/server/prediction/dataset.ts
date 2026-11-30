import { toDay, type DayNum } from '@/lib/date';
import { CATALOG, SEQUELS, type CatalogGame } from '../data/catalog';
import { buildSeries, statsAt, type GameSeries } from '../data/generator';
import { allOccurrences, type EventOccurrence } from '../data/events';

/**
 * 예측용 데이터셋
 * ------------------------------------------------------------
 * buildDataset(cutoff)는 cutoff 시점에 '관측 가능했던' 정보만 담은 뷰를 만든다.
 *  - 가격 이력: cutoff 당일까지
 *  - 게임 목록: cutoff 이전에 출시·추적이 시작된 게임만
 *  - 이용자 통계: cutoff 시점 값
 *  - 행사 이력: cutoff 이전에 시작된 행사만 (미래 일정은 events.knownEvents 에서 공지 여부로 판단)
 */

export const MONTH = 30.44;
export const MAX_MONTHS = 240;

export type Group =
  | 'steam-big'
  | 'steam-mid'
  | 'epic'
  | 'stove'
  | 'gog'
  | 'reseller'
  | 'publisher'
  | 'regular'
  | 'anniv'
  | 'dlc'
  | 'sequel';

export const GROUPS: Group[] = ['steam-big', 'steam-mid', 'epic', 'stove', 'gog', 'reseller', 'publisher', 'regular', 'anniv', 'dlc', 'sequel'];
const GROUP_INDEX = new Map(GROUPS.map((g, i) => [g, i]));

export function groupOf(seriesId: string): Group {
  if (seriesId === 'steam-summer' || seriesId === 'steam-winter') return 'steam-big';
  if (seriesId.startsWith('steam-')) return 'steam-mid';
  if (seriesId.startsWith('epic-')) return 'epic';
  if (seriesId.startsWith('stove-')) return 'stove';
  if (seriesId.startsWith('gog-')) return 'gog';
  if (seriesId.startsWith('reseller-')) return 'reseller';
  if (seriesId.startsWith('pub-')) return 'publisher';
  return 'regular';
}

export const GROUP_LABEL: Record<Group, string> = {
  'steam-big': 'Steam 대형 시즌 할인',
  'steam-mid': 'Steam 중형 시즌 할인',
  epic: 'Epic 시즌 할인',
  stove: 'STOVE 시즌 할인',
  gog: 'GOG 시즌 할인',
  reseller: '공인 키 판매처 행사',
  publisher: '퍼블리셔 세일',
  regular: '일반 할인',
  anniv: '출시 기념일 할인',
  dlc: 'DLC 출시 연계 할인',
  sequel: '후속작 출시 연계 할인',
};

export interface Run {
  start: DayNum;
  end: DayNum;
  pct: number;
  ongoing: boolean;
  linked: string | null; // seriesId | 'anniv' | 'dlc' | 'sequel' | null(일반 할인)
}

export interface Obs {
  seriesId: string;
  group: Group;
  start: DayNum;
  ageMonths: number;
  participated: boolean;
  depth: number;
}

/** 출시 후 경과 개월 기준 집계 (누적합으로 구간 질의 O(1)) */
export class AgeAgg {
  private n: Float64Array;
  private k: Float64Array;
  private ds: Float64Array;
  private dn: Float64Array;
  private built = false;
  constructor() {
    const size = GROUPS.length * (MAX_MONTHS + 2);
    this.n = new Float64Array(size);
    this.k = new Float64Array(size);
    this.ds = new Float64Array(size);
    this.dn = new Float64Array(size);
  }
  private idx(g: Group, m: number) {
    return GROUP_INDEX.get(g)! * (MAX_MONTHS + 2) + 1 + Math.max(0, Math.min(MAX_MONTHS, m));
  }
  add(g: Group, ageMonths: number, participated: boolean, depth: number) {
    const i = this.idx(g, Math.floor(ageMonths));
    this.n[i] += 1;
    if (participated) {
      this.k[i] += 1;
      this.ds[i] += depth;
      this.dn[i] += 1;
    }
  }
  build() {
    if (this.built) return;
    for (let gi = 0; gi < GROUPS.length; gi++) {
      const off = gi * (MAX_MONTHS + 2);
      for (let m = 1; m <= MAX_MONTHS + 1; m++) {
        this.n[off + m] += this.n[off + m - 1];
        this.k[off + m] += this.k[off + m - 1];
        this.ds[off + m] += this.ds[off + m - 1];
        this.dn[off + m] += this.dn[off + m - 1];
      }
    }
    this.built = true;
  }
  /** [fromM, toM] 개월 구간 합계 */
  query(g: Group, fromM: number, toM: number) {
    this.build();
    const off = GROUP_INDEX.get(g)! * (MAX_MONTHS + 2);
    const a = Math.max(0, Math.min(MAX_MONTHS, Math.floor(fromM)));
    const b = Math.max(0, Math.min(MAX_MONTHS, Math.floor(toM)));
    if (b < a) return { n: 0, k: 0, ds: 0, dn: 0 };
    const hi = off + 1 + b;
    const lo = off + a; // 누적합 (a-1)
    return { n: this.n[hi] - this.n[lo], k: this.k[hi] - this.k[lo], ds: this.ds[hi] - this.ds[lo], dn: this.dn[hi] - this.dn[lo] };
  }
}

export interface GameView {
  id: string;
  game: CatalogGame;
  cutoff: DayNum;
  release: DayNum;
  trackStart: DayNum;
  base: number;
  ageDays: number;
  trackDays: number;
  series: GameSeries;
  currentPrice: number;
  currentPct: number;
  currentStoreIdx: number;
  currentSaleEnd: DayNum | null;
  runs: Run[];
  regularRuns: Run[];
  obs: Obs[];
  agg: AgeAgg;
  avgDepth: number | null;
  maxDepth: number;
  freqPerYear: number;
  saleDayRatio: number;
  regularGapMean: number | null;
  regularGapCv: number | null;
  regularGapN: number;
  lastRegularStart: DayNum | null;
  lastRunEnd: DayNum | null;
  lastRunStart: DayNum | null;
  atlPrice: number;
  atlDay: DayNum;
  owners: number;
  reviews: number;
  relevantOcc: EventOccurrence[];
}

export interface Dataset {
  cutoff: DayNum;
  games: Map<string, GameView>;
  list: GameView[];
  cache: Map<string, unknown>;
}

export function pctAt(v: GameView, day: DayNum): number {
  if (day < v.trackStart || day > v.cutoff) return 0;
  return v.series.bestPct[day - v.trackStart];
}

export function priceAt(v: GameView, day: DayNum): number {
  if (day < v.trackStart) return v.base;
  const d = Math.min(day, v.cutoff);
  return v.series.bestPrice[d - v.trackStart];
}

function overlap(a0: number, a1: number, b0: number, b1: number) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0) + 1);
}

/** 전체 시리즈 캐시 (오늘 기준으로 한 번만 생성) */
const seriesCache = new Map<string, Map<string, GameSeries>>();

export function getAllSeries(today: DayNum, anchor: DayNum = today): Map<string, GameSeries> {
  const key = `${today}|${anchor}`;
  let m = seriesCache.get(key);
  if (!m) {
    m = new Map();
    for (const g of CATALOG) {
      if (toDay(g.releaseDate) > today) continue;
      m.set(g.id, buildSeries(g, today, anchor));
    }
    seriesCache.set(key, m);
    if (seriesCache.size > 4) seriesCache.delete(seriesCache.keys().next().value!);
  }
  return m;
}

export function buildView(s: GameSeries, cutoff: DayNum): GameView | null {
  const { game, release, trackStart, base } = s;
  if (release > cutoff || trackStart > cutoff) return null;
  if (cutoff > s.today) throw new Error('cutoff 이후 데이터는 존재하지 않습니다');
  const len = cutoff - trackStart + 1;
  const pct = s.bestPct;

  // 1) 할인 구간(run) 추출
  const runs: Run[] = [];
  let i = 0;
  while (i < len) {
    if (pct[i] >= 5) {
      let j = i;
      let mx = pct[i];
      while (j + 1 < len && pct[j + 1] >= 5) {
        j++;
        if (pct[j] > mx) mx = pct[j];
      }
      runs.push({ start: trackStart + i, end: trackStart + j, pct: mx, ongoing: j === len - 1, linked: null });
      i = j + 1;
    } else i++;
  }

  // 2) 관련 행사 (cutoff 이전 시작된 것만)
  const relevantOcc = allOccurrences().filter(
    (o) =>
      o.start <= cutoff &&
      o.end >= release &&
      o.stores.some((st) => game.stores.includes(st)) &&
      (o.kind !== 'publisher' || o.publisher === game.publisher),
  );

  const special: { id: string; group: Group; start: DayNum; end: DayNum }[] = [];
  for (let k = 1; k < 25; k++) {
    const ann = release + Math.round(k * 365.25);
    if (ann + 6 > cutoff) break;
    special.push({ id: 'anniv', group: 'anniv', start: ann - 3, end: ann + 6 });
  }
  for (const dlc of game.dlcs) {
    const d = toDay(dlc.date);
    if (d + 10 > cutoff) continue;
    special.push({ id: 'dlc', group: 'dlc', start: d - 4, end: d + 10 });
  }
  for (const sq of SEQUELS.filter((x) => x.from === game.id)) {
    const seq = CATALOG.find((g) => g.id === sq.to);
    if (!seq) continue;
    const d = toDay(seq.releaseDate);
    if (d + 14 > cutoff) continue;
    special.push({ id: 'sequel', group: 'sequel', start: d - 3, end: d + 14 });
  }

  for (const r of runs) {
    let best = 0;
    for (const o of relevantOcc) {
      const ov = overlap(r.start, r.end, o.start, o.end);
      if (ov >= Math.min(2, r.end - r.start + 1) && ov > best) {
        best = ov;
        r.linked = o.seriesId;
      }
    }
    if (!r.linked) {
      for (const sp of special) {
        if (overlap(r.start, r.end, sp.start, sp.end) >= 1) {
          r.linked = sp.id;
          break;
        }
      }
    }
  }
  const regularRuns = runs.filter((r) => !r.linked);

  // 3) 행사 참여 관측치
  const agg = new AgeAgg();
  const obs: Obs[] = [];
  const minStart = Math.max(release + 20, trackStart + 1);
  const maxPctIn = (a: DayNum, b: DayNum) => {
    let mx = 0;
    for (let d = Math.max(a, trackStart); d <= Math.min(b, cutoff); d++) mx = Math.max(mx, pct[d - trackStart]);
    return mx;
  };
  for (const o of relevantOcc) {
    if (o.start < minStart || o.start > cutoff - 2) continue;
    const before = pct[o.start - 1 - trackStart] ?? 0;
    const mx = maxPctIn(o.start, o.end);
    const participated = mx >= 5 && mx > before;
    const g = groupOf(o.seriesId);
    const ageMonths = (o.start - release) / MONTH;
    obs.push({ seriesId: o.seriesId, group: g, start: o.start, ageMonths, participated, depth: participated ? mx : 0 });
    agg.add(g, ageMonths, participated, mx);
  }
  for (const sp of special) {
    if (sp.start < minStart) continue;
    if (sp.group === 'anniv' && relevantOcc.some((o) => o.kind !== 'publisher' && overlap(sp.start, sp.end, o.start, o.end) > 0)) continue;
    const before = pct[sp.start - 1 - trackStart] ?? 0;
    const mx = maxPctIn(sp.start, sp.end);
    const participated = mx >= 5 && mx > before;
    const ageMonths = (sp.start - release) / MONTH;
    obs.push({ seriesId: sp.id, group: sp.group, start: sp.start, ageMonths, participated, depth: participated ? mx : 0 });
    agg.add(sp.group, ageMonths, participated, mx);
  }
  for (const r of regularRuns) agg.add('regular', (r.start - release) / MONTH, true, r.pct);
  agg.build();

  // 4) 요약 특성
  let saleDays = 0;
  let atl = Infinity;
  let atlDay = trackStart;
  for (let d = 0; d < len; d++) {
    if (pct[d] >= 5) saleDays++;
    const p = s.bestPrice[d];
    if (p <= atl) {
      atl = p;
      atlDay = trackStart + d;
    }
  }
  const gaps = regularRuns.slice(1).map((r, idx) => r.start - regularRuns[idx].start);
  const gapMean = gaps.length >= 1 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
  const gapCv =
    gaps.length >= 2 && gapMean
      ? Math.sqrt(gaps.reduce((a, g) => a + (g - gapMean) ** 2, 0) / gaps.length) / gapMean
      : null;
  const stats = statsAt(game, cutoff);
  const curIdx = cutoff - trackStart;
  const curPct = pct[curIdx];
  let saleEnd: DayNum | null = null;
  if (curPct >= 5) {
    // 판매처가 표시하는 할인 종료일: cutoff 를 포함하는 할인 구간의 종료일
    const st = game.stores[s.bestStore[curIdx]];
    const storeP = s.storePct.get(st)![curIdx];
    for (const w of s.windows) {
      if (w.start <= cutoff && w.end >= cutoff && w.stores.includes(st) && w.pct === storeP) {
        saleEnd = saleEnd === null ? w.end : Math.max(saleEnd, w.end);
      }
    }
  }

  return {
    id: game.id,
    game,
    cutoff,
    release,
    trackStart,
    base,
    ageDays: cutoff - release,
    trackDays: len,
    series: s,
    currentPrice: s.bestPrice[curIdx],
    currentPct: curPct,
    currentStoreIdx: s.bestStore[curIdx],
    currentSaleEnd: saleEnd,
    runs,
    regularRuns,
    obs,
    agg,
    avgDepth: runs.length ? runs.reduce((a, r) => a + r.pct, 0) / runs.length : null,
    maxDepth: runs.reduce((a, r) => Math.max(a, r.pct), 0),
    freqPerYear: runs.length / Math.max(0.25, len / 365),
    saleDayRatio: saleDays / len,
    regularGapMean: gapMean,
    regularGapCv: gapCv,
    regularGapN: gaps.length,
    lastRegularStart: regularRuns.length ? regularRuns[regularRuns.length - 1].start : null,
    lastRunEnd: runs.length ? runs[runs.length - 1].end : null,
    lastRunStart: runs.length ? runs[runs.length - 1].start : null,
    atlPrice: atl,
    atlDay,
    owners: stats.owners,
    reviews: stats.reviews,
    relevantOcc,
  };
}

const datasetCache = new Map<string, Dataset>();

export function buildDataset(cutoff: DayNum, today: DayNum, anchor: DayNum = today): Dataset {
  const key = `${cutoff}|${today}|${anchor}`;
  const hit = datasetCache.get(key);
  if (hit) return hit;
  const all = getAllSeries(today, anchor);
  const games = new Map<string, GameView>();
  for (const s of all.values()) {
    const v = buildView(s, cutoff);
    if (v) games.set(v.id, v);
  }
  const ds: Dataset = { cutoff, games, list: [...games.values()], cache: new Map() };
  datasetCache.set(key, ds);
  if (datasetCache.size > 80) datasetCache.delete(datasetCache.keys().next().value!);
  return ds;
}

/** 출시 후 경과 기간별 수명주기 통계 (표시용) */
export const MILESTONES = [1, 3, 6, 9, 12, 18, 24, 36];

export function lifecycleStats(v: GameView) {
  const out: { month: number; avgDiscount: number | null; saleDayRatio: number | null; cumulativeMinPct: number | null; observed: boolean }[] = [];
  let prev = 0;
  for (const m of MILESTONES) {
    const from = v.release + Math.round(prev * MONTH);
    const to = v.release + Math.round(m * MONTH) - 1;
    const observed = to <= v.cutoff && from >= v.trackStart - 3;
    if (!observed) {
      out.push({ month: m, avgDiscount: null, saleDayRatio: null, cumulativeMinPct: null, observed: false });
      prev = m;
      continue;
    }
    let sale = 0;
    let sum = 0;
    let days = 0;
    for (let d = Math.max(from, v.trackStart); d <= to; d++) {
      const p = pctAt(v, d);
      days++;
      if (p >= 5) {
        sale++;
        sum += p;
      }
    }
    let mn = v.base;
    for (let d = Math.max(v.release, v.trackStart); d <= to; d++) mn = Math.min(mn, priceAt(v, d));
    out.push({
      month: m,
      avgDiscount: sale ? sum / sale : 0,
      saleDayRatio: days ? sale / days : null,
      cumulativeMinPct: v.trackStart <= v.release + 3 ? (mn / v.base) * 100 : null,
      observed: true,
    });
    prev = m;
  }
  return out;
}
