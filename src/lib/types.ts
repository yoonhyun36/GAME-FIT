/**
 * GAME FIT 공용 타입 정의 (서버/클라이언트 공용)
 * 날짜는 직렬화 편의를 위해 'YYYY-MM-DD' 문자열로 주고받는다.
 */

export type StoreId =
  | 'steam'
  | 'epic'
  | 'stove'
  | 'gog'
  | 'fanatical'
  | 'humble'
  | 'gmg'
  | 'ubisoft'
  | 'ea';

export type StoreType = 'platform' | 'publisher' | 'authorized_reseller';

export interface StoreInfo {
  id: StoreId;
  name: string;
  type: StoreType;
  /** 판매처 유형 설명 */
  typeLabel: string;
  color: string;
  /** 결제 통화 안내 */
  currencyNote?: string;
  refundPolicy: string;
  trustNote: string;
  searchUrl: (title: string) => string;
}

export type KoreanSupport = 'full' | 'subtitles' | 'none' | 'unknown';
export type Recommendation = 'buy_now' | 'either' | 'wait' | 'insufficient';
export type DataMode = 'demo' | 'live';
export type ModelId = 'A' | 'B' | 'C' | 'D';
export type Horizon = 7 | 30 | 60 | 90;
export const HORIZONS: Horizon[] = [7, 30, 60, 90];

export interface GameMetaPublic {
  id: string;
  title: string; // 한국어 표기
  titleEn: string;
  releaseDate: string;
  developer: string;
  publisher: string;
  genres: string[];
  tags: string[];
  series?: string;
  steamAppId?: number;
  earlyAccess?: boolean;
  koreanSupport: KoreanSupport; // 데모 데이터
  multiplayer: { coop: boolean; pvp: boolean; maxPlayers: number; crossplay: boolean; friendPass?: boolean };
  coverHue: number;
  imageUrl?: string;
}

export interface StorePrice {
  store: StoreId;
  edition: string; // 'standard' 등
  editionLabel: string;
  basePrice: number;
  price: number;
  discount: number; // 0~100
  saleEndsAt?: string;
  storeAtl: number;
  drm: string; // 실행 플랫폼(런처)
  regionLock: string;
  isKeyReseller: boolean;
  priceType?: 'local' | 'converted';
  fetchedAt?: string;
  saleEndUnknown?: boolean;
  saleEndsAtIso?: string;
  url?: string;
  contents?: string[];
}

export interface HorizonPrediction {
  days: number;
  expectedMin: number;
  rangeLow: number; // 10백분위
  rangeHigh: number; // 90백분위
  median: number;
  expectedDiscount: number; // 정상가 대비 %
  probCheaper: number; // 현재가보다 저렴해질 확률 (0~1)
  probNewAtl: number; // 역대 최저가 갱신 확률
  probDeep: number; // 현재가 대비 15% 이상 하락 확률
  expectedSavings: number;
  confidence: number; // 0~100 (데이터 충분도 기반, 정확도 아님)
  bestWindow?: { start: string; end: string; label: string; prob: number };
}

export interface OpportunityView {
  label: string;
  kind: 'platform_event' | 'publisher_sale' | 'regular' | 'anniversary' | 'dlc' | 'sequel';
  start: string;
  end: string;
  status: 'confirmed' | 'predicted';
  prob: number; // 해당 기회에 할인할 확률
  expectedDiscount: number; // 할인 시 예상 할인율
}

export type FactorStatus = 'used' | 'no_data' | 'not_used_by_model';
export interface FactorView {
  key: string;
  name: string;
  status: FactorStatus;
  value: string;
  effect: 'down' | 'up' | 'neutral';
  importance: number; // 0~1
  detail: string;
}

export interface SourceWeights {
  own: number;
  publisher: number;
  developer: number;
  series: number;
  similar: number;
  market: number;
}

export interface SimilarGameView {
  id: string;
  title: string;
  similarity: number; // 0~1
  reasons: string[];
  components: { label: string; score: number; weight: number }[];
  avgDiscount: number; // 평균 할인율
  maxDiscount: number;
  discountFrequency: number; // 연간 할인 횟수
  coverHue: number;
}

export interface LifecyclePoint {
  month: number;
  /** 누적 최저가 (출시 정상가 대비 %) */
  target?: number;
  similarAvg?: number;
  similarLow?: number;
  similarHigh?: number;
  [gameId: string]: number | undefined;
}

export interface LifecycleStat {
  month: number;
  avgDiscount: number | null; // 해당 구간 할인 중 평균 할인율
  saleDayRatio: number | null; // 해당 구간 할인 일수 비율
  cumulativeMinPct: number | null; // 누적 최저가 (정상가 대비 %)
  observed: boolean;
}

export interface SimilarAnalysis {
  games: SimilarGameView[];
  lifecycle: LifecyclePoint[];
  targetStats: LifecycleStat[];
  similarStats: LifecycleStat[];
  similarAvgDiscount: number | null;
  targetAvgDiscount: number | null;
  differences: string[];
  influence: {
    weightSimilar: number;
    finalMin30: number;
    withoutSimilarMin30: number;
    ownOnlyMin30: number;
    summary: string;
  };
}

export interface ConfidenceView {
  score: number;
  level: '높음' | '보통' | '낮음';
  reasons: string[];
}

export interface DataSufficiency {
  trackingDays: number;
  windowCount: number;
  status: 'sufficient' | 'limited' | 'insufficient';
  message: string;
}

