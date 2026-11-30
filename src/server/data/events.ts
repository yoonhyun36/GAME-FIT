import type { StoreId } from '@/lib/types';
import {
  type DayNum,
  ymd,
  weekday,
  weekdayBetween,
  lastWeekdayOfMonth,
  nthWeekday,
  yearOf,
  fromDay,
} from '@/lib/date';
import { rngFor } from '@/lib/rng';
import { PUBLISHERS } from './publishers';

/**
 * 할인 행사 캘린더 (데모)
 * 실제 플랫폼의 공식 일정이 아니라, 과거 관행을 흉내 낸 규칙 기반 가상 일정이다.
 * announcedAt(공지일) 이전에는 해당 일정을 '확정'으로 사용할 수 없다 (백테스트 누수 방지).
 */
export interface EventSeries {
  id: string;
  name: string;
  kind: 'platform' | 'reseller' | 'publisher';
  stores: StoreId[];
  leadDays: number;
  depthMult: number;
  publisher?: string;
  periodDays: number;
}

export interface EventOccurrence {
  id: string;
  seriesId: string;
  name: string;
  kind: EventSeries['kind'];
  stores: StoreId[];
  start: DayNum;
  end: DayNum; // inclusive
  announcedAt: DayNum;
  publisher?: string;
}

/** 설날(음력 1월 1일) 양력 날짜 */
const LUNAR_NEW_YEAR: Record<number, [number, number]> = {
  2011: [2, 3], 2012: [1, 23], 2013: [2, 10], 2014: [1, 31], 2015: [2, 19], 2016: [2, 8], 2017: [1, 28],
  2018: [2, 16], 2019: [2, 5], 2020: [1, 25], 2021: [2, 12], 2022: [2, 1], 2023: [1, 22], 2024: [2, 10],
  2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3],
};

const thanksgiving = (y: number) => nthWeekday(y, 11, 4, 4);

type Rule = (y: number) => { start: DayNum; end: DayNum } | null;

const PLATFORM_SERIES: (EventSeries & { rule: Rule })[] = [
  {
    id: 'steam-lunar', name: 'Steam 설날 할인', kind: 'platform', stores: ['steam'], leadDays: 150, depthMult: 0.85, periodDays: 365,
    rule: (y) => {
      const l = LUNAR_NEW_YEAR[y];
      if (!l) return null;
      let d = ymd(y, l[0], l[1]) + 1;
      while (weekday(d) !== 4) d--;
      return { start: d, end: d + 7 };
    },
  },
  {
    id: 'steam-spring', name: 'Steam 봄 할인', kind: 'platform', stores: ['steam'], leadDays: 150, depthMult: 0.88, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 3, 12, 18, 4); return { start: s, end: s + 7 }; },
  },
  {
    id: 'steam-summer', name: 'Steam 여름 할인', kind: 'platform', stores: ['steam'], leadDays: 150, depthMult: 1.0, periodDays: 365,
    rule: (y) => { const s = lastWeekdayOfMonth(y, 6, 4); return { start: s, end: s + 14 }; },
  },
  {
    id: 'steam-autumn', name: 'Steam 가을 할인', kind: 'platform', stores: ['steam'], leadDays: 150, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const s = thanksgiving(y) - 2; return { start: s, end: s + 7 }; },
  },
  {
    id: 'steam-winter', name: 'Steam 겨울 할인', kind: 'platform', stores: ['steam'], leadDays: 150, depthMult: 1.0, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 12, 17, 23, 4); return { start: s, end: s + 14 }; },
  },
  {
    id: 'epic-mega', name: 'Epic 메가 세일', kind: 'platform', stores: ['epic'], leadDays: 30, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 5, 14, 20, 4); return { start: s, end: s + 28 }; },
  },
  {
    id: 'epic-holiday', name: 'Epic 홀리데이 세일', kind: 'platform', stores: ['epic'], leadDays: 30, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 12, 11, 17, 4); return { start: s, end: s + 21 }; },
  },
  {
    id: 'stove-summer', name: 'STOVE 여름 할인', kind: 'platform', stores: ['stove'], leadDays: 14, depthMult: 0.9, periodDays: 365,
    rule: (y) => { const s = nthWeekday(y, 7, 1, 3); return { start: s, end: s + 14 }; },
  },
  {
    id: 'stove-yearend', name: 'STOVE 연말 할인', kind: 'platform', stores: ['stove'], leadDays: 14, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 12, 15, 21, 3); return { start: s, end: s + 18 }; },
  },
  {
    id: 'gog-summer', name: 'GOG 여름 할인', kind: 'platform', stores: ['gog'], leadDays: 7, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 6, 9, 15, 2); return { start: s, end: s + 14 }; },
  },
  {
    id: 'gog-winter', name: 'GOG 겨울 할인', kind: 'platform', stores: ['gog'], leadDays: 7, depthMult: 1.0, periodDays: 365,
    rule: (y) => { const s = weekdayBetween(y, 12, 9, 15, 2); return { start: s, end: s + 21 }; },
  },
  {
    id: 'reseller-bf', name: '블랙 프라이데이 (공인 키 판매처)', kind: 'reseller', stores: ['fanatical', 'humble', 'gmg'], leadDays: 7, depthMult: 0.95, periodDays: 365,
    rule: (y) => { const bf = thanksgiving(y) + 1; return { start: bf - 7, end: bf + 3 }; },
  },
];

