import { fetchJson, type CallStats } from './http';

/**
 * 이용 허가가 필요한 데이터 제공처 연결 모듈
 * ------------------------------------------------------------
 * data_sources 의 permission_status·allow_collect·enabled 와 필요한 API 키가 모두 갖춰져야만 호출한다.
 * 허가 전에는 호출 자체를 하지 않으며, 관리자 페이지에 '허가 필요'로 표시된다.
 * (아래 요청 형식은 각 제공처 공개 문서 기준이며, 키가 없어 실호출 검증은 하지 못했다.)
 */
export interface SourceRow {
  id: string;
  permission_status: string;
  allow_collect: boolean;
  allow_store: boolean;
  enabled: boolean;
  key_env: string | null;
  requires_key: boolean;
}

export class NotPermittedError extends Error {}

export function assertPermitted(src: SourceRow) {
  if (!src.enabled) throw new NotPermittedError(`${src.id}: 비활성화됨`);
  if (!['allowed', 'allowed_with_conditions'].includes(src.permission_status)) throw new NotPermittedError(`${src.id}: 이용 허가 미확보 (${src.permission_status})`);
  if (!src.allow_collect || !src.allow_store) throw new NotPermittedError(`${src.id}: 수집·저장 권한 없음`);
  if (src.requires_key && (!src.key_env || !process.env[src.key_env])) throw new NotPermittedError(`${src.id}: API 키(${src.key_env}) 미설정`);
}

export interface ExternalPrice {
  storeId: string; // GAME FIT stores.id
  externalId: string;
  currency: string;
  base: number;
  final: number;
  discount: number;
  url?: string;
}

/** IsThereAnyDeal (허가 시): Steam 앱 ID → ITAD 게임 ID → 한국 지역 판매처별 현재가·역대 이력 */
export const itad = {
  shopMap: { 61: 'steam', 16: 'epic', 35: 'gog', 6: 'fanatical', 37: 'humble', 36: 'gmg', 62: 'ubisoft', 52: 'ea' } as Record<number, string>,
  async lookup(src: SourceRow, steamAppId: string, stats: CallStats): Promise<string | null> {
    assertPermitted(src);
    const key = process.env[src.key_env!]!;
    const j = await fetchJson<{ found: boolean; game?: { id: string } }>(`https://api.isthereanydeal.com/games/lookup/v1?key=${key}&appid=${steamAppId}`, { source: 'itad', minIntervalMs: 1000, stats });
    return j.found ? j.game!.id : null;
  },
  async prices(src: SourceRow, ids: string[], stats: CallStats): Promise<Map<string, ExternalPrice[]>> {
    assertPermitted(src);
    const key = process.env[src.key_env!]!;
    const j = await fetchJson<{ id: string; deals: { shop: { id: number }; price: { amount: number; currency: string }; regular: { amount: number }; cut: number; url: string }[] }[]>(
      `https://api.isthereanydeal.com/games/prices/v3?key=${key}&country=KR&deals=false`,
      { source: 'itad', minIntervalMs: 1000, stats, method: 'POST', body: JSON.stringify(ids), headers: { 'Content-Type': 'application/json' } },
    );
    const out = new Map<string, ExternalPrice[]>();
    for (const g of j) {
      out.set(
        g.id,
        g.deals
          .filter((d) => itad.shopMap[d.shop.id])
          .map((d) => ({ storeId: itad.shopMap[d.shop.id], externalId: g.id, currency: d.price.currency, base: Math.round(d.regular.amount), final: Math.round(d.price.amount), discount: d.cut, url: d.url })),
      );
    }
    return out;
  },
};

/** 허가·계약 전 구조만 마련된 제공처 */
export const pendingConnectors: Record<string, { reason: string; integration: string }> = {
  ggdeals: { reason: '상업적 이용은 별도 계약 필요', integration: 'Prices API (Steam 앱 ID 기준 조회, 지역 지정) — 계약 후 GGDEALS_API_KEY 설정' },
  cheapshark: { reason: '캐시 구축용 자동 대량 수집 금지, CheapShark 링크 사용 의무', integration: '이용자 요청 시점의 브라우저 직접 조회만 가능 — 주기 수집 대상 아님' },
  gog: { reason: '공개 개발자 약관 없음', integration: 'GOG 제휴 또는 이용 조건 확인 후 상품 ID 매핑' },
  epic: { reason: '공개 가격 API 없음', integration: 'Epic 파트너 데이터 제공 협의 필요' },
  stove: { reason: '공개 가격 API 없음', integration: '스마일게이트 제휴 협의 필요' },
  fanatical: { reason: '제휴 프로그램 상품 피드 필요', integration: '제휴 가입 후 FANATICAL_FEED_URL 설정' },
  humble: { reason: '제휴 프로그램 상품 피드 필요', integration: '제휴 가입 후 HUMBLE_FEED_URL 설정' },
  gmg: { reason: '제휴 프로그램 상품 피드 필요', integration: '제휴 가입 후 GMG_FEED_URL 설정' },
  ubisoft: { reason: '공개 가격 API 없음', integration: '퍼블리셔 협의 필요' },
  ea: { reason: '공개 가격 API 없음', integration: '퍼블리셔 협의 필요' },
};