export interface PredictionCurvePoint {
  day: number;
  date: string;
  mean: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface PredictionResult {
  gameId: string;
  cutoff: string;
  modelId: ModelId;
  isSimulation: true;
  basePrice: number;
  currentPrice: number;
  currentDiscount: number;
  atlPrice: number;
  grid: number[];
  /** day 1..N 의 누적 최저가 분포 요약 */
  curve: PredictionCurvePoint[];
  /** survival[dayIndex][gridIndex] = P(해당 일까지의 최대 할인율 >= grid) */
  survival: number[][];
  horizons: HorizonPrediction[];
  opportunities: OpportunityView[];
  factors: FactorView[];
  weights: SourceWeights;
  confidence: ConfidenceView;
  dataSufficiency: DataSufficiency;
}

export interface RecommendationView {
  status: Recommendation;
  label: string;
  headline: string;
  reasons: string[];
  horizon: number;
}

export interface GameSummary extends GameMetaPublic {
  basePrice: number;
  currentPrice: number;
  currentDiscount: number;
  currentStore: StoreId;
  saleEndsAt?: string;
  /** 할인 종료 시각 (판매처가 알려준 정확한 시각, ISO) */
  saleEndsAtIso?: string;
  atlPrice: number;
  atlDate: string;
  isAtl: boolean;
  min30: number;
  min90: number;
  price7dAgo: number;
  stores: StoreId[];
  storePrices: { store: StoreId; price: number; discount: number }[];
  rating: number | null; // 긍정 평가 % (확보하지 못하면 null)
  reviewCount: number | null;
  popularity: number; // 0~100
  playtimeMain: number | null;
  playtimeComplete: number | null;
  trackingSince: string;
  dataMode: DataMode;
  /** ok: 가격 확보, unavailable: 한국 스토어 판매 중 아님, missing: 아직 수집되지 않음 */
  priceStatus: 'ok' | 'unavailable' | 'missing';
  priceSource: string;
  priceUpdatedAt?: string;
  priceStale?: boolean;
  historyDays: number;
  predictionAvailable: boolean;
  description?: string;
  currentPlayers?: number | null;
  recommendationsTotal?: number | null;
  horizons: HorizonPrediction[];
  recommendation: RecommendationView; // 30일 기준
  confidence: ConfidenceView;
  dataStatus: DataSufficiency['status'];
}

export interface PricePoint {
  date: string;
  price: number;
  discount: number;
  store: StoreId;
}

export interface SaleEventView {
  id: string;
  seriesId: string;
  name: string;
  kind: 'platform' | 'publisher' | 'reseller' | 'detected';
  stores: StoreId[];
  publisher?: string;
  start: string;
  end: string;
  status: 'confirmed' | 'predicted' | 'ended' | 'ongoing';
  uncertaintyDays?: number;
}

export interface EditionProduct {
  id: string;
  name: string;
  type: 'base' | 'deluxe' | 'ultimate' | 'complete' | 'dlc' | 'bundle';
  contents: string[]; // 콘텐츠 ID 목록
  basePrice: number;
  price: number;
  discount: number;
}

export interface ContentItem {
  id: string;
  name: string;
}

export interface SubscriptionInfo {
  id: string;
  name: string;
  monthlyPrice: number | null;
  includes: boolean | null;
  note: string;
}

export interface GameDetail {
  summary: GameSummary;
  storePrices: StorePrice[];
  otherEditions: StorePrice[];
  history: PricePoint[]; // 일별 최저가 (전체 추적 기간)
  saleWindows: { start: string; end: string; discount: number; label?: string }[];
  prediction: PredictionResult | null;
  similar: SimilarAnalysis | null;
  editions: { contents: ContentItem[]; products: EditionProduct[]; note?: string };
  subscriptions: SubscriptionInfo[];
  dlcs: { name: string; releaseDate: string }[];
  stats: { estimatedOwners: number | null; peakPlayers: number | null; contentVolume: string | null };
  /** 데이터를 확보하지 못한 판매처와 사유 */
  unavailableStores: { store: StoreId; reason: string }[];
  live?: {
    reviewDesc: string | null;
    recommendations: number | null;
    metacritic: number | null;
    categories: string[];
    metadataUpdatedAt: string | null;
    priceFetchedAt: string | null;
    baseChanges: { date: string; from: number; to: number }[];
    minHistoryDays: number;
  };
}

export interface BacktestMetrics {
  modelId: ModelId | 'naive' | 'seasonal';
  label: string;
  n: number;
  mae: number;
  maePct: number;
  directionAccuracy: number;
  brier: number;
  timingErrorDays: number | null;
  timingN: number;
  calibration: { bin: string; predicted: number; observed: number; count: number }[];
  shortHistoryMae: number | null;
  longHistoryMae: number | null;
  /** 추천을 따랐을 때 지금 구매 대비 평균 절약액·비율 (음수 = 손해) */
  strategySavings: number | null;
  strategySavingsPct: number | null;
  waitShare: number | null;
  waitSuccessRate: number | null;
}

export interface BacktestReport {
  status: 'ok' | 'insufficient';
  dataMode: DataMode;
  rowsAvailable: number;
  minRowsRequired: number;
  generatedFor: string;
  horizon: number;
  selectionPeriod: { from: string; to: string; cutoffs: number };
  testPeriod: { from: string; to: string; cutoffs: number };
  selection: BacktestMetrics[];
  test: BacktestMetrics[];
  selectedModel: ModelId;
  selectionReason: string;
  isSyntheticData: boolean;
  leakageChecks: string[];
}
