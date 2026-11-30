import type { DayNum } from '@/lib/date';
import type { DataMode, StoreId } from '@/lib/types';
import type { CatalogGame } from '../data/catalog';
import type { GameSeries } from '../data/generator';
import type { EventOccurrence } from '../data/events';

/**
 * World: 예측·화면 계산이 사용하는 데이터 묶음.
 * 데모 모드는 생성기로, 실데이터 모드는 DB(수집 결과)로 만든다. 두 데이터는 절대 섞지 않는다.
 */
export interface World {
  mode: DataMode;
  version: string;
  today: DayNum;
  games: CatalogGame[];
  byId: Map<string, CatalogGame>;
  /** 가격 데이터가 있는 게임만 포함 */
  series: Map<string, GameSeries>;
  /** 할인 행사 (데모: 규칙 기반 가상 일정 / 실데이터: 운영자가 공식 공지를 근거로 등록한 일정) */
  occurrences: EventOccurrence[];
  sequels: { from: string; to: string }[];
  /** 시점별 이용자 통계 — 해당 시점 값을 모르면 null (백테스트 누출 방지) */
  statsAt: (g: CatalogGame, day: DayNum) => { owners: number | null; reviews: number | null };
  live?: LiveData;
}

export interface LiveStoreRow {
  mappingId: number;
  store: StoreId;
  productType: 'base' | 'edition' | 'dlc' | 'bundle';
  productName: string;
  priceType: 'local' | 'converted';
  currency: string;
  base: number | null;
  final: number | null;
  discount: number | null;
  available: boolean;
  discountStartedAt: string | null;
  discountEndsAt: string | null;
  fetchedAt: string;
  sourceId: string;
  url: string | null;
  contents: { id: string; name: string }[];
  originalCurrency: string | null;
  fxRate: number | null;
}

export interface LiveGameExtra {
  imageUrl: string | null;
  description: string | null;
  releaseDateText: string | null;
  reviewTotal: number | null;
  reviewPositive: number | null;
  reviewDesc: string | null;
  recommendations: number | null;
  currentPlayers: number | null;
  metacritic: number | null;
  categories: string[];
  metadataUpdatedAt: string | null;
  priceStatus: 'ok' | 'unavailable' | 'missing';
  priceFetchedAt: string | null;
  firstObservedAt: string | null;
  stores: LiveStoreRow[];
  baseChanges: { date: string; from: number; to: number }[];
  steamAppId: string | null;
}

export interface LiveData {
  collectedAt: string | null;
  intervalHours: number;
  stale: boolean;
  minHistoryDays: number;
  perGame: Map<string, LiveGameExtra>;
  detectedDiscounts: { gameId: string; name: string; start: string; end: string | null; discount: number | null; store: StoreId }[];
  sources: { id: string; name: string; permission: string; enabled: boolean; conditions: string | null; allowRepublish: boolean }[];
  storesMeta: { id: StoreId; name: string; dataSource: string | null; isKr: boolean }[];
}
