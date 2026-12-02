import 'server-only';
import { unstable_cache } from 'next/cache';
import type {
  BacktestReport,
  ConfidenceView,
  EditionProduct,
  GameDetail,
  GameSummary,
  HorizonPrediction,
  ModelId,
  PricePoint,
  PredictionResult,
  RecommendationView,
  SaleEventView,
  SimilarAnalysis,
  StoreId,
  StorePrice,
} from '@/lib/types';
import { addDays, fromDay, toDay, todayIso, type DayNum } from '@/lib/date';
import { roundPrice } from '@/lib/format';
import { recommend, horizonFor, REC_LABEL } from '@/lib/recommend';
import { STORES } from '@/lib/stores';
import { rngFor } from '@/lib/rng';
import { SUBSCRIPTIONS, getCatalogGame, type CatalogGame } from './data/catalog';
import { knownEvents, SERIES_BY_ID } from './data/events';
import { editionsFor } from './data/editions';
import { buildDataset, lifecycleStats, MILESTONES, type GameView } from './prediction/dataset';
import { MODEL_CONFIGS, dataSufficiency, predictCore, summarizeHorizon, toPredictionResult } from './prediction/model';
import { runBacktest } from './prediction/backtest';
import { getServerConfig } from './config';
import { getWorld, getWorldError, type World } from './world';
import { demoWorld } from './world/demo';
import { getDb, hasDatabase } from './db/client';

/**
 * 데이터 접근 계층
 * 페이지·API 는 이 모듈만 사용한다. 데이터는 World(데모 또는 실데이터 DB)에서 계산되며, 외부 API 를 직접 호출하지 않는다.
 */

const cache = new Map<string, unknown>();
function memo<T>(w: World, key: string, fn: () => T): T {
  const k = `${w.version}:${key}`;
  if (cache.has(k)) return cache.get(k) as T;
  const v = fn();
  cache.set(k, v);
  if (cache.size > 600) cache.delete(cache.keys().next().value!);
  return v;
}

const isoOf = (w: World) => fromDay(w.today);

export async function getToday() {
  const w = await getWorld();
  return { iso: isoOf(w), day: w.today };
}

export async function getMode() {
  return (await getWorld()).mode;
}

export async function getStatus() {
  const cfg = getServerConfig();
  const w = await getWorld();
  const live = w.live;
  return {
    mode: w.mode,
    requestedMode: cfg.requestedMode,
    misconfigured: cfg.misconfigured,
    providers: cfg.providers,
    today: isoOf(w),
    collectedAt: live?.collectedAt ?? null,
    stale: live?.stale ?? false,
    intervalHours: live?.intervalHours ?? null,
    pricedGames: live ? [...live.perGame.values()].filter((g) => g.priceStatus === 'ok').length : null,
    totalGames: w.games.length,
    worldError: getWorldError(),
    message:
      w.mode === 'live'
        ? `실데이터 모드: Steam 한국 스토어 가격·할인 종료 시각·평가를 자동 수집하는 Steam 전용 서비스입니다.`
        : cfg.misconfigured
          ? '실데이터 모드가 요청됐지만 DATABASE_URL 이 없어 데모 데이터로 동작합니다. 모든 가격·이력·예측은 가상 데이터입니다.'
          : '데모 모드: 모든 가격·할인 이력·이용자 통계·예측 결과는 가상 데이터입니다.',
  };
}

function dataset(w: World) {
  return buildDataset(w, w.today);
}

export async function getBacktest(): Promise<BacktestReport> {
  const w = await getWorld();
  return memo(w, 'backtest', () => runBacktest(w));
}

/** 실데이터 모드에서 참고용으로 보여주는 '가상 데이터' 검증 결과 (실성능과 분리 표시) */
// 가상 데이터 백테스트는 계산이 무거워(약 8초) 서버 인스턴스마다 다시 계산하면 페이지가 느려지거나 시간 제한에 걸린다.
// 하루 한 번만 계산해 Vercel 공용 데이터 캐시에 보관한다.
const demoRefCached = unstable_cache(async (iso: string) => runBacktest(demoWorld(toDay(iso))), ['demo-ref-backtest-v1'], { revalidate: 86400 });

export async function getDemoReferenceBacktest(): Promise<BacktestReport> {
  const iso = todayIso();
  try {
    return await demoRefCached(iso);
  } catch {
    // Next.js 요청 밖(테스트·스크립트)에서는 캐시를 쓸 수 없으므로 직접 계산
    const w = demoWorld(toDay(iso));
    return memo(w, 'backtest', () => runBacktest(w));
  }
}

function activeModel(w: World): ModelId {
  return memo(w, 'backtest', () => runBacktest(w)).selectedModel;
}

export async function getActiveModel(): Promise<ModelId> {
  return activeModel(await getWorld());
}

function minHistory(w: World) {
  return w.mode === 'live' ? (w.live?.minHistoryDays ?? 90) : 0;
}

/** 실데이터에서 가격 이력이 충분한 게임만 예측한다 (무리한 예측 금지) */
function canPredict(w: World, v: GameView) {
  return w.mode === 'demo' || v.trackDays >= minHistory(w);
}

function core(w: World, id: string, model?: ModelId) {
  const m = model ?? activeModel(w);
  return memo(w, `core:${id}:${m}`, () => predictCore(dataset(w), id, MODEL_CONFIGS[m], { maxDay: 180 }));
}

function prediction(w: World, id: string, model?: ModelId): PredictionResult | null {
  const v = dataset(w).games.get(id);
  if (!v || !canPredict(w, v)) return null;
  const m = model ?? activeModel(w);
  return memo(w, `pred:${id}:${m}`, () => toPredictionResult(core(w, id, m)));
}

