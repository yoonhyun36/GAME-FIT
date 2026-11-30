import type { HorizonPrediction, Recommendation, RecommendationView } from './types';
import { krw, prob } from './format';
import { formatKDate, formatRange, diffDays } from './date';

export const REC_LABEL: Record<Recommendation, string> = {
  buy_now: '지금 구매 추천',
  either: '구매·대기 모두 합리적',
  wait: '할인 대기 추천',
  insufficient: '예측 보류 (데이터 부족)',
};

export interface RecInput {
  currentPrice: number;
  basePrice: number;
  atlPrice: number;
  currentDiscount: number;
  saleEndsAt?: string;
  today: string;
}

/**
 * 구매 시점 추천 (규칙 기반)
 * 예측은 가상 데이터 기반 시뮬레이션이며 실제 가격을 보장하지 않으므로, 모든 문구는 '예상'·'가능성' 표현을 사용한다.
 */
export function recommend(input: RecInput, h: HorizonPrediction): RecommendationView {
  const { currentPrice, atlPrice, saleEndsAt, today } = input;
  if (currentPrice === 0) {
    return { status: 'buy_now', label: REC_LABEL.buy_now, headline: '현재 무료로 받을 수 있습니다.', reasons: [], horizon: h.days };
  }
  const savingsPct = currentPrice > 0 ? h.expectedSavings / currentPrice : 0;
  const isAtl = currentPrice <= atlPrice * 1.01;
  const nearAtl = currentPrice <= atlPrice * 1.1;
  const endDays = saleEndsAt ? diffDays(saleEndsAt, today) : null;

  let status: Recommendation;
  if (isAtl && savingsPct < 0.1) status = 'buy_now';
  else if (savingsPct < 0.05 && h.probCheaper < 0.4) status = 'buy_now';
  else if (savingsPct >= 0.15 && h.probCheaper >= 0.5) status = 'wait';
  else if (savingsPct >= 0.1 && h.probDeep >= 0.45) status = 'wait';
  else status = 'either';

  const reasons: string[] = [];
  if (isAtl) reasons.push(`현재 가격 ${krw(currentPrice)}은 추적 기간 중 역대 최저가와 동일합니다.`);
  else reasons.push(`현재 가격 ${krw(currentPrice)}은 역대 최저가 ${krw(atlPrice)}보다 ${Math.round((currentPrice / atlPrice - 1) * 100)}% 높습니다.`);
  if (h.bestWindow) {
    reasons.push(`${h.bestWindow.label}(${formatRange(h.bestWindow.start, h.bestWindow.end)}) 기간에 현재보다 저렴해질 가능성이 있습니다 (시뮬레이션 확률 ${prob(h.bestWindow.prob)}).`);
  }
  if (h.expectedSavings > 0) {
    reasons.push(`향후 ${h.days}일 예상 최저가는 ${krw(h.expectedMin)}(범위 ${krw(h.rangeLow)}~${krw(h.rangeHigh)})로, 기다릴 경우 평균 ${krw(h.expectedSavings)}(약 ${Math.round(savingsPct * 100)}%) 절약이 예상됩니다.`);
  } else {
    reasons.push(`향후 ${h.days}일 안에 현재보다 저렴해질 근거가 거의 없습니다.`);
  }
  if (endDays !== null && endDays >= 0 && endDays <= 3) reasons.push(`현재 할인은 ${formatKDate(saleEndsAt!, { year: false })}에 종료될 예정입니다.`);

  let headline: string;
  if (status === 'buy_now') {
    headline = isAtl
      ? `현재 가격은 역대 최저가와 동일하며 향후 ${h.days}일 내 추가 할인 폭이 크지 않을 것으로 예상됩니다.`
      : nearAtl
        ? `현재 가격이 역대 최저가에 근접했고, 향후 ${h.days}일 내 추가 하락 가능성은 낮은 편으로 예상됩니다.`
        : `향후 ${h.days}일 내 추가 할인 가능성이 낮아 기다릴 경제적 이점이 적을 것으로 예상됩니다.`;
  } else if (status === 'wait') {
    headline = h.bestWindow
      ? `과거 할인 패턴을 고려할 때 향후 ${h.days}일 내 추가 할인 가능성이 있습니다. 유력한 시기는 ${h.bestWindow.label}(${formatRange(h.bestWindow.start, h.bestWindow.end)})입니다.`
      : `과거 할인 주기를 고려할 때 향후 ${h.days}일 내 현재보다 낮은 가격이 나올 가능성이 있습니다.`;
  } else {
    headline = `지금 구매해도 무리 없는 가격이지만, 기다리면 소폭의 추가 할인 가능성(${prob(h.probCheaper)})이 있습니다.`;
  }
  return { status, label: REC_LABEL[status], headline, reasons, horizon: h.days };
}

export function horizonFor<T extends { days: number }>(list: T[], days: number): T {
  return list.find((h) => h.days === days) ?? list.reduce((a, b) => (Math.abs(b.days - days) < Math.abs(a.days - days) ? b : a));
}
