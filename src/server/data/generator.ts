import type { StoreId } from '@/lib/types';
import { type DayNum, toDay } from '@/lib/date';
import { rngFor } from '@/lib/rng';
import { roundPrice } from '@/lib/format';
import { CATALOG, SEQUELS, type CatalogGame } from './catalog';
import { allOccurrences } from './events';
import { publisherProfile } from './publishers';

/**
 * 데모 가격 이력 생성기
 * ------------------------------------------------------------
 * 실제 가격 데이터가 아니다. 판매처별 할인 구간을 규칙 + 결정론적 난수로 생성한다.
 * 예측 모델은 이 생성기의 내부 파라미터(퍼블리셔 성향, 구간 종류 라벨 등)를 직접 읽지 않고,
 * 오직 일별 가격 이력과 공개 행사 캘린더만 사용한다.
 */

export type WindowKind = 'platform_event' | 'publisher_sale' | 'regular' | 'anniversary' | 'dlc' | 'sequel' | 'reseller';

export interface RawWindow {
  start: DayNum;
  end: DayNum;
  pct: number;
  stores: StoreId[];
  kind: WindowKind;
  label: string;
}

export interface GameSeries {
  game: CatalogGame;
  release: DayNum;
  trackStart: DayNum;
  today: DayNum;
  base: number;
  /** 판매처별 일별 할인율 (index = day - trackStart) */
  storePct: Map<StoreId, Uint8Array>;
  /** 판매처별 현재 진행 중인 할인 종료일 */
  storeSaleEnd: Map<StoreId, DayNum>;
  bestPrice: Int32Array;
  bestStore: Uint8Array; // game.stores 인덱스
  bestPct: Uint8Array;
  windows: RawWindow[];
  /** 각 판매처의 할인 종료일을 판매처가 제공하는지 (실데이터: Steam 은 미제공) */
  saleEndKnown?: boolean;
}

const STEPS = [10, 15, 20, 25, 30, 33, 35, 40, 45, 50, 55, 60, 65, 67, 70, 75, 80, 85, 90];

export function snapDiscount(x: number): number {
  const v = x * 100;
  if (v < 7) return 0;
  let best = STEPS[0];
  for (const s of STEPS) if (Math.abs(s - v) < Math.abs(best - v)) best = s;
  return best;
}

const MONTH = 30.44;

function depthAt(game: CatalogGame, ageMonths: number): number {
  const p = publisherProfile(game.publisher);
  if (ageMonths < 1.2) return 0;
  return p.maxDepth * (1 - Math.exp(-ageMonths / p.tau));
}

const RESELLERS: StoreId[] = ['fanatical', 'humble', 'gmg'];

export function generateWindows(game: CatalogGame, today: DayNum): RawWindow[] {
  const prof = publisherProfile(game.publisher);
  const release = toDay(game.releaseDate);
  const has = (s: StoreId) => game.stores.includes(s);
  const out: RawWindow[] = [];
  const age = (d: DayNum) => (d - release) / MONTH;

  // 1) 플랫폼/판매처 시즌 행사
  for (const o of allOccurrences()) {
    if (o.start < release + 20 || o.start > today) continue;
    if (o.kind === 'publisher' && o.publisher !== game.publisher) continue;
    const stores = o.stores.filter(has);
    if (stores.length === 0) continue;
    const rng = rngFor('evt', game.id, o.id);
    const a = age(o.start);
    const ageFactor = a < 2 ? 0.12 : a < 4 ? 0.6 : 1;
    const part = o.kind === 'publisher' ? 0.85 : prof.participation;
    if (rng() > part * ageFactor) continue;
    const mult = o.kind === 'publisher' ? 0.9 : o.seriesId.startsWith('steam-') ? seriesMult(o.seriesId) : 0.95;
    const pct = snapDiscount(depthAt(game, a) * mult * (0.88 + rng() * 0.2));
    if (pct === 0) continue;
    out.push({ start: o.start, end: o.end, pct, stores, kind: o.kind === 'publisher' ? 'publisher_sale' : 'platform_event', label: o.name });
    // Steam 행사 기간에는 공인 키 판매처, 퍼블리셔 스토어도 비슷한 할인을 진행하는 경우가 많다
    if (o.seriesId.startsWith('steam-')) {
      for (const r of [...RESELLERS, 'ubisoft', 'ea'] as StoreId[]) {
        if (!has(r)) continue;
        const rr = rngFor('mirror', game.id, o.id, r);
        if (rr() < 0.6) {
          const idx = STEPS.indexOf(pct);
          const bumped = rr() < 0.35 && idx >= 0 && idx < STEPS.length - 1 ? STEPS[idx + 1] : pct;
          out.push({ start: o.start, end: o.end, pct: bumped, stores: [r], kind: 'reseller', label: `${o.name} 연계` });
        }
      }
    }
  }

  // 2) 출시 기념일 할인
  if (prof.anniversary) {
    for (let k = 1; k < 20; k++) {
      const ann = release + Math.round(k * 365.25);
      if (ann - 2 > today) break;
      const rng = rngFor('anniv', game.id, k);
      if (rng() > 0.7) continue;
      const pct = snapDiscount(depthAt(game, age(ann)) * 0.85 * (0.9 + rng() * 0.2));
      if (pct) out.push({ start: ann - 2, end: ann + 5, pct, stores: game.stores.filter((s) => !RESELLERS.includes(s)), kind: 'anniversary', label: `출시 ${k}주년 기념` });
    }
  }

  // 3) DLC 출시 연계 할인
  for (const dlc of game.dlcs) {
    const d = toDay(dlc.date);
    if (d - 3 > today) continue;
    const rng = rngFor('dlc', game.id, dlc.id);
    if (rng() > 0.75) continue;
    const pct = snapDiscount(Math.max(depthAt(game, age(d)), 0.25) * (0.9 + rng() * 0.15));
    if (pct) out.push({ start: d - 3, end: d + 10, pct, stores: game.stores, kind: 'dlc', label: `${dlc.name} 출시 연계` });
  }

  // 4) 후속작 출시 연계 할인 (전작)
  for (const s of SEQUELS.filter((x) => x.from === game.id)) {
    const seq = CATALOG.find((g) => g.id === s.to);
    if (!seq) continue;
    const d = toDay(seq.releaseDate);
    if (d - 2 > today) continue;
    const rng = rngFor('sequel', game.id, s.to);
    const pct = snapDiscount(Math.min(0.9, depthAt(game, age(d)) * 1.12 * (0.95 + rng() * 0.1)));
    if (pct) out.push({ start: d - 2, end: d + 14, pct, stores: game.stores, kind: 'sequel', label: `${seq.title} 출시 연계` });
  }

  // 5) 일반 할인 (주중/주말 특가, 판매처 단독 할인)
  if (prof.regularPerYear > 0) {
    const rng = rngFor('regular', game.id);
    const meanGap = 365 / prof.regularPerYear;
    let d = release + 90 + Math.floor(rng() * meanGap);
    while (d <= today) {
      const store = pickStore(game, rng());
      const len = 4 + Math.floor(rng() * 5);
      const pct = snapDiscount(depthAt(game, age(d)) * 0.72 * (0.85 + rng() * 0.3));
      if (pct) out.push({ start: d, end: d + len - 1, pct, stores: [store], kind: 'regular', label: '판매처 특가' });
      d += Math.max(25, Math.round(meanGap * (0.55 + rng() * 0.9)));
    }
  }

  return out.filter((w) => w.start <= today).sort((a, b) => a.start - b.start);
}