export async function getPrediction(id: string, model?: ModelId): Promise<PredictionResult | null> {
  return prediction(await getWorld(), id, model);
}

function popularityOf(w: World, g: CatalogGame) {
  if (w.mode === 'live') {
    const r = Math.log10(Math.max(1, g.reviews));
    const p = Math.log10(Math.max(1, g.peak));
    return Math.max(1, Math.min(100, Math.round(((r - 3) / 3) * 60 + ((p - 2) / 4) * 40)));
  }
  const o = Math.log10(Math.max(1, g.owners));
  const p = Math.log10(Math.max(1, g.peak));
  const score = 0.5 * ((o - 6) / 1.8) + 0.3 * ((p - 3.8) / 2.6) + 0.2 * ((g.rating ?? 0) / 100);
  return Math.max(1, Math.min(100, Math.round(score * 100)));
}

function minOver(v: GameView, days: number) {
  let mn = Infinity;
  for (let d = Math.max(v.trackStart, v.cutoff - days + 1); d <= v.cutoff; d++) mn = Math.min(mn, v.series.bestPrice[d - v.trackStart]);
  return mn;
}

function neutralHorizons(price: number): HorizonPrediction[] {
  return [7, 30, 60, 90].map((days) => ({
    days, expectedMin: price, rangeLow: price, rangeHigh: price, median: price, expectedDiscount: 0, probCheaper: 0, probNewAtl: 0, probDeep: 0, expectedSavings: 0, confidence: 0,
  }));
}

function insufficientRec(w: World, days: number): RecommendationView {
  const need = minHistory(w);
  return {
    status: 'insufficient',
    label: REC_LABEL.insufficient,
    headline: `가격 이력이 ${days}일로 부족해 예측하지 않습니다. 최소 ${need}일 이상 수집된 뒤 예측과 구매 시점 추천을 제공합니다.`,
    reasons: [`가격 이력 수집 중: ${days}일 / ${need}일`, '그동안은 현재가·수집 기간 최저가 등 관측된 정보만 표시합니다.'],
    horizon: 30,
  };
}

const NO_CONFIDENCE: ConfidenceView = { score: 0, level: '낮음', reasons: ['가격 이력 부족으로 예측하지 않음'] };

function imageFor(w: World, id: string): string | undefined {
  if (w.mode !== 'live') return undefined;
  const allowed = w.live!.sources.find((s) => s.id === 'steam_store')?.allowRepublish;
  return allowed ? (w.live!.perGame.get(id)?.imageUrl ?? undefined) : undefined;
}

function baseFields(w: World, g: CatalogGame) {
  const ex = w.live?.perGame.get(g.id);
  return {
    id: g.id,
    title: g.title,
    titleEn: g.titleEn,
    releaseDate: g.releaseDate,
    developer: g.developer,
    publisher: g.publisher,
    genres: g.genres,
    tags: g.tags,
    series: g.series,
    steamAppId: g.steamAppId,
    earlyAccess: g.earlyAccess,
    koreanSupport: g.korean,
    multiplayer: { coop: g.mp.coop, pvp: g.mp.pvp, maxPlayers: g.mp.max, crossplay: g.mp.cross, friendPass: g.mp.friendPass },
    coverHue: (rngFor('hue', g.id)() * 360) | 0,
    imageUrl: imageFor(w, g.id),
    rating: g.rating,
    reviewCount: w.mode === 'live' ? (ex?.reviewTotal ?? null) : g.reviews,
    recommendationsTotal: ex?.recommendations ?? null,
    currentPlayers: ex?.currentPlayers ?? null,
    description: ex?.description ?? undefined,
    popularity: popularityOf(w, g),
    playtimeMain: g.playtime[0],
    playtimeComplete: g.playtime[1],
    dataMode: w.mode,
    priceSource: w.mode === 'live' ? 'Steam 한국 스토어' : '데모 데이터',
  };
}

function buildSummary(w: World, v: GameView): GameSummary {
  const g = v.game;
  const today = fromDay(v.cutoff);
  const ex = w.live?.perGame.get(g.id);
  const pred = prediction(w, v.id);
  const storePrices = g.stores.map((s) => {
    const p = v.series.storePct.get(s)![v.cutoff - v.trackStart];
    return { store: s, price: roundPrice(v.base * (1 - p / 100)), discount: p };
  });
  if (w.mode === 'live') {
    for (const sp of storePrices) {
      const row = ex?.stores.find((r) => r.store === sp.store && r.productType === 'base');
      if (row?.final !== null && row?.final !== undefined) sp.price = row.final;
    }
  }
  const recInput = {
    currentPrice: v.currentPrice, basePrice: v.base, atlPrice: v.atlPrice, currentDiscount: v.currentPct,
    saleEndsAt: v.currentSaleEnd !== null ? fromDay(v.currentSaleEnd) : undefined, today,
  };
  const horizons = pred ? pred.horizons : neutralHorizons(v.currentPrice);
  const fetchedAt = ex?.priceFetchedAt ?? undefined;
  return {
    ...baseFields(w, g),
    basePrice: v.base,
    currentPrice: v.currentPrice,
    currentDiscount: v.currentPct,
    currentStore: g.stores[v.currentStoreIdx],
    saleEndsAt: recInput.saleEndsAt,
    saleEndsAtIso:
      w.mode === 'live' && v.currentPct > 0
        ? (ex?.stores.find((r) => r.store === g.stores[v.currentStoreIdx] && r.productType === 'base')?.discountEndsAt ?? undefined)
        : undefined,
    atlPrice: v.atlPrice,
    atlDate: fromDay(v.atlDay),
    isAtl: v.currentPrice <= v.atlPrice,
    min30: minOver(v, 30),
    min90: minOver(v, 90),
    price7dAgo: v.series.bestPrice[Math.max(0, v.cutoff - 7 - v.trackStart)],
    stores: g.stores,
    storePrices,
    trackingSince: fromDay(v.trackStart),
    horizons,
    recommendation: pred ? recommend(recInput, horizonFor(pred.horizons, 30)) : insufficientRec(w, v.trackDays),
    confidence: pred ? pred.confidence : NO_CONFIDENCE,
    dataStatus: pred ? pred.dataSufficiency.status : 'insufficient',
    priceStatus: w.mode === 'live' ? (ex?.priceStatus ?? 'missing') : 'ok',
    priceUpdatedAt: fetchedAt,
    priceStale: w.mode === 'live' && fetchedAt ? Date.now() - Date.parse(fetchedAt) > (w.live!.intervalHours * 2 + 1) * 3600000 : false,
    historyDays: v.trackDays,
    predictionAvailable: !!pred,
  };
}

