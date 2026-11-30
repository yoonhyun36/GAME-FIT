import { describe, expect, it } from 'vitest';
import { chosung, matchScore } from '@/lib/search';
import { recommend } from '@/lib/recommend';
import { optimizeEditions } from '@/lib/editions';
import { applyFilters, DEFAULT_FILTERS, filtersFromParams, filtersToQuery } from '@/lib/filters';
import { buildNotifications } from '@/lib/alerts';
import type { EditionProduct, GameSummary, HorizonPrediction } from '@/lib/types';

const h = (p: Partial<HorizonPrediction>): HorizonPrediction => ({
  days: 30, expectedMin: 30000, rangeLow: 30000, rangeHigh: 30000, median: 30000, expectedDiscount: 0, probCheaper: 0, probNewAtl: 0, probDeep: 0, expectedSavings: 0, confidence: 50, ...p,
});

describe('검색', () => {
  it('초성 추출', () => {
    expect(chosung('엘든 링')).toBe('ㅇㄷㄹ');
  });
  it('한글·영문·초성 검색', () => {
    const g = { title: '하데스', titleEn: 'Hades' };
    expect(matchScore('하데', g)).toBeGreaterThan(0);
    expect(matchScore('hades', g)).toBeGreaterThan(0);
    expect(matchScore('ㅎㄷㅅ', g)).toBeGreaterThan(0);
    expect(matchScore('엘든', g)).toBe(0);
  });
});

describe('구매 시점 추천', () => {
  const base = { currentPrice: 30000, basePrice: 60000, atlPrice: 30000, currentDiscount: 50, today: '2026-12-01' };
  it('역대 최저가이고 추가 절약 여지가 작으면 지금 구매', () => {
    expect(recommend(base, h({ expectedMin: 29000, expectedSavings: 1000, probCheaper: 0.2 })).status).toBe('buy_now');
  });
  it('큰 절약이 예상되고 확률이 높으면 대기', () => {
    expect(recommend({ ...base, currentPrice: 60000, currentDiscount: 0 }, h({ expectedMin: 30000, expectedSavings: 30000, probCheaper: 0.9 })).status).toBe('wait');
  });
  it('중간이면 모두 합리적', () => {
    expect(recommend({ ...base, currentPrice: 40000 }, h({ expectedMin: 37000, expectedSavings: 3000, probCheaper: 0.5, probDeep: 0.1 })).status).toBe('either');
  });
  it('보장 표현을 쓰지 않는다', () => {
    const r = recommend({ ...base, currentPrice: 60000 }, h({ expectedMin: 30000, expectedSavings: 30000, probCheaper: 0.9 }));
    expect([r.headline, ...r.reasons].join(' ')).not.toMatch(/확실|보장합니다|반드시/);
  });
});

describe('에디션·DLC 최적화', () => {
  const products: EditionProduct[] = [
    { id: 'std', name: '일반판', type: 'base', contents: ['base'], basePrice: 60000, price: 30000, discount: 50 },
    { id: 'dlc', name: 'DLC', type: 'dlc', contents: ['dlc'], basePrice: 30000, price: 24000, discount: 20 },
    { id: 'complete', name: '완전판', type: 'complete', contents: ['base', 'dlc'], basePrice: 75000, price: 37500, discount: 50 },
  ];
  const contents = [{ id: 'base', name: '본편' }, { id: 'dlc', name: 'DLC' }];
  it('같은 콘텐츠를 가장 싸게 얻는 조합을 고른다', () => {
    const r = optimizeEditions(contents, products, [], ['base', 'dlc']);
    expect(r[0].products.map((p) => p.id)).toEqual(['complete']);
    expect(r[0].cost).toBe(37500);
  });
  it('본편 보유 시 DLC 단품을 고르고, 완전판은 중복 비용을 계산한다', () => {
    const r = optimizeEditions(contents, products, ['base'], ['base', 'dlc']);
    expect(r[0].products.map((p) => p.id)).toEqual(['dlc']);
    const complete = r.find((o) => o.products[0].id === 'complete')!;
    expect(complete.duplicateCost).toBeGreaterThan(0);
  });
});

