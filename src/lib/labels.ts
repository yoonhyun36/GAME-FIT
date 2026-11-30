import type { KoreanSupport } from './types';

export const KOREAN_LABEL: Record<KoreanSupport, string> = { full: '음성·자막 지원', subtitles: '자막·인터페이스', none: '미지원', unknown: '정보 없음' };

import type { DataMode } from './types';

/** 실데이터는 수집을 시작한 이후의 최저가만 알 수 있으므로 '역대'라고 부르지 않는다 */
export const atlLabel = (mode: DataMode) => (mode === 'live' ? '수집 기간 최저가' : '역대 최저가');
