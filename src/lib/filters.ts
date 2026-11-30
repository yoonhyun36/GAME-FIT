import type { GameSummary, Recommendation, StoreId } from './types';
import { horizonFor } from './recommend';
import { matchScore } from './search';

export type SortKey = 'popular' | 'price' | 'discount' | 'savings' | 'prob' | 'release';

export const SORT_LABEL: Record<SortKey, string> = {
  popular: '인기순',
  price: '현재 가격 낮은 순',
  discount: '할인율 높은 순',
  savings: '예상 절약 금액 높은 순',
  prob: '추가 할인 가능성 높은 순',
  release: '출시일 최신순',
};

export interface ExploreFilters {
  q: string;
  genres: string[];
  stores: StoreId[];
  developer: string;
  publisher: string;
  yearFrom: number | null;
  yearTo: number | null;
  priceMin: number | null;
  priceMax: number | null;
  discountMin: number;
  ratingMin: number;
  korean: 'any' | 'supported' | 'full';
  atlOnly: boolean;
  saleOnly: boolean;
  moreExpected: boolean;
  savingsMin: number;
  rec: 'any' | Recommendation;
  sort: SortKey;
}

export const DEFAULT_FILTERS: ExploreFilters = {
  q: '',
  genres: [],
  stores: [],
  developer: '',
  publisher: '',
  yearFrom: null,
  yearTo: null,
  priceMin: null,
  priceMax: null,
  discountMin: 0,
  ratingMin: 0,
  korean: 'any',
  atlOnly: false,
  saleOnly: false,
  moreExpected: false,
  savingsMin: 0,
  rec: 'any',
  sort: 'popular',
};

export function applyFilters(list: GameSummary[], f: ExploreFilters, horizon = 30): GameSummary[] {
  const scored = list
    .map((g) => ({ g, s: f.q ? matchScore(f.q, { title: g.title, titleEn: g.titleEn, extra: [g.developer, g.publisher, ...g.genres, ...g.tags] }) : 1 }))
    .filter(({ g, s }) => {
      if (s <= 0) return false;
      const h = horizonFor(g.horizons, horizon);
      const year = Number(g.releaseDate.slice(0, 4));
      if (f.genres.length && !f.genres.some((x) => g.genres.includes(x) || g.tags.includes(x))) return false;
      if (f.stores.length && !f.stores.some((x) => g.stores.includes(x))) return false;
      if (f.developer && g.developer !== f.developer) return false;
      if (f.publisher && g.publisher !== f.publisher) return false;
      if (f.yearFrom !== null && year < f.yearFrom) return false;
      if (f.yearTo !== null && year > f.yearTo) return false;
      if (f.priceMin !== null && g.currentPrice < f.priceMin) return false;
      if (f.priceMax !== null && g.currentPrice > f.priceMax) return false;
      if (g.currentDiscount < f.discountMin) return false;
      if (f.ratingMin > 0 && (g.rating === null || g.rating < f.ratingMin)) return false;
      if (f.korean === 'supported' && (g.koreanSupport === 'none' || g.koreanSupport === 'unknown')) return false;
      if (f.korean === 'full' && g.koreanSupport !== 'full') return false;
      if ((f.atlOnly || f.saleOnly || f.priceMin !== null || f.priceMax !== null || f.discountMin > 0) && g.priceStatus !== 'ok') return false;
      if (f.atlOnly && !g.isAtl) return false;
      if (f.saleOnly && g.currentDiscount === 0) return false;
      if (f.moreExpected && (!g.predictionAvailable || h.probCheaper < 0.5)) return false;
      if (f.savingsMin > 0 && h.expectedSavings < f.savingsMin) return false;
      if (f.rec !== 'any' && g.recommendation.status !== f.rec) return false;
      return true;
    });
  const key = (g: GameSummary) => horizonFor(g.horizons, horizon);
  const cmp: Record<SortKey, (a: GameSummary, b: GameSummary) => number> = {
    popular: (a, b) => b.popularity - a.popularity,
    price: (a, b) => a.currentPrice - b.currentPrice,
    discount: (a, b) => b.currentDiscount - a.currentDiscount,
    savings: (a, b) => key(b).expectedSavings - key(a).expectedSavings,
    prob: (a, b) => key(b).probCheaper - key(a).probCheaper,
    release: (a, b) => b.releaseDate.localeCompare(a.releaseDate),
  };
  return scored
    .sort((a, b) => (f.q && b.s !== a.s ? b.s - a.s : 0) || cmp[f.sort](a.g, b.g) || a.g.title.localeCompare(b.g.title))
    .map((x) => x.g);
}

/** URL 쿼리 ↔ 필터 */
export function filtersFromParams(p: Record<string, string | undefined>): ExploreFilters {
  const f: ExploreFilters = { ...DEFAULT_FILTERS };
  if (p.q) f.q = p.q;
  if (p.genre) f.genres = p.genre.split(',');
  if (p.store) f.stores = p.store.split(',') as StoreId[];
  if (p.dev) f.developer = p.dev;
  if (p.pub) f.publisher = p.pub;
  if (p.yf) f.yearFrom = Number(p.yf);
  if (p.yt) f.yearTo = Number(p.yt);
  if (p.pmin) f.priceMin = Number(p.pmin);
  if (p.pmax) f.priceMax = Number(p.pmax);
  if (p.dmin) f.discountMin = Number(p.dmin);
  if (p.rmin) f.ratingMin = Number(p.rmin);
  if (p.ko === 'supported' || p.ko === 'full') f.korean = p.ko;
  if (p.atl === '1') f.atlOnly = true;
  if (p.sale === '1') f.saleOnly = true;
  if (p.more === '1') f.moreExpected = true;
  if (p.smin) f.savingsMin = Number(p.smin);
  if (p.rec === 'buy_now' || p.rec === 'either' || p.rec === 'wait' || p.rec === 'insufficient') f.rec = p.rec;
  if (p.sort && p.sort in SORT_LABEL) f.sort = p.sort as SortKey;
  return f;
}

export function filtersToQuery(f: ExploreFilters): string {
  const q = new URLSearchParams();
  if (f.q) q.set('q', f.q);
  if (f.genres.length) q.set('genre', f.genres.join(','));
  if (f.stores.length) q.set('store', f.stores.join(','));
  if (f.developer) q.set('dev', f.developer);
  if (f.publisher) q.set('pub', f.publisher);
  if (f.yearFrom !== null) q.set('yf', String(f.yearFrom));
  if (f.yearTo !== null) q.set('yt', String(f.yearTo));
  if (f.priceMin !== null) q.set('pmin', String(f.priceMin));
  if (f.priceMax !== null) q.set('pmax', String(f.priceMax));
  if (f.discountMin) q.set('dmin', String(f.discountMin));
  if (f.ratingMin) q.set('rmin', String(f.ratingMin));
  if (f.korean !== 'any') q.set('ko', f.korean);
  if (f.atlOnly) q.set('atl', '1');
  if (f.saleOnly) q.set('sale', '1');
  if (f.moreExpected) q.set('more', '1');
  if (f.savingsMin) q.set('smin', String(f.savingsMin));
  if (f.rec !== 'any') q.set('rec', f.rec);
  if (f.sort !== 'popular') q.set('sort', f.sort);
  return q.toString();
}
