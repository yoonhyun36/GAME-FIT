import type postgres from 'postgres';
import { fromDay, toDay, type DayNum } from '@/lib/date';
import { roundPrice } from '@/lib/format';
import type { StoreId } from '@/lib/types';
import { SEQUELS, type CatalogGame } from '../data/catalog';
import type { GameSeries } from '../data/generator';
import type { EventOccurrence } from '../data/events';
import type { LiveGameExtra, LiveStoreRow, World } from './types';

/** 한국 시간 기준 날짜 */
export function kstDay(ts: Date | string): DayNum {
  const t = typeof ts === 'string' ? new Date(ts) : ts;
  return toDay(new Date(t.getTime() + 9 * 3600000).toISOString().slice(0, 10));
}

const TAG_CATEGORIES = ['싱글 플레이어', '멀티플레이어', '협동', '온라인 협동', 'PvP', '온라인 PvP', '크로스 플랫폼 멀티플레이어', 'MMO', '화면 분할/공유 협동'];

interface HistPoint {
  day: DayNum;
  base: number | null;
  final: number | null;
  available: boolean;
}

/** 변경 시점 이력 → 일별 가격 (마지막 관측값이 다음 변경 전까지 유지된다고 본다) */
function dailyFromPoints(points: HistPoint[], from: DayNum, to: DayNum) {
  const len = to - from + 1;
  const price = new Float64Array(len).fill(Number.POSITIVE_INFINITY);
  const base = new Float64Array(len).fill(0);
  let i = 0;
  let cur: HistPoint | null = null;
  for (let d = from; d <= to; d++) {
    let dayMin = Number.POSITIVE_INFINITY;
    while (i < points.length && points[i].day <= d) {
      cur = points[i];
      if (points[i].day === d && cur.available && cur.final !== null) dayMin = Math.min(dayMin, cur.final);
      i++;
    }
    if (cur && cur.available && cur.final !== null && cur.base) {
      price[d - from] = Math.min(dayMin, cur.final);
      base[d - from] = cur.base;
    }
  }
  return { price, base };
}

