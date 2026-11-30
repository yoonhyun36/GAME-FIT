import 'server-only';
import type {
  BacktestReport,
  GameDetail,
  GameSummary,
  ModelId,
  PricePoint,
  PredictionResult,
  SaleEventView,
  SimilarAnalysis,
  StoreId,
  StorePrice,
} from '@/lib/types';
import { fromDay, toDay, todayIso, type DayNum } from '@/lib/date';
import { roundPrice } from '@/lib/format';
import { recommend, horizonFor } from '@/lib/recommend';
import { STORES } from '@/lib/stores';
import { rngFor } from '@/lib/rng';
import { CATALOG, SUBSCRIPTIONS, getCatalogGame, type CatalogGame } from './data/catalog';
import { allOccurrences, knownEvents, SERIES_BY_ID } from './data/events';
import { editionsFor } from './data/editions';
import { buildDataset, lifecycleStats, MILESTONES, type GameView } from './prediction/dataset';
import { MODEL_CONFIGS, predictCore, summarizeHorizon, toPredictionResult } from './prediction/model';
import { runBacktest } from './prediction/backtest';
import { getServerConfig } from './config';

/**
 * 데이터 접근 계층
 * 페이지·API 라우트는 이 모듈만 사용한다. 실제 API 연동 시 이 계층의 구현만 교체하면 된다.
 * 결과는 '오늘' 날짜 단위로 메모리 캐시한다.
 */

export function getToday() {
  const iso = todayIso();
  return { iso, day: toDay(iso) };
}

export function getStatus() {
  const cfg = getServerConfig();
  const { iso } = getToday();
  return {
    mode: cfg.mode,
    requestedMode: cfg.requestedMode,
    liveReady: cfg.liveReady,
    providers: cfg.providers,
    today: iso,
    message:
      cfg.requestedMode === 'live'
        ? '실시간 데이터 연동은 준비 중입니다. 현재는 데모 데이터로 동작합니다.'
        : '데모 모드: 모든 가격·할인 이력·이용자 통계·예측 결과는 가상 데이터입니다.',
  };
}

const cache = new Map<string, unknown>();
function memo<T>(key: string, fn: () => T): T {
  const k = `${getToday().iso}:${key}`;
  if (cache.has(k)) return cache.get(k) as T;
  const v = fn();
  cache.set(k, v);
  if (cache.size > 400) cache.delete(cache.keys().next().value!);
  return v;
}

export function getDataset() {
  const { day } = getToday();
  return buildDataset(day, day);
}

export function getBacktest(): BacktestReport {
  return memo('backtest', () => runBacktest(getToday().day));
}

export function getActiveModel(): ModelId {
  return getBacktest().selectedModel;
}

function popularityOf(g: CatalogGame) {
  const o = Math.log10(Math.max(1, g.owners));
  const p = Math.log10(Math.max(1, g.peak));
  const score = 0.5 * ((o - 6) / 1.8) + 0.3 * ((p - 3.8) / 2.6) + 0.2 * (g.rating / 100);
  return Math.max(1, Math.min(100, Math.round(score * 100)));
}

function corePrediction(id: string, model?: ModelId) {
  const m = model ?? getActiveModel();
  return memo(`core:${id}:${m}`, () => predictCore(getDataset(), id, MODEL_CONFIGS[m], { maxDay: 180 }));
}

export function getPrediction(id: string, model?: ModelId): PredictionResult | null {
  const v = getDataset().games.get(id);
  if (!v) return null;
  const m = model ?? getActiveModel();
  return memo(`pred:${id}:${m}`, () => toPredictionResult(corePrediction(id, m)));
}

function minOver(v: GameView, days: number) {
  let mn = Infinity;
  for (let d = Math.max(v.trackStart, v.cutoff - days + 1); d <= v.cutoff; d++) mn = Math.min(mn, v.series.bestPrice[d - v.trackStart]);
  return mn;
}

