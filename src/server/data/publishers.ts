/**
 * 퍼블리셔별 할인 성향 (데모 데이터 생성기 파라미터)
 * 실제 퍼블리셔의 정책을 의미하지 않는다. 데모 가격 이력 생성에만 사용된다.
 */
export interface PublisherProfile {
  /** 대형 플랫폼 할인 행사 참여 확률 */
  participation: number;
  /** 수명주기 후반 최대 할인 깊이 (0~1) */
  maxDepth: number;
  /** 할인 깊이가 커지는 속도 (개월) */
  tau: number;
  /** 퍼블리셔 자체 세일 주기 (일), 없으면 0 */
  salePeriod: number;
  /** 출시 기념일 할인 경향 */
  anniversary: boolean;
  /** 행사 외 기간의 일반 할인 빈도 (연간 횟수) */
  regularPerYear: number;
}

export const PUBLISHERS: Record<string, PublisherProfile> = {
  'Bandai Namco Entertainment': { participation: 0.85, maxDepth: 0.55, tau: 16, salePeriod: 150, anniversary: false, regularPerYear: 2 },
  'CD PROJEKT RED': { participation: 0.9, maxDepth: 0.8, tau: 11, salePeriod: 180, anniversary: true, regularPerYear: 2 },
  'Larian Studios': { participation: 0.6, maxDepth: 0.62, tau: 20, salePeriod: 0, anniversary: false, regularPerYear: 1 },
  'Rockstar Games': { participation: 0.92, maxDepth: 0.67, tau: 10, salePeriod: 200, anniversary: false, regularPerYear: 2 },
  Capcom: { participation: 0.95, maxDepth: 0.75, tau: 8, salePeriod: 100, anniversary: false, regularPerYear: 3 },
  'Supergiant Games': { participation: 0.8, maxDepth: 0.6, tau: 12, salePeriod: 0, anniversary: true, regularPerYear: 1 },
  'Team Cherry': { participation: 0.72, maxDepth: 0.5, tau: 12, salePeriod: 0, anniversary: false, regularPerYear: 1 },
  ConcernedApe: { participation: 0.6, maxDepth: 0.4, tau: 18, salePeriod: 0, anniversary: false, regularPerYear: 0.5 },
  'Re-Logic': { participation: 0.85, maxDepth: 0.5, tau: 10, salePeriod: 0, anniversary: true, regularPerYear: 1 },
  Activision: { participation: 0.75, maxDepth: 0.5, tau: 18, salePeriod: 160, anniversary: false, regularPerYear: 1 },
  'PlayStation Publishing': { participation: 0.85, maxDepth: 0.6, tau: 10, salePeriod: 140, anniversary: false, regularPerYear: 2 },
  NEOWIZ: { participation: 0.88, maxDepth: 0.6, tau: 9, salePeriod: 0, anniversary: true, regularPerYear: 2 },
  'Game Science': { participation: 0.55, maxDepth: 0.3, tau: 14, salePeriod: 0, anniversary: false, regularPerYear: 0.5 },
  Ubisoft: { participation: 0.95, maxDepth: 0.8, tau: 10, salePeriod: 90, anniversary: false, regularPerYear: 4 },
  MINTROCKET: { participation: 0.88, maxDepth: 0.5, tau: 9, salePeriod: 0, anniversary: true, regularPerYear: 2 },
  Pocketpair: { participation: 0.6, maxDepth: 0.3, tau: 12, salePeriod: 0, anniversary: false, regularPerYear: 0.5 },
  'Warner Bros. Games': { participation: 0.9, maxDepth: 0.8, tau: 8, salePeriod: 120, anniversary: false, regularPerYear: 3 },
  'Electronic Arts': { participation: 0.9, maxDepth: 0.8, tau: 9, salePeriod: 110, anniversary: false, regularPerYear: 3 },
  'Coffee Stain Publishing': { participation: 0.9, maxDepth: 0.7, tau: 10, salePeriod: 130, anniversary: true, regularPerYear: 2 },
  'Square Enix': { participation: 0.85, maxDepth: 0.6, tau: 9, salePeriod: 120, anniversary: false, regularPerYear: 2 },
  SEGA: { participation: 0.95, maxDepth: 0.75, tau: 9, salePeriod: 100, anniversary: false, regularPerYear: 3 },
  'Maddy Makes Games': { participation: 0.75, maxDepth: 0.75, tau: 12, salePeriod: 0, anniversary: false, regularPerYear: 1 },
  'ZA/UM': { participation: 0.85, maxDepth: 0.75, tau: 10, salePeriod: 0, anniversary: true, regularPerYear: 2 },
  '2K': { participation: 0.95, maxDepth: 0.9, tau: 8, salePeriod: 120, anniversary: false, regularPerYear: 3 },
};

export const DEFAULT_PUBLISHER: PublisherProfile = {
  participation: 0.8,
  maxDepth: 0.6,
  tau: 12,
  salePeriod: 0,
  anniversary: false,
  regularPerYear: 1.5,
};

export function publisherProfile(name: string): PublisherProfile {
  return PUBLISHERS[name] ?? DEFAULT_PUBLISHER;
}