/** 가격이 아직 없는 게임 (실데이터: 미수집 / 한국 스토어 미판매) */
function stubSummary(w: World, g: CatalogGame): GameSummary {
  const ex = w.live?.perGame.get(g.id);
  return {
    ...baseFields(w, g),
    basePrice: 0, currentPrice: 0, currentDiscount: 0, currentStore: 'steam', atlPrice: 0, atlDate: isoOf(w), isAtl: false,
    min30: 0, min90: 0, price7dAgo: 0, stores: [], storePrices: [], trackingSince: isoOf(w),
    horizons: neutralHorizons(0), recommendation: insufficientRec(w, 0), confidence: NO_CONFIDENCE, dataStatus: 'insufficient',
    priceStatus: ex?.priceStatus === 'unavailable' ? 'unavailable' : 'missing', historyDays: 0, predictionAvailable: false,
  };
}

function summaries(w: World): GameSummary[] {
  return memo(w, 'summaries', () => {
    const ds = dataset(w);
    return w.games.map((g) => {
      const v = ds.games.get(g.id);
      const s = v ? buildSummary(w, v) : stubSummary(w, g);
      if (v && w.mode === 'live' && w.live!.perGame.get(g.id)?.priceStatus === 'unavailable') s.priceStatus = 'unavailable';
      return s;
    });
  });
}

export async function getSummaries(): Promise<GameSummary[]> {
  return summaries(await getWorld());
}

/** 가격이 확보된 게임만 (가격 기반 목록·계산용) */
export async function getPricedSummaries(): Promise<GameSummary[]> {
  return (await getSummaries()).filter((s) => s.priceStatus === 'ok');
}

export async function getSummary(id: string): Promise<GameSummary | null> {
  return (await getSummaries()).find((s) => s.id === id) ?? null;
}

export async function getGameIndex() {
  const w = await getWorld();
  return w.games.map((g) => ({ id: g.id, title: g.title, titleEn: g.titleEn }));
}

export async function gameExists(id: string) {
  return (await getWorld()).byId.has(id);
}

const DRM: Record<StoreId, string> = {
  steam: 'Steam', epic: 'Epic Games 런처', stove: 'STOVE 런처', gog: 'GOG Galaxy / DRM-free', fanatical: 'Steam 키', humble: 'Steam 키', gmg: 'Steam 키', ubisoft: 'Ubisoft Connect', ea: 'EA app',
};

function demoStorePrices(v: GameView): StorePrice[] {
  const g = v.game;
  return g.stores.map((s) => {
    const arr = v.series.storePct.get(s)!;
    const p = arr[v.cutoff - v.trackStart];
    let mx = 0;
    for (let i = 0; i <= v.cutoff - v.trackStart; i++) if (arr[i] > mx) mx = arr[i];
    const end = v.series.storeSaleEnd.get(s);
    const ubiOnOther = g.publisher === 'Ubisoft' && s !== 'ubisoft';
    const eaOnOther = g.publisher === 'Electronic Arts' && s !== 'ea';
    return {
      store: s, edition: 'standard', editionLabel: '일반판 (Standard)', basePrice: v.base, price: roundPrice(v.base * (1 - p / 100)), discount: p,
      saleEndsAt: p > 0 && end !== undefined ? fromDay(end) : undefined, storeAtl: roundPrice(v.base * (1 - mx / 100)),
      drm: DRM[s] + (ubiOnOther ? ' + Ubisoft Connect' : eaOnOther ? ' + EA app' : ''),
      regionLock: STORES[s].type === 'authorized_reseller' ? '키 활성화 지역 확인 필요' : '없음 (한국 스토어)',
      isKeyReseller: STORES[s].type === 'authorized_reseller',
    };
  });
}

/** ISO 시각 → 한국 날짜 YYYY-MM-DD */
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 10);