function buildSummary(v: GameView): GameSummary {
  const g = v.game;
  const pred = getPrediction(v.id)!;
  const today = fromDay(v.cutoff);
  const h30 = horizonFor(pred.horizons, 30);
  const storePrices = g.stores.map((s) => {
    const p = v.series.storePct.get(s)![v.cutoff - v.trackStart];
    return { store: s, price: roundPrice(v.base * (1 - p / 100)), discount: p };
  });
  const recInput = {
    currentPrice: v.currentPrice,
    basePrice: v.base,
    atlPrice: v.atlPrice,
    currentDiscount: v.currentPct,
    saleEndsAt: v.currentSaleEnd !== null ? fromDay(v.currentSaleEnd) : undefined,
    today,
  };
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
    basePrice: v.base,
    currentPrice: v.currentPrice,
    currentDiscount: v.currentPct,
    currentStore: g.stores[v.currentStoreIdx],
    saleEndsAt: recInput.saleEndsAt,
    atlPrice: v.atlPrice,
    atlDate: fromDay(v.atlDay),
    isAtl: v.currentPrice <= v.atlPrice,
    min30: minOver(v, 30),
    min90: minOver(v, 90),
    price7dAgo: v.series.bestPrice[Math.max(0, v.cutoff - 7 - v.trackStart)],
    stores: g.stores,
    storePrices,
    rating: g.rating,
    reviewCount: v.reviews,
    popularity: popularityOf(g),
    playtimeMain: g.playtime[0],
    playtimeComplete: g.playtime[1],
    trackingSince: fromDay(v.trackStart),
    horizons: pred.horizons,
    recommendation: recommend(recInput, h30),
    confidence: pred.confidence,
    dataStatus: pred.dataSufficiency.status,
  };
}

export function getSummaries(): GameSummary[] {
  return memo('summaries', () => getDataset().list.map(buildSummary));
}

export function getSummary(id: string): GameSummary | null {
  return getSummaries().find((s) => s.id === id) ?? null;
}

export function getGameIndex() {
  return CATALOG.map((g) => ({ id: g.id, title: g.title, titleEn: g.titleEn }));
}

const DRM: Record<StoreId, string> = {
  steam: 'Steam',
  epic: 'Epic Games 런처',
  stove: 'STOVE 런처',
  gog: 'GOG Galaxy / DRM-free',
  fanatical: 'Steam 키',
  humble: 'Steam 키',
  gmg: 'Steam 키',
  ubisoft: 'Ubisoft Connect',
  ea: 'EA app',
};