export const SERIES: EventSeries[] = [
  ...PLATFORM_SERIES.map(({ rule: _r, ...s }) => s),
  ...Object.entries(PUBLISHERS)
    .filter(([, p]) => p.salePeriod > 0)
    .map(([name, p]) => ({
      id: `pub-${slug(name)}`,
      name: `${name} 퍼블리셔 세일`,
      kind: 'publisher' as const,
      stores: ['steam', 'epic', 'ubisoft', 'ea', 'fanatical', 'gmg', 'humble'] as StoreId[],
      leadDays: 7,
      depthMult: 0.9,
      publisher: name,
      periodDays: p.salePeriod,
    })),
];

export const SERIES_BY_ID = new Map(SERIES.map((s) => [s.id, s]));

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

const FIRST_YEAR = 2011;
const LAST_YEAR = 2029;

let cache: EventOccurrence[] | null = null;

/** 전체 행사 발생 일정 (생성 규칙 기준의 '실제' 일정) */
export function allOccurrences(): EventOccurrence[] {
  if (cache) return cache;
  const out: EventOccurrence[] = [];
  for (const s of PLATFORM_SERIES) {
    for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) {
      const r = s.rule(y);
      if (!r) continue;
      out.push({
        id: `${s.id}-${y}`, seriesId: s.id, name: `${s.name} ${y}`, kind: s.kind, stores: s.stores,
        start: r.start, end: r.end, announcedAt: r.start - s.leadDays,
      });
    }
  }
  for (const [name, p] of Object.entries(PUBLISHERS)) {
    if (p.salePeriod <= 0) continue;
    const sid = `pub-${slug(name)}`;
    const rng = rngFor('pubsale', name);
    let d = ymd(FIRST_YEAR, 1, 1) + Math.floor(rng() * p.salePeriod);
    const endLimit = ymd(LAST_YEAR, 12, 31);
    let i = 0;
    while (d < endLimit) {
      const dur = 7 + Math.floor(rng() * 8);
      out.push({
        id: `${sid}-${i}`, seriesId: sid, name: `${name} 퍼블리셔 세일`, kind: 'publisher', publisher: name,
        stores: SERIES_BY_ID.get(sid)!.stores, start: d, end: d + dur - 1, announcedAt: d - 7,
      });
      i++;
      d += p.salePeriod + Math.round((rng() - 0.5) * 24);
    }
  }
  out.sort((a, b) => a.start - b.start);
  cache = out;
  return out;
}

export interface KnownEvent {
  seriesId: string;
  name: string;
  kind: EventSeries['kind'];
  stores: StoreId[];
  publisher?: string;
  start: DayNum;
  end: DayNum;
  status: 'past' | 'ongoing' | 'confirmed' | 'predicted';
  uncertainty: number; // 일
}

