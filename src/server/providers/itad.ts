import 'server-only';

/**
 * IsThereAnyDeal API 연동 어댑터 (3단계 — 준비 중)
 * ------------------------------------------------------------
 * 실제 연동 시 이 모듈이 판매처별 현재가·가격 이력을 가져와 데모 생성기(GameSeries)와 같은 형태로 변환한다.
 * - API 키: 서버 환경변수 ITAD_API_KEY (클라이언트 노출 금지)
 * - 이용 약관(상업적 이용, 저장·가공·재배포 제한)을 확인한 뒤 활성화할 것
 * - 공식 판매처/공인 키 판매처만 허용 목록(ALLOWED_SHOPS)으로 필터링하여 비공식 판매처가 섞이지 않게 한다.
 */
export const ALLOWED_SHOPS = ['Steam', 'Epic Game Store', 'GOG', 'Fanatical', 'Humble Store', 'GreenManGaming', 'Ubisoft Store', 'EA Store'];

export interface ItadPriceHistoryPoint {
  timestamp: string;
  shop: string;
  price: number;
  regular: number;
  cut: number;
}

export async function fetchPriceHistory(_gameId: string): Promise<ItadPriceHistoryPoint[]> {
  const key = process.env.ITAD_API_KEY;
  if (!key) throw new Error('ITAD_API_KEY 가 설정되지 않았습니다 (데모 모드로 동작).');
  // 예시: GET https://api.isthereanydeal.com/games/history/v2?key=...&id=...&country=KR
  // 실제 구현은 약관 검토 후 활성화한다.
  throw new Error('실시간 가격 연동은 준비 중입니다.');
}
