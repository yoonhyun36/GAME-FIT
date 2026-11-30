import type { StoreId, StoreInfo } from './types';

const enc = encodeURIComponent;

/**
 * 공식 판매처 및 퍼블리셔 인증 키 판매처만 포함한다.
 * 비공식(그레이마켓) 키 판매처는 의도적으로 제외한다.
 * 환불 정책 요약은 데모용 안내이며, 실제 약관은 각 판매처에서 확인해야 한다.
 */
export const STORES: Record<StoreId, StoreInfo> = {
  steam: {
    id: 'steam',
    name: 'Steam',
    type: 'platform',
    typeLabel: '공식 플랫폼',
    color: '#66c0f4',
    refundPolicy: '구매 후 14일 이내·플레이 2시간 미만 환불 요청 가능 (약관 확인 필요)',
    trustNote: '플랫폼 직접 판매',
    searchUrl: (t) => `https://store.steampowered.com/search/?term=${enc(t)}`,
  },
  epic: {
    id: 'epic',
    name: 'Epic Games Store',
    type: 'platform',
    typeLabel: '공식 플랫폼',
    color: '#d4d4d8',
    refundPolicy: '구매 후 14일 이내·플레이 2시간 미만 환불 요청 가능 (약관 확인 필요)',
    trustNote: '플랫폼 직접 판매',
    searchUrl: (t) => `https://store.epicgames.com/ko/browse?q=${enc(t)}`,
  },
  stove: {
    id: 'stove',
    name: 'STOVE',
    type: 'platform',
    typeLabel: '공식 플랫폼',
    color: '#ff6b2c',
    refundPolicy: '구매 후 7일 이내·미실행 시 환불 요청 가능 (약관 확인 필요)',
    trustNote: '국내 플랫폼 직접 판매 · 원화 결제',
    searchUrl: (t) => `https://store.onstove.com/ko/search?searchKeyword=${enc(t)}`,
  },
  gog: {
    id: 'gog',
    name: 'GOG',
    type: 'platform',
    typeLabel: '공식 플랫폼 (DRM-free)',
    color: '#a855f7',
    currencyNote: '일부 상품 USD 결제 — 원화 환산가',
    refundPolicy: '구매 후 30일 이내 환불 요청 가능 (약관 확인 필요)',
    trustNote: '플랫폼 직접 판매 · DRM-free 설치 파일 제공',
    searchUrl: (t) => `https://www.gog.com/en/games?query=${enc(t)}`,
  },
  fanatical: {
    id: 'fanatical',
    name: 'Fanatical',
    type: 'authorized_reseller',
    typeLabel: '공인 키 판매처',
    color: '#f97316',
    currencyNote: 'USD 결제 — 원화 환산가 (환율·해외결제 수수료 별도)',
    refundPolicy: '키 공개 전 환불 가능, 키 확인 후 환불 불가 (약관 확인 필요)',
    trustNote: '퍼블리셔 공인 Steam 키 판매',
    searchUrl: (t) => `https://www.fanatical.com/en/search?search=${enc(t)}`,
  },
  humble: {
    id: 'humble',
    name: 'Humble Store',
    type: 'authorized_reseller',
    typeLabel: '공인 키 판매처',
    color: '#ef4444',
    currencyNote: 'USD 결제 — 원화 환산가 (환율·해외결제 수수료 별도)',
    refundPolicy: '키 공개 전 환불 요청 가능 (약관 확인 필요)',
    trustNote: '퍼블리셔 공인 Steam 키 판매',
    searchUrl: (t) => `https://www.humblebundle.com/store/search?search=${enc(t)}`,
  },
  gmg: {
    id: 'gmg',
    name: 'Green Man Gaming',
    type: 'authorized_reseller',
    typeLabel: '공인 키 판매처',
    color: '#22c55e',
    currencyNote: 'USD 결제 — 원화 환산가 (환율·해외결제 수수료 별도)',
    refundPolicy: '키 공개 전 환불 요청 가능 (약관 확인 필요)',
    trustNote: '퍼블리셔 공인 Steam 키 판매',
    searchUrl: (t) => `https://www.greenmangaming.com/search/?query=${enc(t)}`,
  },
  ubisoft: {
    id: 'ubisoft',
    name: 'Ubisoft Store',
    type: 'publisher',
    typeLabel: '퍼블리셔 공식 스토어',
    color: '#3b82f6',
    refundPolicy: '구매 후 14일 이내·미실행 조건 환불 요청 가능 (약관 확인 필요)',
    trustNote: '퍼블리셔 직접 판매',
    searchUrl: (t) => `https://store.ubisoft.com/search?q=${enc(t)}`,
  },
  ea: {
    id: 'ea',
    name: 'EA app',
    type: 'publisher',
    typeLabel: '퍼블리셔 공식 스토어',
    color: '#f43f5e',
    refundPolicy: '구매 후 24시간 이내 또는 미실행 조건 환불 요청 가능 (약관 확인 필요)',
    trustNote: '퍼블리셔 직접 판매',
    searchUrl: (t) => `https://www.ea.com/search?q=${enc(t)}`,
  },
};

export const STORE_ORDER: StoreId[] = ['steam', 'epic', 'stove', 'gog', 'ubisoft', 'ea', 'fanatical', 'humble', 'gmg'];

export function storeUrl(store: StoreId, title: string, steamAppId?: number): string {
  if (store === 'steam' && steamAppId) return `https://store.steampowered.com/app/${steamAppId}/`;
  return STORES[store].searchUrl(title);
}