/** 쿼리가 응답 없이 멈추면 무한 로딩 대신 어느 단계인지 알려주는 오류로 바꾼다 */
async function step<T>(label: string, q: Promise<T>, ms = Number(process.env.DB_QUERY_TIMEOUT_MS ?? 15000)): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      q,
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error(`DB 쿼리 시간 초과 (${label}, ${ms / 1000}초)`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function loadLiveWorld(sql: postgres.Sql, now = new Date()): Promise<World> {
  const today = kstDay(now);
  const settingsRows = await step('app_settings', sql`select key, value from app_settings`);
  const setting = (k: string, d: number) => Number(settingsRows.find((r) => r.key === k)?.value ?? d);
  const intervalHours = setting('collection_interval_hours', 3);
  const minHistoryDays = Number(process.env.PREDICTION_MIN_HISTORY_DAYS ?? setting('min_history_days_for_prediction', 90));

  // 서버리스 + 트랜잭션 풀러 환경에서 연결을 하나만 쓰도록 순차 실행
  const gamesRows = await step('games', sql`select * from games where active order by title_ko`);
  const mapRows = await step('game_store_mapping', sql`select m.id, m.game_id, m.store_id, m.external_id, m.product_type, m.product_name, m.url, m.contents,
          cp.price_type, cp.currency, cp.base_price, cp.final_price, cp.discount_pct, cp.is_available, cp.discount_started_at,
          cp.discount_ends_at, cp.fetched_at, cp.source_id, cp.original_currency, cp.fx_rate
        from game_store_mapping m left join current_prices cp on cp.mapping_id = m.id where m.active`);
  const eventRows = await step('discount_events', sql`select * from discount_events where kind in ('official_sale','publisher_sale') or (kind = 'detected_discount' and starts_at > now() - interval '800 days')`);
  const sourceRows = await step('data_sources', sql`select id, name, permission_status, enabled, conditions, allow_republish from data_sources order by id`);
  const storeRows = await step('stores', sql`select id, name, data_source_id, is_kr_storefront from stores where enabled order by sort_order`);
  const baseMaps = mapRows.filter((m) => m.product_type === 'base' && (m.price_type ?? 'local') === 'local');
  // 매개변수 목록(IN $1..$n) 대신 조인으로 조회 (Supabase 트랜잭션 풀러에서 멈춤 현상 회피)
  const histRows = baseMaps.length
    ? await step(
        'price_history',
        sql`select ph.mapping_id, ph.observed_at, ph.base_price, ph.final_price, ph.is_available
          from price_history ph join game_store_mapping m on m.id = ph.mapping_id
          where ph.price_type = 'local' and m.active and m.product_type = 'base'
          order by ph.mapping_id, ph.observed_at`,
      )
    : [];
  const histByMap = new Map<number, HistPoint[]>();
  for (const h of histRows) {
    const k = Number(h.mapping_id);
    if (!histByMap.has(k)) histByMap.set(k, []);
    histByMap.get(k)!.push({ day: kstDay(h.observed_at), base: h.base_price, final: h.final_price, available: h.is_available });
  }

  const games: CatalogGame[] = [];
  const series = new Map<string, GameSeries>();
  const perGame = new Map<string, LiveGameExtra>();
  let collectedAt: number | null = null;

  for (const g of gamesRows) {
    const maps = mapRows.filter((m) => m.game_id === g.id);
    const stores: LiveStoreRow[] = maps
      .filter((m) => m.fetched_at)
      .map((m) => ({
        mappingId: Number(m.id), store: m.store_id as StoreId, productType: m.product_type, productName: m.product_name ?? g.title_ko,
        priceType: m.price_type, currency: m.currency, base: m.base_price, final: m.final_price, discount: m.discount_pct, available: m.is_available,
        discountStartedAt: m.discount_started_at ? new Date(m.discount_started_at).toISOString() : null,
        discountEndsAt: m.discount_ends_at ? new Date(m.discount_ends_at).toISOString() : null,
        fetchedAt: new Date(m.fetched_at).toISOString(), sourceId: m.source_id, url: m.url, contents: m.contents ?? [],
        originalCurrency: m.original_currency, fxRate: m.fx_rate === null ? null : Number(m.fx_rate),
      }));
    for (const s of stores) collectedAt = Math.max(collectedAt ?? 0, Date.parse(s.fetchedAt));

    // 일별 시리즈 (한국 실제 판매가만)
    const localBase = baseMaps.filter((m) => m.game_id === g.id && histByMap.get(Number(m.id))?.length);
    let s: GameSeries | undefined;
    const baseChanges: LiveGameExtra['baseChanges'] = [];
    if (localBase.length) {
      const trackStart = Math.min(...localBase.map((m) => histByMap.get(Number(m.id))![0].day));
      const len = today - trackStart + 1;
      const storeIds = localBase.map((m) => m.store_id as StoreId);
      const daily = localBase.map((m) => dailyFromPoints(histByMap.get(Number(m.id))!, trackStart, today));
      const primary = localBase.findIndex((m) => m.store_id === 'steam');
      const pi = primary >= 0 ? primary : 0;
      const lastBase = [...daily[pi].base].reverse().find((b) => b > 0) ?? 0;
      const storePct = new Map<StoreId, Uint8Array>();
      const bestPrice = new Int32Array(len);
      const bestStore = new Uint8Array(len);
      const bestPct = new Uint8Array(len);
      daily.forEach((d, si) => {
        const arr = new Uint8Array(len);
        for (let i = 0; i < len; i++) arr[i] = d.base[i] > 0 && Number.isFinite(d.price[i]) ? Math.max(0, Math.round((1 - d.price[i] / d.base[i]) * 100)) : 0;
        storePct.set(storeIds[si], arr);
      });
      for (let i = 0; i < len; i++) {
        let bp = Number.POSITIVE_INFINITY;
        let bs = pi;
        daily.forEach((d, si) => {
          if (d.price[i] < bp) {
            bp = d.price[i];
            bs = si;
          }
        });
        const b = daily[bs].base[i] || lastBase;
        bestPrice[i] = Number.isFinite(bp) ? bp : lastBase;
        bestStore[i] = bs;
        bestPct[i] = Number.isFinite(bp) && b > 0 ? Math.max(0, Math.round((1 - bp / b) * 100)) : 0;
      }
      const pts = histByMap.get(Number(localBase[pi].id))!;
      for (let k = 1; k < pts.length; k++) {
        if (pts[k].base && pts[k - 1].base && pts[k].base !== pts[k - 1].base) baseChanges.push({ date: fromDay(pts[k].day), from: pts[k - 1].base!, to: pts[k].base! });
      }
      const saleEnd = new Map<StoreId, DayNum>();
      for (const r of stores) if (r.productType === 'base' && r.discountEndsAt) saleEnd.set(r.store, kstDay(r.discountEndsAt));
      s = {
        game: undefined as unknown as CatalogGame, // 아래에서 채움
        release: g.release_date ? toDay(new Date(g.release_date).toISOString().slice(0, 10)) : trackStart,
        trackStart, today, base: lastBase || roundPrice(bestPrice[len - 1]), storePct, storeSaleEnd: saleEnd, bestPrice, bestStore, bestPct, windows: [], saleEndKnown: false,
      };
    }

    const baseRow = stores.find((r) => r.productType === 'base' && r.store === 'steam') ?? stores.find((r) => r.productType === 'base');
    const devs: string[] = g.developers ?? [];
    const pubs: string[] = g.publishers ?? [];
    const publisher = pubs.find((p) => !devs.includes(p)) ?? pubs[0] ?? devs[0] ?? '정보 없음';
    const mp = (g.multiplayer ?? {}) as { coop?: boolean; pvp?: boolean; crossplay?: boolean };
    const reviews = g.review_total ?? g.recommendations_total ?? 0;
    const game: CatalogGame = {
      id: g.id,
      title: g.title_ko,
      titleEn: g.title_en ?? baseRow?.productName ?? g.title_ko,
      releaseDate: g.release_date ? new Date(g.release_date).toISOString().slice(0, 10) : s ? fromDay(s.trackStart) : fromDay(today),
      developer: devs[0] ?? '정보 없음',
      publisher,
      genres: g.genres?.length ? g.genres : ['정보 없음'],
      tags: (g.categories ?? []).filter((c: string) => TAG_CATEGORIES.includes(c)),
      series: g.series ?? undefined,
      steamAppId: Number(maps.find((m) => m.store_id === 'steam' && m.product_type === 'base')?.external_id) || undefined,
      basePrice: s?.base ?? baseRow?.base ?? 0,
      stores: s ? [...s.storePct.keys()] : baseRow ? [baseRow.store] : [],
      korean: g.korean_support ?? 'unknown',
      mp: { coop: !!mp.coop, pvp: !!mp.pvp, max: 0, cross: !!mp.crossplay },
      rating: g.review_total ? Math.round((g.review_positive / g.review_total) * 100) : null,
      reviews,
      owners: 0,
      peak: g.current_players ?? 0,
      playtime: [null, null],
      volume: null,
      dlcs: [],
      subs: [],
    };
    games.push(game);
    if (s) {
      s.game = game;
      series.set(g.id, s);
    }
    const firstObs = s ? fromDay(s.trackStart) : null;
    perGame.set(g.id, {
      imageUrl: g.header_image ?? null,
      description: g.description_ko ?? null,
      releaseDateText: g.release_date_text ?? null,
      reviewTotal: g.review_total ?? null,
      reviewPositive: g.review_positive ?? null,
      reviewDesc: g.review_score_desc ?? null,
      recommendations: g.recommendations_total ?? null,
      currentPlayers: g.current_players ?? null,
      metacritic: g.metacritic ?? null,
      categories: g.categories ?? [],
      metadataUpdatedAt: g.metadata_updated_at ? new Date(g.metadata_updated_at).toISOString() : null,
      priceStatus: !baseRow ? 'missing' : baseRow.available && baseRow.final !== null ? 'ok' : 'unavailable',
      priceFetchedAt: baseRow?.fetchedAt ?? null,
      firstObservedAt: firstObs,
      stores,
      baseChanges,
      steamAppId: maps.find((m) => m.store_id === 'steam' && m.product_type === 'base')?.external_id ?? null,
    });
  }

  const occurrences: EventOccurrence[] = eventRows
    .filter((e) => e.kind !== 'detected_discount')
    .map((e) => ({
      id: `evt-${e.id}`,
      seriesId: e.series_id ?? `evt-${e.id}`,
      name: e.name,
      kind: e.kind === 'publisher_sale' ? 'publisher' : 'platform',
      stores: e.store_ids,
      publisher: e.publisher ?? undefined,
      start: kstDay(e.starts_at),
      end: kstDay(e.ends_at ?? e.starts_at),
      announcedAt: kstDay(e.announced_at ?? e.created_at),
    }));
  const byId = new Map(games.map((g) => [g.id, g]));
  const stale = collectedAt === null || now.getTime() - collectedAt > intervalHours * 2 * 3600000;
  return {
    mode: 'live',
    version: `live:${today}:${collectedAt ?? 0}:${histRows.length}:${eventRows.length}:${gamesRows.length}`,
    today,
    games,
    byId,
    series,
    occurrences,
    sequels: SEQUELS.filter((x) => byId.has(x.from) && byId.has(x.to)),
    // 실데이터는 리뷰 수의 과거 시점 값을 보관하지 않으므로 '현재' 시점에서만 사용 (백테스트 누출 방지)
    statsAt: (g, day) => (day >= today - 1 ? { owners: null, reviews: g.reviews || null } : { owners: null, reviews: null }),
    live: {
      collectedAt: collectedAt ? new Date(collectedAt).toISOString() : null,
      intervalHours,
      stale,
      minHistoryDays,
      perGame,
      detectedDiscounts: eventRows
        .filter((e) => e.kind === 'detected_discount' && e.game_id)
        .map((e) => ({ gameId: e.game_id, name: e.name, start: fromDay(kstDay(e.starts_at)), end: e.ends_at ? fromDay(kstDay(e.ends_at)) : null, discount: e.discount_pct, store: (e.store_ids?.[0] ?? 'steam') as StoreId })),
      sources: sourceRows.map((r) => ({ id: r.id, name: r.name, permission: r.permission_status, enabled: r.enabled, conditions: r.conditions, allowRepublish: r.allow_republish })),
      storesMeta: storeRows.map((r) => ({ id: r.id as StoreId, name: r.name, dataSource: r.data_source_id, isKr: r.is_kr_storefront })),
    },
  };
}
