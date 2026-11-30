import type { Recommendation } from './types';
import { krw } from './format';
import { diffDays } from './date';

export interface AlertSource {
  id: string;
  title: string;
  currentPrice: number;
  basePrice: number;
  atlPrice: number;
  isAtl: boolean;
  currentDiscount: number;
  saleEndsAt?: string;
  price7dAgo: number;
  prob30: number;
  savings30: number;
  min30: number;
  rec: Recommendation;
}

export interface WishLike {
  id: string;
  addedPrice: number;
  targetPrice?: number;
  alerts: { priceDrop: boolean; targetReached: boolean; newAtl: boolean; saleEnding: boolean; morePredicted: boolean; predictionChanged: boolean };
}

export type AlertType = 'priceDrop' | 'targetReached' | 'newAtl' | 'saleEnding' | 'morePredicted' | 'predictionChanged';

export const ALERT_LABEL: Record<AlertType, string> = {
  priceDrop: '현재 가격 하락',
  targetReached: '희망 가격 도달',
  newAtl: '역대 최저가 기록',
  saleEnding: '할인 종료 임박',
  morePredicted: '추가 할인 예측',
  predictionChanged: '가격 예측 결과 변경',
};

export interface Notification {
  key: string;
  type: AlertType;
  gameId: string;
  title: string;
  message: string;
  isPrediction: boolean;
}

/** 위시리스트 + 현재 데이터로 알림 목록 생성 (데모: 웹 알림만, 이메일·푸시는 준비 중) */
export function buildNotifications(
  wishlist: WishLike[],
  sources: AlertSource[],
  snapshots: Record<string, { rec: Recommendation; min30: number }>,
  today: string,
): Notification[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const out: Notification[] = [];
  for (const w of wishlist) {
    const s = byId.get(w.id);
    if (!s) continue;
    const a = w.alerts;
    const ref = Math.min(w.addedPrice || s.price7dAgo, s.price7dAgo);
    if (a.priceDrop && s.currentPrice < ref) {
      out.push({ key: `${today}:drop:${s.id}:${s.currentPrice}`, type: 'priceDrop', gameId: s.id, title: s.title, isPrediction: false, message: `가격이 ${krw(ref)} → ${krw(s.currentPrice)}로 내려갔습니다.` });
    }
    if (a.targetReached && w.targetPrice && s.currentPrice <= w.targetPrice) {
      out.push({ key: `target:${s.id}:${w.targetPrice}:${s.currentPrice}`, type: 'targetReached', gameId: s.id, title: s.title, isPrediction: false, message: `희망 가격 ${krw(w.targetPrice)} 이하(${krw(s.currentPrice)})에 도달했습니다.` });
    }
    if (a.newAtl && s.isAtl && s.currentDiscount > 0) {
      out.push({ key: `atl:${s.id}:${s.currentPrice}`, type: 'newAtl', gameId: s.id, title: s.title, isPrediction: false, message: `추적 기간 역대 최저가(${krw(s.currentPrice)})로 판매 중입니다.` });
    }
    if (a.saleEnding && s.saleEndsAt) {
      const d = diffDays(s.saleEndsAt, today);
      if (d >= 0 && d <= 2) out.push({ key: `ending:${s.id}:${s.saleEndsAt}`, type: 'saleEnding', gameId: s.id, title: s.title, isPrediction: false, message: `현재 할인(${s.currentDiscount}%)이 ${d === 0 ? '오늘' : `${d}일 후`} 종료됩니다.` });
    }
    if (a.morePredicted && s.prob30 >= 0.5 && s.savings30 >= s.currentPrice * 0.1) {
      out.push({ key: `more:${today}:${s.id}`, type: 'morePredicted', gameId: s.id, title: s.title, isPrediction: true, message: `30일 내 추가 할인 가능성 ${Math.round(s.prob30 * 100)}% · 평균 ${krw(s.savings30)} 절약 예상 (시뮬레이션)` });
    }
    const snap = snapshots[s.id];
    if (a.predictionChanged && snap && (snap.rec !== s.rec || Math.abs(snap.min30 - s.min30) >= s.basePrice * 0.05)) {
      out.push({ key: `chg:${s.id}:${s.rec}:${s.min30}`, type: 'predictionChanged', gameId: s.id, title: s.title, isPrediction: true, message: `예측이 변경되었습니다: 30일 예상 최저가 ${krw(snap.min30)} → ${krw(s.min30)}` });
    }
  }
  return out;
}
