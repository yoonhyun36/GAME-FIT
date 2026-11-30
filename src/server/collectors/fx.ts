import { fetchJson, type CallStats } from './http';

/** 유럽중앙은행 기준환율 (Frankfurter). 해외 판매처 가격의 원화 '단순 환산'에만 사용한다. */
export async function fetchKrwRates(stats: CallStats) {
  const j = await fetchJson<{ date: string; rates: Record<string, number> }>(`https://api.frankfurter.dev/v1/latest?base=KRW&symbols=USD,EUR,GBP`, {
    source: 'frankfurter',
    minIntervalMs: 1000,
    stats,
  });
  // base=KRW → 1 KRW = r USD.  1 USD = 1/r KRW
  return Object.entries(j.rates).map(([cur, r]) => ({ base: cur, quote: 'KRW', rate: 1 / r, date: j.date }));
}