describe('탐색 필터', () => {
  const mk = (id: string, o: Partial<GameSummary>): GameSummary =>
    ({ id, title: id, titleEn: id, developer: 'd', publisher: 'p', genres: ['RPG'], tags: [], releaseDate: '2020-01-01', stores: ['steam'], currentPrice: 10000, currentDiscount: 0, rating: 80, koreanSupport: 'subtitles', isAtl: false, popularity: 50, priceStatus: 'ok', predictionAvailable: true, recommendation: { status: 'either' }, horizons: [h({ days: 30 })], ...o }) as unknown as GameSummary;
  const list = [
    mk('a', { currentPrice: 5000, currentDiscount: 50, popularity: 10, releaseDate: '2024-01-01' }),
    mk('b', { currentPrice: 20000, popularity: 90, koreanSupport: 'none', horizons: [h({ days: 30, probCheaper: 0.9, expectedSavings: 8000 })] }),
    mk('c', { currentPrice: 15000, currentDiscount: 20, genres: ['전략'], isAtl: true }),
  ];
  it('정렬 기준', () => {
    expect(applyFilters(list, { ...DEFAULT_FILTERS, sort: 'price' }).map((g) => g.id)).toEqual(['a', 'c', 'b']);
    expect(applyFilters(list, { ...DEFAULT_FILTERS, sort: 'popular' })[0].id).toBe('b');
    expect(applyFilters(list, { ...DEFAULT_FILTERS, sort: 'discount' })[0].id).toBe('a');
    expect(applyFilters(list, { ...DEFAULT_FILTERS, sort: 'savings' })[0].id).toBe('b');
    expect(applyFilters(list, { ...DEFAULT_FILTERS, sort: 'release' })[0].id).toBe('a');
  });
  it('조건 필터', () => {
    expect(applyFilters(list, { ...DEFAULT_FILTERS, korean: 'supported' }).map((g) => g.id)).not.toContain('b');
    expect(applyFilters(list, { ...DEFAULT_FILTERS, atlOnly: true }).map((g) => g.id)).toEqual(['c']);
    expect(applyFilters(list, { ...DEFAULT_FILTERS, genres: ['전략'] }).map((g) => g.id)).toEqual(['c']);
    expect(applyFilters(list, { ...DEFAULT_FILTERS, moreExpected: true }).map((g) => g.id)).toEqual(['b']);
    expect(applyFilters(list, { ...DEFAULT_FILTERS, priceMax: 10000 }).map((g) => g.id)).toEqual(['a']);
  });
  it('URL 쿼리 왕복', () => {
    const f = { ...DEFAULT_FILTERS, q: '엘든', genres: ['RPG'], atlOnly: true, sort: 'savings' as const, priceMax: 30000 };
    expect(filtersFromParams(Object.fromEntries(new URLSearchParams(filtersToQuery(f))))).toEqual(f);
  });
});

describe('알림', () => {
  const src = { id: 'x', title: 'X', currentPrice: 20000, basePrice: 40000, atlPrice: 20000, isAtl: true, currentDiscount: 50, saleEndsAt: '2026-12-02', price7dAgo: 40000, prob30: 0.8, savings30: 5000, min30: 15000, rec: 'wait' as const };
  const all = { priceDrop: true, targetReached: true, newAtl: true, saleEnding: true, morePredicted: true, predictionChanged: true };
  it('6가지 조건을 평가하고 예측 알림을 구분한다', () => {
    const n = buildNotifications([{ id: 'x', addedPrice: 40000, targetPrice: 25000, alerts: all }], [src], { x: { rec: 'buy_now', min30: 20000 } }, '2026-12-01');
    const types = n.map((x) => x.type).sort();
    expect(types).toEqual(['morePredicted', 'newAtl', 'predictionChanged', 'priceDrop', 'saleEnding', 'targetReached']);
    expect(n.filter((x) => x.isPrediction).map((x) => x.type).sort()).toEqual(['morePredicted', 'predictionChanged']);
  });
  it('꺼진 알림은 생성하지 않는다', () => {
    const off = Object.fromEntries(Object.keys(all).map((k) => [k, false])) as typeof all;
    expect(buildNotifications([{ id: 'x', addedPrice: 40000, alerts: off }], [src], {}, '2026-12-01')).toHaveLength(0);
  });
});