function liveStorePrices(w: World, id: string, v: GameView | undefined): StorePrice[] {
  const ex = w.live!.perGame.get(id);
  if (!ex) return [];
  return ex.stores
    .filter((r) => r.productType === 'base' && r.final !== null && r.available)
    .map((r) => {
      let atl = r.final!;
      const arr = v?.series.storePct.get(r.store);
      if (v && arr) for (let i = 0; i <= v.cutoff - v.trackStart; i++) atl = Math.min(atl, roundPrice((r.base ?? r.final!) * (1 - arr[i] / 100)));
      return {
        store: r.store, edition: 'standard', editionLabel: `일반판 · ${r.productName}`, basePrice: r.base ?? r.final!, price: r.final!, discount: r.discount ?? 0,
        saleEndsAt: r.discountEndsAt ? kstDate(r.discountEndsAt) : undefined, saleEndsAtIso: r.discountEndsAt ?? undefined,
        saleEndUnknown: !r.discountEndsAt && (r.discount ?? 0) > 0,
        storeAtl: atl, drm: DRM[r.store], regionLock: r.priceType === 'local' ? '한국 스토어 실제 판매가' : `해외 가격 ${r.originalCurrency ?? ''} 단순 환산`,
        isKeyReseller: STORES[r.store].type === 'authorized_reseller', priceType: r.priceType, fetchedAt: r.fetchedAt, url: r.url ?? undefined,
      };
    });
}

function historyPoints(v: GameView): PricePoint[] {
  const out: PricePoint[] = [];
  const s = v.series;
  const dailyFrom = v.cutoff - 400;
  let d = v.trackStart;
  while (d <= v.cutoff) {
    if (d >= dailyFrom) {
      const i = d - v.trackStart;
      out.push({ date: fromDay(d), price: s.bestPrice[i], discount: s.bestPct[i], store: v.game.stores[s.bestStore[i]] });
      d++;
    } else {
      let bi = d - v.trackStart;
      const end = Math.min(d + 6, dailyFrom - 1);
      for (let x = d; x <= end; x++) if (s.bestPrice[x - v.trackStart] < s.bestPrice[bi]) bi = x - v.trackStart;
      out.push({ date: fromDay(v.trackStart + bi), price: s.bestPrice[bi], discount: s.bestPct[bi], store: v.game.stores[s.bestStore[bi]] });
      d = end + 1;
    }
  }
  return out;
}

const LINK_LABEL: Record<string, string> = { anniv: '출시 기념일 할인', dlc: 'DLC 출시 연계 할인', sequel: '후속작 출시 연계 할인' };

function similarAnalysis(w: World, id: string): SimilarAnalysis {
  const ds = dataset(w);
  const t = ds.games.get(id)!;
  const active = activeModel(w);
  const simCfg = MODEL_CONFIGS[active].useSimilar ? MODEL_CONFIGS[active] : MODEL_CONFIGS.D;
  const c = core(w, id, simCfg.id);
  const sims = c.sim;
  const tStats = lifecycleStats(t);
  const simViews = sims.map((s) => ({ s, v: ds.games.get(s.id)!, stats: lifecycleStats(ds.games.get(s.id)!) }));
  const wavg = (pick: (st: ReturnType<typeof lifecycleStats>[number]) => number | null, idx: number) => {
    let num = 0, den = 0;
    for (const x of simViews) {
      const val = pick(x.stats[idx]);
      if (val !== null && x.stats[idx].observed) { num += val * x.s.score; den += x.s.score; }
    }
    return den > 0 ? num / den : null;
  };
  const lifecycle = MILESTONES.map((m, i) => {
    const point: SimilarAnalysis['lifecycle'][number] = { month: m };
    point.target = tStats[i].cumulativeMinPct ?? undefined;
    const vals: number[] = [];
    for (const x of simViews) {
      const cm = x.stats[i].cumulativeMinPct;
      if (cm !== null) { point[x.s.id] = Math.round(cm * 10) / 10; vals.push(cm); }
    }
    const avg = wavg((st) => st.cumulativeMinPct, i);
    if (avg !== null) point.similarAvg = Math.round(avg * 10) / 10;
    if (vals.length) { point.similarLow = Math.min(...vals); point.similarHigh = Math.max(...vals); }
    return point;
  });
  const similarStats = MILESTONES.map((m, i) => ({
    month: m, avgDiscount: wavg((st) => st.avgDiscount, i), saleDayRatio: wavg((st) => st.saleDayRatio, i), cumulativeMinPct: wavg((st) => st.cumulativeMinPct, i),
    observed: simViews.some((x) => x.stats[i].observed),
  }));
  const simAvgDisc = sims.length ? sims.reduce((a, s) => a + (ds.games.get(s.id)!.avgDepth ?? 0) * s.score, 0) / sims.reduce((a, s) => a + s.score, 0) : null;
  const differences: string[] = [];
  for (let i = MILESTONES.length - 1; i >= 0; i--) {
    const a = tStats[i];
    const b = similarStats[i];
    if (a.observed && a.cumulativeMinPct !== null && b.cumulativeMinPct !== null) {
      const diff = a.cumulativeMinPct - b.cumulativeMinPct;
      differences.push(
        `출시 후 ${MILESTONES[i]}개월 시점 누적 최저가: 이 게임 정상가의 ${Math.round(a.cumulativeMinPct)}% vs 유사 게임 평균 ${Math.round(b.cumulativeMinPct)}% → ${Math.abs(diff) < 4 ? '비슷한 수준' : diff > 0 ? `유사 게임보다 할인 폭이 ${Math.round(diff)}%p 작음` : `유사 게임보다 할인 폭이 ${Math.round(-diff)}%p 큼`}`,
      );
      if (a.saleDayRatio !== null && b.saleDayRatio !== null) differences.push(`같은 구간 할인 일수 비율: 이 게임 ${Math.round(a.saleDayRatio * 100)}% vs 유사 게임 ${Math.round(b.saleDayRatio * 100)}%`);
      break;
    }
  }
  if (t.avgDepth !== null && simAvgDisc !== null) differences.push(`전체 기간 평균 할인율: 이 게임 ${Math.round(t.avgDepth)}% vs 유사 게임 가중 평균 ${Math.round(simAvgDisc)}%`);
  if (!differences.length) differences.push('이 게임의 관측 기간이 짧아 직접 비교 가능한 구간이 부족합니다. 유사 게임 패턴을 사전 정보로 사용했습니다.');
  const final = summarizeHorizon(core(w, id, active), 30).expectedMin;
  const noSim = summarizeHorizon(predictCore(ds, id, { ...MODEL_CONFIGS[active], useSimilar: false }, { maxDay: 30 }), 30).expectedMin;
  const ownOnly = summarizeHorizon(core(w, id, 'A'), 30).expectedMin;
  const wSim = core(w, id, active).weights.similar;
  const diff = noSim - final;
  return {
    games: sims.map((s) => {
      const v = ds.games.get(s.id)!;
      return { id: s.id, title: v.game.title, similarity: s.score, reasons: s.reasons, components: s.components, avgDiscount: v.avgDepth ?? 0, maxDiscount: v.maxDepth, discountFrequency: v.freqPerYear, coverHue: (rngFor('hue', s.id)() * 360) | 0 };
    }),
    lifecycle, targetStats: tStats, similarStats, similarAvgDiscount: simAvgDisc, targetAvgDiscount: t.avgDepth, differences,
    influence: {
      weightSimilar: wSim, finalMin30: final, withoutSimilarMin30: noSim, ownOnlyMin30: ownOnly,
      summary: !MODEL_CONFIGS[active].useSimilar
        ? '현재 선정된 모델은 유사 게임 데이터를 사용하지 않습니다. 아래 값은 참고용 비교입니다.'
        : Math.abs(diff) < 100
          ? '유사 게임 데이터를 반영해도 30일 예상 최저가 변화가 거의 없습니다 (자체 기록 비중이 높음).'
          : `유사 게임 데이터를 반영하면서 30일 예상 최저가가 ₩${noSim.toLocaleString('ko-KR')} → ₩${final.toLocaleString('ko-KR')}로 ${diff > 0 ? '낮아졌습니다' : '높아졌습니다'}.`,
    },
  };
}