function seriesMult(id: string): number {
  switch (id) {
    case 'steam-summer':
    case 'steam-winter':
      return 1.0;
    case 'steam-autumn':
      return 0.95;
    case 'steam-spring':
      return 0.88;
    default:
      return 0.85;
  }
}

function pickStore(game: CatalogGame, r: number): StoreId {
  if (r < 0.4) return game.stores[0];
  const others = game.stores.slice(1);
  if (others.length === 0) return game.stores[0];
  return others[Math.floor(((r - 0.4) / 0.6) * others.length) % others.length];
}

const STORE_PRIORITY: StoreId[] = ['steam', 'epic', 'stove', 'gog', 'ubisoft', 'ea', 'gmg', 'fanatical', 'humble'];

/**
 * @param today 이력 생성 종료일 (이 날짜 이후 시작하는 할인 구간은 생성하지 않음)
 * @param anchor 데모 시나리오의 '추적 시작일' 계산 기준일 (기본: today)
 */
export function buildSeries(game: CatalogGame, today: DayNum, anchor: DayNum = today): GameSeries {
  const release = toDay(game.releaseDate);
  const trackStart = game.trackingDays ? Math.max(release, anchor - game.trackingDays) : release;
  const len = Math.max(1, today - trackStart + 1);
  const windows = generateWindows(game, today);
  const storePct = new Map<StoreId, Uint8Array>();
  const storeSaleEnd = new Map<StoreId, DayNum>();
  for (const s of game.stores) storePct.set(s, new Uint8Array(len));
  for (const w of windows) {
    for (const s of w.stores) {
      const arr = storePct.get(s);
      if (!arr) continue;
      const from = Math.max(w.start, trackStart);
      const to = Math.min(w.end, today);
      for (let d = from; d <= to; d++) {
        const i = d - trackStart;
        if (w.pct > arr[i]) arr[i] = w.pct;
      }
      if (w.start <= today && w.end >= today) {
        const prev = storeSaleEnd.get(s);
        const curPct = arr[today - trackStart];
        if (curPct === w.pct && (prev === undefined || w.end > prev)) storeSaleEnd.set(s, w.end);
      }
    }
  }
  const base = game.basePrice;
  const bestPrice = new Int32Array(len);
  const bestStore = new Uint8Array(len);
  const bestPct = new Uint8Array(len);
  const order = [...game.stores].sort((a, b) => STORE_PRIORITY.indexOf(a) - STORE_PRIORITY.indexOf(b));
  for (let i = 0; i < len; i++) {
    let bp = Infinity;
    let bs = 0;
    let bpct = 0;
    for (const s of order) {
      const p = storePct.get(s)![i];
      const price = roundPrice(base * (1 - p / 100));
      if (price < bp) {
        bp = price;
        bs = game.stores.indexOf(s);
        bpct = p;
      }
    }
    bestPrice[i] = bp;
    bestStore[i] = bs;
    bestPct[i] = bpct;
  }
  return { game, release, trackStart, today, base, storePct, storeSaleEnd, bestPrice, bestStore, bestPct, windows };
}

const STATS_REFERENCE = toDay('2026-11-30');

/**
 * 시점별 이용자 통계 (데모) — 날짜만의 함수로 정의하여,
 * 백테스트에서 과거 시점의 유사도 계산에 미래 통계가 섞이지 않도록 한다.
 */
export function statsAt(game: CatalogGame, day: DayNum) {
  const release = toDay(game.releaseDate);
  const f = (d: DayNum) => 1 - Math.exp(-(Math.max(0, d - release) + 30) / 450);
  const ratio = f(day) / f(STATS_REFERENCE);
  return {
    owners: Math.round(game.owners * ratio),
    reviews: Math.round(game.reviews * ratio),
  };
}