function storePrices(v: GameView): StorePrice[] {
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
      store: s,
      edition: 'standard',
      editionLabel: '일반판 (Standard)',
      basePrice: v.base,
      price: roundPrice(v.base * (1 - p / 100)),
      discount: p,
      saleEndsAt: p > 0 && end !== undefined ? fromDay(end) : undefined,
      storeAtl: roundPrice(v.base * (1 - mx / 100)),
      drm: DRM[s] + (ubiOnOther ? ' + Ubisoft Connect' : eaOnOther ? ' + EA app' : ''),
      regionLock: STORES[s].type === 'authorized_reseller' ? '키 활성화 지역 확인 필요' : '없음 (한국 스토어)',
      isKeyReseller: STORES[s].type === 'authorized_reseller',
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
      // 오래된 구간은 주 단위 최저가로 축약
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

function similarAnalysis(id: string): SimilarAnalysis {
  const ds = getDataset();
  const t = ds.games.get(id)!;
  const active = getActiveModel();
  const simCfg = MODEL_CONFIGS[active].useSimilar ? MODEL_CONFIGS[active] : MODEL_CONFIGS.D;
  const core = corePrediction(id, simCfg.id);
  const sims = core.sim;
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
      const c = x.stats[i].cumulativeMinPct;
      if (c !== null) { point[x.s.id] = Math.round(c * 10) / 10; vals.push(c); }
    }
    const avg = wavg((st) => st.cumulativeMinPct, i);
    if (avg !== null) point.similarAvg = Math.round(avg * 10) / 10;
    if (vals.length) { point.similarLow = Math.min(...vals); point.similarHigh = Math.max(...vals); }
    return point;
  });
  const similarStats = MILESTONES.map((m, i) => ({
    month: m,
    avgDiscount: wavg((st) => st.avgDiscount, i),
    saleDayRatio: wavg((st) => st.saleDayRatio, i),
    cumulativeMinPct: wavg((st) => st.cumulativeMinPct, i),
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
      if (a.saleDayRatio !== null && b.saleDayRatio !== null) {
        differences.push(`같은 구간 할인 일수 비율: 이 게임 ${Math.round(a.saleDayRatio * 100)}% vs 유사 게임 ${Math.round(b.saleDayRatio * 100)}%`);
      }
      break;
    }
  }
  if (t.avgDepth !== null && simAvgDisc !== null) {
    differences.push(`전체 기간 평균 할인율: 이 게임 ${Math.round(t.avgDepth)}% vs 유사 게임 가중 평균 ${Math.round(simAvgDisc)}%`);
  }
  if (!differences.length) differences.push('이 게임의 관측 기간이 짧아 직접 비교 가능한 구간이 부족합니다. 유사 게임 패턴을 사전 정보로 사용했습니다.');

  const final = summarizeHorizon(corePrediction(id, active), 30).expectedMin;
  const noSim = summarizeHorizon(predictCore(ds, id, { ...MODEL_CONFIGS[active], useSimilar: false }, { maxDay: 30 }), 30).expectedMin;
  const ownOnly = summarizeHorizon(corePrediction(id, 'A'), 30).expectedMin;
  const wSim = corePrediction(id, active).weights.similar;
  const diff = noSim - final;
  return {
    games: sims.map((s) => {
      const v = ds.games.get(s.id)!;
      return {
        id: s.id, title: v.game.title, similarity: s.score, reasons: s.reasons, components: s.components,
        avgDiscount: v.avgDepth ?? 0, maxDiscount: v.maxDepth, discountFrequency: v.freqPerYear, coverHue: (rngFor('hue', s.id)() * 360) | 0,
      };
    }),
    lifecycle,
    targetStats: tStats,
    similarStats,
    similarAvgDiscount: simAvgDisc,
    targetAvgDiscount: t.avgDepth,
    differences,
    influence: {
      weightSimilar: wSim,
      finalMin30: final,
      withoutSimilarMin30: noSim,
      ownOnlyMin30: ownOnly,
      summary: !MODEL_CONFIGS[active].useSimilar
        ? '현재 선정된 모델은 유사 게임 데이터를 사용하지 않습니다. 아래 값은 참고용 비교입니다.'
        : Math.abs(diff) < 100
          ? `유사 게임 데이터를 반영해도 30일 예상 최저가 변화가 거의 없습니다 (자체 기록 비중이 높음).`
          : `유사 게임 데이터를 반영하면서 30일 예상 최저가가 ₩${noSim.toLocaleString('ko-KR')} → ₩${final.toLocaleString('ko-KR')}로 ${diff > 0 ? '낮아졌습니다' : '높아졌습니다'}.`,
    },
  };
}

export function getGameDetail(id: string): GameDetail | null {
  const summary = getSummary(id);
  if (!summary) return null;
  return memo(`detail:${id}`, () => {
    const v = getDataset().games.get(id)!;
    const g = getCatalogGame(id)!;
    const steamPct = v.series.storePct.get('steam')![v.cutoff - v.trackStart];
    const ed = editionsFor(g, steamPct);
    const otherEditions: StorePrice[] = ed.products
      .filter((p) => p.type !== 'base' && p.type !== 'dlc')
      .map((p) => ({
        store: 'steam' as StoreId, edition: p.id, editionLabel: p.name, basePrice: p.basePrice, price: p.price, discount: p.discount,
        storeAtl: p.price, drm: 'Steam', regionLock: '없음 (한국 스토어)', isKeyReseller: false,
      }));
    return {
      summary,
      storePrices: storePrices(v),
      otherEditions,
      history: historyPoints(v),
      saleWindows: v.runs.map((r) => ({
        start: fromDay(r.start), end: fromDay(r.end), discount: r.pct,
        label: r.linked ? SERIES_BY_ID.get(r.linked)?.name ?? LINK_LABEL[r.linked] ?? '할인' : '판매처 할인',
      })),
      prediction: getPrediction(id)!,
      similar: similarAnalysis(id),
      editions: ed,
      subscriptions: (Object.keys(SUBSCRIPTIONS) as (keyof typeof SUBSCRIPTIONS)[]).map((k) => ({
        id: k, name: SUBSCRIPTIONS[k].name, monthlyPrice: SUBSCRIPTIONS[k].monthlyPrice, includes: g.subs.includes(k),
        note: g.subs.includes(k) ? '구독 카탈로그 포함 (데모) — 카탈로그는 수시로 변경됨' : '구독 카탈로그 미포함 (데모)',
      })),
      dlcs: g.dlcs.map((d) => ({ name: d.name, releaseDate: d.date })),
      stats: { estimatedOwners: v.owners, peakPlayers: g.peak, contentVolume: g.volume },
    };
  });
}