function liveEditions(w: World, id: string, base: number, current: number, disc: number): GameDetail['editions'] {
  const ex = w.live!.perGame.get(id)!;
  const appId = ex.steamAppId ?? 'base';
  const eds = ex.stores.filter((r) => r.productType !== 'base' && r.final !== null && r.available && r.contents.length);
  const contents = new Map<string, string>([[appId, '본편']]);
  for (const e of eds) for (const c of e.contents) if (!contents.has(c.id)) contents.set(c.id, c.name);
  const products: EditionProduct[] = [{ id: 'standard', name: '일반판', type: 'base', contents: [appId], basePrice: base, price: current, discount: disc }];
  for (const e of eds) {
    products.push({ id: `m${e.mappingId}`, name: e.productName, type: e.contents.length > 1 ? 'bundle' : 'deluxe', contents: e.contents.map((c) => c.id), basePrice: e.base ?? e.final!, price: e.final!, discount: e.discount ?? 0 });
  }
  return {
    contents: [...contents.entries()].map(([cid, name]) => ({ id: cid, name })),
    products,
    note: eds.length
      ? 'Steam 한국 스토어의 에디션(패키지) 가격과 구성 앱입니다. 디럭스 특전처럼 앱으로 구분되지 않는 구성품은 표시되지 않을 수 있습니다. DLC 단품 가격은 아직 수집하지 않습니다.'
      : '수집된 에디션·번들 정보가 없습니다 (Steam에 별도 에디션이 없거나 아직 수집 전).',
  };
}