/**
 * cutoff 시점에 '알 수 있는' 행사 정보.
 * - 이미 시작된 행사, 공지된(announcedAt <= cutoff) 행사: 정확한 일정
 * - 공지 전 행사: 같은 시리즈의 과거 일정으로부터 재귀적으로 추정한 '예측' 일정
 * useConfirmations=false 이면 공지된 미래 일정도 사용하지 않고 모두 과거 패턴으로 추정한다.
 */
export function knownEvents(cutoff: DayNum, horizonDays: number, useConfirmations: boolean, occurrences: EventOccurrence[] = allOccurrences()): KnownEvent[] {
  const occ = occurrences;
  const out: KnownEvent[] = [];
  const bySeries = new Map<string, EventOccurrence[]>();
  for (const o of occ) {
    if (!bySeries.has(o.seriesId)) bySeries.set(o.seriesId, []);
    bySeries.get(o.seriesId)!.push(o);
  }
  const limit = cutoff + horizonDays;
  for (const [sid, list] of bySeries) {
    const first = list[0];
    // 실데이터 모드의 운영자 등록 행사는 시리즈 정의가 없을 수 있다 → 연 1회 반복 행사로 간주
    const series: EventSeries = SERIES_BY_ID.get(sid) ?? {
      id: sid, name: first.name.replace(/\s*\d{4}$/, ''), kind: first.kind, stores: first.stores, leadDays: 0, depthMult: 1, publisher: first.publisher, periodDays: 365,
    };
    const known: EventOccurrence[] = [];
    for (const o of list) {
      if (o.start <= cutoff) known.push(o);
      else if (useConfirmations && o.announcedAt <= cutoff) known.push(o);
    }
    for (const o of known) {
      if (o.end < cutoff - 800) continue;
      const status: KnownEvent['status'] = o.end < cutoff ? 'past' : o.start <= cutoff ? 'ongoing' : 'confirmed';
      out.push({ seriesId: sid, name: o.name, kind: o.kind, stores: o.stores, publisher: o.publisher, start: o.start, end: o.end, status, uncertainty: 0 });
    }
    // 예측 일정: 마지막으로 알려진 일정 이후를 과거 패턴으로 외삽
    const pastStarts = list.filter((o) => o.start <= cutoff);
    if (pastStarts.length === 0 || known.length === 0) continue;
    const last = known[known.length - 1];
    const len = last.end - last.start;
    if (series.periodDays >= 365) {
      const lastDate = new Date(last.start * 86400000);
      const m = lastDate.getUTCMonth() + 1;
      const d = lastDate.getUTCDate();
      for (let y = yearOf(last.start) + 1; y <= yearOf(limit) + 1; y++) {
        const target = ymd(y, m, d);
        let delta = (weekday(last.start) - weekday(target) + 7) % 7;
        if (delta > 3) delta -= 7;
        const start = target + delta;
        if (start > limit) break;
        if (start <= cutoff) continue;
        out.push({ seriesId: sid, name: `${series.name} (예측)`, kind: series.kind, stores: series.stores, publisher: series.publisher, start, end: start + len, status: 'predicted', uncertainty: 7 });
      }
    } else {
      const recent = pastStarts.slice(-6);
      const gaps = recent.slice(1).map((o, i) => o.start - recent[i].start);
      const interval = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : series.periodDays;
      const sd = gaps.length > 1 ? Math.sqrt(gaps.reduce((a, g) => a + (g - interval) ** 2, 0) / gaps.length) : 12;
      const unc = Math.max(5, Math.round(sd));
      let start = last.start;
      for (let k = 0; k < 12; k++) {
        start += interval;
        if (start > limit) break;
        if (start <= cutoff) continue;
        out.push({ seriesId: sid, name: `${series.name} (예측)`, kind: series.kind, stores: series.stores, publisher: series.publisher, start, end: start + len, status: 'predicted', uncertainty: unc });
      }
    }
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

export function occurrenceLabel(o: { start: DayNum; end: DayNum }) {
  return `${fromDay(o.start)}~${fromDay(o.end)}`;
}