export function getHistory(id: string, from?: string, to?: string): PricePoint[] | null {
  const v = getDataset().games.get(id);
  if (!v) return null;
  const a = Math.max(v.trackStart, from ? toDay(from) : v.trackStart);
  const b = Math.min(v.cutoff, to ? toDay(to) : v.cutoff);
  const out: PricePoint[] = [];
  for (let d = a; d <= b; d++) {
    const i = d - v.trackStart;
    out.push({ date: fromDay(d), price: v.series.bestPrice[i], discount: v.series.bestPct[i], store: v.game.stores[v.series.bestStore[i]] });
  }
  return out;
}

export function getPriceOn(id: string, date: string) {
  const v = getDataset().games.get(id);
  if (!v) return null;
  const d = toDay(date);
  const inRange = d >= v.trackStart && d <= v.cutoff;
  return {
    gameId: id,
    date,
    basePrice: v.base,
    inRange,
    bestPrice: inRange ? v.series.bestPrice[d - v.trackStart] : null,
    trackingSince: fromDay(v.trackStart),
  };
}

export function getEvents(fromIso: string, toIso: string): SaleEventView[] {
  const { day: today } = getToday();
  const a = toDay(fromIso);
  const b = toDay(toIso);
  const out: SaleEventView[] = [];
  for (const o of allOccurrences()) {
    if (o.end < a || o.start > b) continue;
    if (o.start > today && o.announcedAt > today) continue; // 미공지 일정은 실제 날짜를 노출하지 않음
    const status = o.end < today ? 'ended' : o.start <= today ? 'ongoing' : 'confirmed';
    out.push({ id: o.id, seriesId: o.seriesId, name: o.name, kind: o.kind, stores: o.stores, publisher: o.publisher, start: fromDay(o.start), end: fromDay(o.end), status });
  }
  if (b > today) {
    for (const e of knownEvents(today, b - today + 5, true)) {
      if (e.status !== 'predicted' || e.end < a || e.start > b) continue;
      out.push({ id: `${e.seriesId}-p-${e.start}`, seriesId: e.seriesId, name: e.name, kind: e.kind, stores: e.stores, publisher: e.publisher, start: fromDay(e.start), end: fromDay(e.end), status: 'predicted', uncertaintyDays: e.uncertainty });
    }
  }
  return out.sort((x, y) => x.start.localeCompare(y.start));
}

export function getMarketStats() {
  const s = getSummaries();
  return {
    tracked: s.length,
    onSale: s.filter((x) => x.currentDiscount > 0).length,
    atl: s.filter((x) => x.isAtl && x.currentDiscount > 0).length,
    moreDiscount30: s.filter((x) => horizonFor(x.horizons, 30).probCheaper >= 0.5).length,
  };
}

/** 과거 시점 예측 vs 실제 (커뮤니티 비교용) */
export function getResolvedComparisons(ids: string[], lagDays = 45, horizon = 30) {
  return memo(`resolved:${ids.join(',')}:${lagDays}`, () => {
    const { day: today } = getToday();
    const cutoff: DayNum = today - lagDays;
    const ds = buildDataset(cutoff, today);
    const model = getActiveModel();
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
          id, title: v.game.title, cutoff: fromDay(cutoff), until: fromDay(cutoff + horizon), priceAtCutoff: v.currentPrice,
          aiPredicted: hp.expectedMin, aiRange: [hp.rangeLow, hp.rangeHigh] as [number, number], userMedian: median, userCount: n, actual,
          aiError: Math.abs(hp.expectedMin - actual), userError: Math.abs(median - actual),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });
}