export async function getGameDetail(id: string): Promise<GameDetail | null> {
  const w = await getWorld();
  const summary = summaries(w).find((s) => s.id === id);
  if (!summary) return null;
  return memo(w, `detail:${id}`, () => {
    const v = dataset(w).games.get(id);
    const live = w.mode === 'live';
    const pred = prediction(w, id);
    let storePrices: StorePrice[] = [];
    let otherEditions: StorePrice[] = [];
    let editions: GameDetail['editions'] = { contents: [{ id: 'base', name: '본편' }], products: [] };
    if (live) {
      storePrices = liveStorePrices(w, id, v);
      const ex = w.live!.perGame.get(id);
      otherEditions = (ex?.stores ?? [])
        .filter((r) => r.productType !== 'base' && r.final !== null && r.available)
        .map((r) => ({
          store: r.store, edition: String(r.mappingId), editionLabel: r.productName, basePrice: r.base ?? r.final!, price: r.final!, discount: r.discount ?? 0, storeAtl: r.final!,
          drm: DRM[r.store], regionLock: '한국 스토어 실제 판매가', isKeyReseller: false, priceType: r.priceType, fetchedAt: r.fetchedAt, url: r.url ?? undefined, contents: r.contents.map((c) => c.name),
        }));
      if (v) editions = liveEditions(w, id, v.base, v.currentPrice, v.currentPct);
    } else if (v) {
      storePrices = demoStorePrices(v);
      const g = getCatalogGame(id)!;
      const steamPct = v.series.storePct.get('steam')![v.cutoff - v.trackStart];
      editions = editionsFor(g, steamPct);
      otherEditions = editions.products
        .filter((p) => p.type !== 'base' && p.type !== 'dlc')
        .map((p) => ({ store: 'steam' as StoreId, edition: p.id, editionLabel: p.name, basePrice: p.basePrice, price: p.price, discount: p.discount, storeAtl: p.price, drm: 'Steam', regionLock: '없음 (한국 스토어)', isKeyReseller: false }));
    }
    const g = w.byId.get(id)!;
    const ex = w.live?.perGame.get(id);
    return {
      summary,
      storePrices,
      otherEditions,
      history: v ? historyPoints(v) : [],
      saleWindows: v
        ? v.runs.map((r) => ({
            start: fromDay(r.start), end: fromDay(r.end), discount: r.pct,
            label: r.linked ? SERIES_BY_ID.get(r.linked)?.name ?? LINK_LABEL[r.linked] ?? '할인' : live ? 'Steam 할인 (수집 감지)' : '판매처 할인',
          }))
        : [],
      prediction: pred,
      similar: pred ? similarAnalysis(w, id) : null,
      editions,
      subscriptions: (Object.keys(SUBSCRIPTIONS) as (keyof typeof SUBSCRIPTIONS)[]).map((k) =>
        live
          ? { id: k, name: SUBSCRIPTIONS[k].name, monthlyPrice: null, includes: null, note: '구독 요금·카탈로그 데이터 미확보 (공식 데이터 연동 전)' }
          : { id: k, name: SUBSCRIPTIONS[k].name, monthlyPrice: SUBSCRIPTIONS[k].monthlyPrice, includes: g.subs.includes(k), note: g.subs.includes(k) ? '구독 카탈로그 포함 (데모) — 카탈로그는 수시로 변경됨' : '구독 카탈로그 미포함 (데모)' },
      ),
      dlcs: g.dlcs.map((d) => ({ name: d.name, releaseDate: d.date })),
      stats: live ? { estimatedOwners: null, peakPlayers: ex?.currentPlayers ?? null, contentVolume: null } : { estimatedOwners: v?.owners ?? null, peakPlayers: g.peak, contentVolume: g.volume },
      // Steam 전용 서비스: 데이터가 없는 다른 판매처는 목록에 올리지 않는다
      unavailableStores: [],
      live: live
        ? {
            reviewDesc: ex?.reviewDesc ?? null, recommendations: ex?.recommendations ?? null, metacritic: ex?.metacritic ?? null, categories: ex?.categories ?? [],
            metadataUpdatedAt: ex?.metadataUpdatedAt ?? null, priceFetchedAt: ex?.priceFetchedAt ?? null, baseChanges: ex?.baseChanges ?? [], minHistoryDays: minHistory(w),
          }
        : undefined,
    };
  });
}

export async function getHistory(id: string, from?: string, to?: string): Promise<PricePoint[] | null> {
  const w = await getWorld();
  if (!w.byId.has(id)) return null;
  const v = dataset(w).games.get(id);
  if (!v) return [];
  const a = Math.max(v.trackStart, from ? toDay(from) : v.trackStart);
  const b = Math.min(v.cutoff, to ? toDay(to) : v.cutoff);
  const out: PricePoint[] = [];
  for (let d = a; d <= b; d++) {
    const i = d - v.trackStart;
    out.push({ date: fromDay(d), price: v.series.bestPrice[i], discount: v.series.bestPct[i], store: v.game.stores[v.series.bestStore[i]] });
  }
  return out;
}

export async function getPriceOn(id: string, date: string) {
  const w = await getWorld();
  if (!w.byId.has(id)) return null;
  const v = dataset(w).games.get(id);
  const d = toDay(date);
  const inRange = !!v && d >= v.trackStart && d <= v.cutoff;
  return {
    gameId: id, date, dataMode: w.mode, basePrice: v?.base ?? null, inRange,
    bestPrice: inRange ? v!.series.bestPrice[d - v!.trackStart] : null,
    trackingSince: v ? fromDay(v.trackStart) : null,
  };
}

export async function getEvents(fromIso: string, toIso: string): Promise<SaleEventView[]> {
  const w = await getWorld();
  const today = w.today;
  const a = toDay(fromIso);
  const b = toDay(toIso);
  const out: SaleEventView[] = [];
  for (const o of w.occurrences) {
    if (o.end < a || o.start > b) continue;
    if (o.start > today && o.announcedAt > today) continue; // 미공지 일정은 실제 날짜를 노출하지 않음
    const status = o.end < today ? 'ended' : o.start <= today ? 'ongoing' : 'confirmed';
    out.push({ id: o.id, seriesId: o.seriesId, name: o.name, kind: o.kind, stores: o.stores, publisher: o.publisher, start: fromDay(o.start), end: fromDay(o.end), status });
  }
  if (b > today) {
    for (const e of knownEvents(today, b - today + 5, true, w.occurrences)) {
      if (e.status !== 'predicted' || e.end < a || e.start > b) continue;
      out.push({ id: `${e.seriesId}-p-${e.start}`, seriesId: e.seriesId, name: e.name, kind: e.kind, stores: e.stores, publisher: e.publisher, start: fromDay(e.start), end: fromDay(e.end), status: 'predicted', uncertaintyDays: e.uncertainty });
    }
  }
  if (w.live) {
    for (const d of w.live.detectedDiscounts) {
      const end = d.end ?? fromDay(today);
      if (toDay(end) < a || toDay(d.start) > b) continue;
      out.push({ id: `det-${d.gameId}-${d.start}`, seriesId: `detected-${d.gameId}`, name: d.name, kind: 'detected', stores: [d.store], start: d.start, end, status: d.end ? 'ended' : 'ongoing' });
    }
  }
  return out.sort((x, y) => x.start.localeCompare(y.start));
}

export async function getMarketStats() {
  const s = (await getSummaries()).filter((x) => x.priceStatus === 'ok');
  return {
    tracked: (await getWorld()).games.length,
    priced: s.length,
    onSale: s.filter((x) => x.currentDiscount > 0).length,
    atl: s.filter((x) => x.isAtl && x.currentDiscount > 0).length,
    moreDiscount30: s.filter((x) => x.predictionAvailable && horizonFor(x.horizons, 30).probCheaper >= 0.5).length,
    predictable: s.filter((x) => x.predictionAvailable).length,
  };
}