/** 커뮤니티 시드 투표 (데모) */
export function getSeedVotes(id: string) {
  const r = rngFor('votes', id);
  return { buyNow: 5 + Math.floor(r() * 60), wait: 5 + Math.floor(r() * 60) };
}

export function getAlertSources(): import('@/lib/alerts').AlertSource[] {
  return getSummaries().map((s) => {
    const h = horizonFor(s.horizons, 30);
    return {
      id: s.id, title: s.title, currentPrice: s.currentPrice, basePrice: s.basePrice, atlPrice: s.atlPrice, isAtl: s.isAtl,
      currentDiscount: s.currentDiscount, saleEndsAt: s.saleEndsAt, price7dAgo: s.price7dAgo, prob30: h.probCheaper,
      savings30: h.expectedSavings, min30: h.expectedMin, rec: s.recommendation.status,
    };
  });
}

/** 캘린더용: 출시일·DLC 일정 (카탈로그 기준, 과거 일정) */
export function getReleaseSchedule() {
  const out: { gameId: string; title: string; date: string; kind: 'release' | 'dlc'; name: string }[] = [];
  for (const g of CATALOG) {
    out.push({ gameId: g.id, title: g.title, date: g.releaseDate, kind: 'release', name: g.title });
    for (const d of g.dlcs) out.push({ gameId: g.id, title: g.title, date: d.date, kind: 'dlc', name: d.name });
  }
  return out;
}

/** 커뮤니티 시드 게시글 (데모 — 실제 이용자 글이 아님) */
export function getSeedPosts() {
  return memo('seed-posts', () => {
    const s = getSummaries();
    const { iso } = getToday();
    const pick = (i: number) => s[(i * 7 + 3) % s.length];
    const posts: { id: string; type: 'deal' | 'opinion' | 'review'; gameId: string; title: string; body: string; createdAt: string; author: string; likes: number }[] = [];
    const deals = s.filter((g) => g.currentDiscount > 0).slice(0, 4);
    deals.forEach((g, i) =>
      posts.push({
        id: `seed-deal-${g.id}`, type: 'deal', gameId: g.id, author: `데모 사용자 ${i + 1}`, likes: 12 + i * 5, createdAt: iso,
        title: `${g.title} ${g.currentDiscount}% 할인 중 (${g.saleEndsAt ? `~${g.saleEndsAt.slice(5).replace('-', '/')}` : '종료일 미정'})`,
        body: `공식 판매처 기준 ${g.currentPrice.toLocaleString('ko-KR')}원입니다. 역대 최저가는 ${g.atlPrice.toLocaleString('ko-KR')}원이었어요.`,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const g = pick(i);
      posts.push({
        id: `seed-op-${g.id}`, type: 'opinion', gameId: g.id, author: `데모 사용자 ${i + 5}`, likes: 4 + i * 3, createdAt: iso,
        title: i % 2 ? `${g.title} 지금 사도 될까요?` : `${g.title}은 겨울 할인까지 기다려 보려고요`,
        body: i % 2 ? '플레이 시간 대비 가격은 괜찮은 것 같은데, 다음 행사에서 더 내려갈지 궁금합니다.' : '작년 이맘때 할인 폭을 보면 조금 더 기다릴 만한 것 같아요. (개인 의견)',
      });
    }
    for (let i = 0; i < 3; i++) {
      const g = pick(i + 10);
      posts.push({
        id: `seed-rv-${g.id}`, type: 'review', gameId: g.id, author: `데모 사용자 ${i + 9}`, likes: 8 + i, createdAt: iso,
        title: `${g.title} 할인 때 구매 후기`,
        body: '예상 최저가 근처에서 샀는데 만족합니다. 구매 시점 추천을 참고했지만 최종 판단은 제가 했어요.',
      });
    }
    return posts;
  });
}

/** 이용자 예상 가격 시드 (데모) */
export function getSeedUserPredictions(id: string) {
  const s = getSummary(id);
  if (!s) return [];
  const r = rngFor('user-pred-now', id);
  const n = 5 + Math.floor(r() * 8);
  return Array.from({ length: n }, () => roundPrice(Math.max(s.atlPrice * 0.85, s.currentPrice * (0.55 + r() * 0.45))));
}