export interface ResolvedRow {
  id: string;
  title: string;
  cutoff: string;
  until: string;
  priceAtCutoff: number;
  aiPredicted: number;
  aiRange: [number, number];
  userMedian: number | null;
  userCount: number;
  actual: number;
  aiError: number;
  userError: number | null;
}

/** 과거 시점 예측 vs 실제 (데모: 과거 시점 재계산 / 실데이터: 저장된 원본 예측과 결과) */
export async function getResolvedComparisons(ids: string[], lagDays = 45, horizon = 30): Promise<ResolvedRow[]> {
  const w = await getWorld();
  if (w.mode === 'live') {
    if (!hasDatabase()) return [];
    const sql = getDb();
    const rows = await sql`
      select p.game_id, g.title_ko, p.as_of, p.horizon_days, p.current_price, p.expected_min, p.range_low, p.range_high, r.actual_min, r.abs_error
      from prediction_results r join predictions p on p.id = r.prediction_id join games g on g.id = p.game_id
      where p.data_mode = 'live' and p.horizon_days = ${horizon} order by p.as_of desc limit 50`;
    return rows.map((r) => ({
      id: r.game_id, title: r.title_ko, cutoff: new Date(r.as_of).toISOString().slice(0, 10), until: addDays(new Date(r.as_of).toISOString().slice(0, 10), r.horizon_days),
      priceAtCutoff: r.current_price, aiPredicted: r.expected_min, aiRange: [r.range_low, r.range_high], userMedian: null, userCount: 0, actual: r.actual_min, aiError: r.abs_error, userError: null,
    }));
  }
  return memo(w, `resolved:${ids.join(',')}:${lagDays}`, () => {
    const today = w.today;
    const cutoff: DayNum = today - lagDays;
    const ds = buildDataset(w, cutoff);
    const model = activeModel(w);
    return ids
      .map((id) => {
        const v = ds.games.get(id);
        if (!v) return null;
        const hp = summarizeHorizon(predictCore(ds, id, MODEL_CONFIGS[model], { maxDay: horizon }), horizon);
        let actual = v.currentPrice;
        for (let d = 1; d <= horizon; d++) actual = Math.min(actual, v.series.bestPrice[cutoff + d - v.trackStart]);
        const rng = rngFor('community-pred', id, cutoff);
        const n = 4 + Math.floor(rng() * 9);
        const userPreds = Array.from({ length: n }, () => roundPrice(Math.max(actual * 0.6, Math.min(v.currentPrice, actual * (0.85 + rng() * 0.4)))));
        userPreds.sort((x, y) => x - y);
        const median = userPreds[Math.floor(n / 2)];
        return {
          id, title: v.game.title, cutoff: fromDay(cutoff), until: fromDay(cutoff + horizon), priceAtCutoff: v.currentPrice, aiPredicted: hp.expectedMin,
          aiRange: [hp.rangeLow, hp.rangeHigh] as [number, number], userMedian: median, userCount: n, actual, aiError: Math.abs(hp.expectedMin - actual), userError: Math.abs(median - actual),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });
}

/** 커뮤니티 투표 시드 — 데모에서만 가상 수치, 실데이터에서는 0 (서버 저장 투표는 준비 중) */
export async function getSeedVotes(id: string) {
  const w = await getWorld();
  if (w.mode === 'live') return { buyNow: 0, wait: 0 };
  const r = rngFor('votes', id);
  return { buyNow: 5 + Math.floor(r() * 60), wait: 5 + Math.floor(r() * 60) };
}

export async function getAlertSources(): Promise<import('@/lib/alerts').AlertSource[]> {
  return (await getSummaries())
    .filter((s) => s.priceStatus === 'ok')
    .map((s) => {
      const h = horizonFor(s.horizons, 30);
      return {
        id: s.id, title: s.title, currentPrice: s.currentPrice, basePrice: s.basePrice, atlPrice: s.atlPrice, isAtl: s.isAtl, currentDiscount: s.currentDiscount,
        saleEndsAt: s.saleEndsAt, price7dAgo: s.price7dAgo, prob30: s.predictionAvailable ? h.probCheaper : 0, savings30: s.predictionAvailable ? h.expectedSavings : 0,
        min30: h.expectedMin, rec: s.recommendation.status,
      };
    });
}

/** 캘린더용: 출시일·DLC 일정 */
export async function getReleaseSchedule() {
  const w = await getWorld();
  const out: { gameId: string; title: string; date: string; kind: 'release' | 'dlc'; name: string }[] = [];
  for (const g of w.games) {
    if (w.mode === 'live' && !w.live!.perGame.get(g.id)?.metadataUpdatedAt) continue; // 출시일 미확인
    out.push({ gameId: g.id, title: g.title, date: g.releaseDate, kind: 'release', name: g.title });
    for (const d of g.dlcs) out.push({ gameId: g.id, title: g.title, date: d.date, kind: 'dlc', name: d.name });
  }
  return out;
}

export interface FeedPost {
  id: string;
  type: 'deal' | 'opinion' | 'review';
  gameId: string;
  title: string;
  body: string;
  createdAt: string;
  author: string;
  likes: number;
  origin: 'demo' | 'system';
}

/** 커뮤니티 기본 게시물: 데모는 가상 게시글, 실데이터는 수집기가 감지한 실제 할인 정보(자동 생성임을 표시) */
export async function getSeedPosts(): Promise<FeedPost[]> {
  const w = await getWorld();
  const s = summaries(w).filter((x) => x.priceStatus === 'ok');
  const iso = isoOf(w);
  if (w.mode === 'live') {
    return s
      .filter((g) => g.currentDiscount > 0)
      .sort((a, b) => b.currentDiscount - a.currentDiscount)
      .slice(0, 12)
      .map((g) => ({
        id: `sys-deal-${g.id}`, type: 'deal' as const, gameId: g.id, author: 'GAME FIT 수집기 (자동)', likes: 0, origin: 'system' as const,
        createdAt: (g.priceUpdatedAt ?? iso).slice(0, 10),
        title: `${g.title} ${g.currentDiscount}% 할인 중 (Steam 한국 스토어)`,
        body: `현재 ₩${g.currentPrice.toLocaleString('ko-KR')} (정상가 ₩${g.basePrice.toLocaleString('ko-KR')}). 수집 기간(${g.trackingSince}~) 최저가 ₩${g.atlPrice.toLocaleString('ko-KR')}. 할인 종료일은 Steam이 제공하지 않아 확인할 수 없습니다.`,
      }));
  }
  return memo(w, 'seed-posts', () => {
    const pick = (i: number) => s[(i * 7 + 3) % s.length];
    const posts: FeedPost[] = [];
    s.filter((g) => g.currentDiscount > 0).slice(0, 4).forEach((g, i) =>
      posts.push({
        id: `seed-deal-${g.id}`, type: 'deal', gameId: g.id, author: `데모 사용자 ${i + 1}`, likes: 12 + i * 5, createdAt: iso, origin: 'demo',
        title: `${g.title} ${g.currentDiscount}% 할인 중 (${g.saleEndsAt ? `~${g.saleEndsAt.slice(5).replace('-', '/')}` : '종료일 미정'})`,
        body: `공식 판매처 기준 ${g.currentPrice.toLocaleString('ko-KR')}원입니다. 역대 최저가는 ${g.atlPrice.toLocaleString('ko-KR')}원이었어요.`,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const g = pick(i);
      posts.push({
        id: `seed-op-${g.id}`, type: 'opinion', gameId: g.id, author: `데모 사용자 ${i + 5}`, likes: 4 + i * 3, createdAt: iso, origin: 'demo',
        title: i % 2 ? `${g.title} 지금 사도 될까요?` : `${g.title}은 겨울 할인까지 기다려 보려고요`,
        body: i % 2 ? '플레이 시간 대비 가격은 괜찮은 것 같은데, 다음 행사에서 더 내려갈지 궁금합니다.' : '작년 이맘때 할인 폭을 보면 조금 더 기다릴 만한 것 같아요. (개인 의견)',
      });
    }
    for (let i = 0; i < 3; i++) {
      const g = pick(i + 10);
      posts.push({ id: `seed-rv-${g.id}`, type: 'review', gameId: g.id, author: `데모 사용자 ${i + 9}`, likes: 8 + i, createdAt: iso, origin: 'demo', title: `${g.title} 할인 때 구매 후기`, body: '예상 최저가 근처에서 샀는데 만족합니다. 구매 시점 추천을 참고했지만 최종 판단은 제가 했어요.' });
    }
    return posts;
  });
}

/** 이용자 예상 가격 시드 — 데모 전용 */
export async function getSeedUserPredictions(id: string) {
  const w = await getWorld();
  if (w.mode === 'live') return [];
  const s = summaries(w).find((x) => x.id === id);
  if (!s) return [];
  const r = rngFor('user-pred-now', id);
  const n = 5 + Math.floor(r() * 8);
  return Array.from({ length: n }, () => roundPrice(Math.max(s.atlPrice * 0.85, s.currentPrice * (0.55 + r() * 0.45))));
}

export { dataSufficiency };

/** 실데이터: 저장된 원본 예측과 실제 결과 비교 통계 (모델별·기간별) */
export async function getLivePredictionStats() {
  const w = await getWorld();
  if (w.mode !== 'live' || !hasDatabase()) return null;
  const sql = getDb();
  const [counts] = await sql`select count(*)::int as predictions, count(distinct as_of)::int as days, min(as_of) as first, max(as_of) as last from predictions where data_mode = 'live'`;
  const rows = await sql`
    select p.model_id, p.horizon_days, count(*)::int as n, avg(r.abs_error)::float as mae,
      avg(case when (p.prob_cheaper >= 0.5) = r.actual_drop then 1 else 0 end)::float as direction,
      avg(power(p.prob_cheaper - case when r.actual_drop then 1 else 0 end, 2))::float as brier,
      avg(abs(p.first_drop_day - r.actual_first_drop_day)) filter (where p.first_drop_day is not null and r.actual_first_drop_day is not null)::float as timing,
      avg(r.strategy_savings)::float as savings, avg(r.coverage_ratio)::float as coverage
    from predictions p join prediction_results r on r.prediction_id = p.id
    where p.data_mode = 'live' group by p.model_id, p.horizon_days order by p.horizon_days, p.model_id`;
  return {
    predictions: counts.predictions as number,
    days: counts.days as number,
    first: counts.first ? new Date(counts.first).toISOString().slice(0, 10) : null,
    last: counts.last ? new Date(counts.last).toISOString().slice(0, 10) : null,
    resolved: rows.map((r) => ({
      model: r.model_id as string, horizon: r.horizon_days as number, n: r.n as number, mae: r.mae as number, direction: r.direction as number, brier: r.brier as number,
      timing: r.timing as number | null, savings: r.savings as number, coverage: r.coverage as number,
    })),
  };
}
