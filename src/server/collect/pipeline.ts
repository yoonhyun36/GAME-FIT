import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { getDb } from '../db/client';
import type { CallStats } from '../collectors/http';
import { matchDiscountEnd, multiplayerFrom, steamCurrentPlayers, steamMeta, steamPackage, steamPrices, steamStoreItems } from '../collectors/steam';
import { fetchKrwRates } from '../collectors/fx';

/**
 * 자동 가격 수집 파이프라인
 * ------------------------------------------------------------
 * - 페이지 요청과 분리: 이용자 요청은 DB만 읽고, 외부 API는 이 파이프라인(크론·관리자 실행)만 호출한다.
 * - 동시 실행 방지: app_settings.collection_lock 임대(lease) 방식 (트랜잭션 풀러에서도 안전)
 * - 출처별 권한: data_sources.enabled·allow_collect·allow_store 가 모두 true 일 때만 실행
 * - 가격 이력: 값이 바뀐 시점에만 price_history 에 추가 (중복 방지)
 * - 할인 감지: 할인 시작/종료를 수집 시점 기준으로 discount_events 에 기록 (종료 시각은 '추정')
 * - 평가·할인 종료일: Steam 공식 Web API(IStoreBrowseService/GetItems)로 평가 비율과 할인 종료 시각을 함께 받는다.
 * - 작업량 제한: 한 번 실행에 처리하는 메타데이터·리뷰·에디션 건수를 제한해 함수 시간 제한 안에 끝낸다.
 */

export type Job = 'prices' | 'editions' | 'metadata' | 'reviews' | 'players' | 'fx' | 'predictions' | 'resolve';
export const ALL_JOBS: Job[] = ['prices', 'metadata', 'editions', 'reviews', 'players', 'fx', 'predictions', 'resolve'];
const DUE_HOURS: Record<Job, number> = { prices: 0, metadata: 0, editions: 20, reviews: 0, players: 20, fx: 20, predictions: 20, resolve: 20 };
const JOB_SOURCE: Record<Job, string | null> = {
  prices: 'steam_store', editions: 'steam_store', metadata: 'steam_store', reviews: 'steam_webapi', players: 'steam_webapi', fx: 'frankfurter', predictions: null, resolve: null,
};

export interface JobReport {
  job: Job;
  status: 'success' | 'partial' | 'failed' | 'skipped';
  total: number;
  ok: number;
  failed: number;
  changed: number;
  apiCalls: number;
  message?: string;
}

export interface RunReport {
  runId: string;
  startedAt: string;
  finishedAt: string;
  skipped?: string;
  jobs: JobReport[];
}

type Sql = postgres.Sql;
interface JobCtx {
  sql: Sql;
  runId: string;
  now: Date;
  stats: CallStats;
  gameIds?: string[];
  force: boolean;
  limit: (n: number) => number;
  errors: string[];
  counts: { total: number; ok: number; failed: number; changed: number };
  details: Record<string, unknown>;
}

export interface RunOptions {
  trigger: 'cron' | 'manual' | 'cli';
  jobs?: Job[];
  gameIds?: string[];
  force?: boolean;
  /** 예측 스냅샷·결과 기록 (순환 의존을 피하려고 주입) */
  predictionHooks?: { snapshot: (sql: Sql, now: Date) => Promise<{ total: number; inserted: number }>; resolve: (sql: Sql, now: Date) => Promise<{ total: number; resolved: number }> };
}

async function acquireLock(sql: Sql, runId: string): Promise<boolean> {
  const rows = await sql`
    update app_settings set value = jsonb_build_object('run_id', ${runId}::text, 'until', (now() + interval '15 minutes')::text), updated_at = now()
    where key = 'collection_lock' and ((value->>'until')::timestamptz < now() or value->>'run_id' is null)
    returning key`;
  if (rows.length) return true;
  const exists = await sql`select 1 from app_settings where key = 'collection_lock'`;
  if (!exists.length) {
    await sql`insert into app_settings (key, value) values ('collection_lock', ${sql.json({ run_id: runId, until: new Date(Date.now() + 15 * 60000).toISOString() })}) on conflict do nothing`;
    return true;
  }
  return false;
}

async function releaseLock(sql: Sql, runId: string) {
  await sql`update app_settings set value = jsonb_build_object('run_id', null, 'until', now()::text) where key = 'collection_lock' and value->>'run_id' = ${runId}`;
}

async function sourceAllowed(sql: Sql, id: string | null): Promise<string | null> {
  if (!id) return null;
  const [s] = await sql`select enabled, allow_collect, allow_store, permission_status from data_sources where id = ${id}`;
  if (!s) return `데이터 출처 ${id} 미등록`;
  if (!s.enabled) return `${id} 비활성화`;
  if (!s.allow_collect || !s.allow_store) return `${id} 수집·저장 권한 없음`;
  if (!['allowed', 'allowed_with_conditions'].includes(s.permission_status)) return `${id} 이용 허가 미확보`;
  return null;
}

async function isDue(sql: Sql, job: Job): Promise<boolean> {
  const hours = DUE_HOURS[job];
  if (hours === 0) return true;
  const [r] = await sql`select max(started_at) as last from collection_logs where job = ${job} and status in ('success','partial')`;
  return !r?.last || Date.now() - new Date(r.last).getTime() > hours * 3600000;
}

interface PriceInput {
  currency: string;
  priceType: 'local' | 'converted';
  base: number | null;
  final: number | null;
  discount: number | null;
  available: boolean;
}

/** 현재가 갱신 + 변경 시 이력 저장 + 할인 시작/종료 감지 */
export async function applyPrice(
  sql: Sql,
  m: { id: number; game_id: string; store_id: string; title: string },
  p: PriceInput,
  sourceId: string,
  now: Date,
): Promise<boolean> {
  const [prev] = await sql`select * from current_prices where mapping_id = ${m.id}`;
  const changed =
    !prev || prev.base_price !== p.base || prev.final_price !== p.final || prev.discount_pct !== p.discount || prev.is_available !== p.available;
  const onSale = (p.discount ?? 0) > 0 && p.available;
  const wasOnSale = !!prev && (prev.discount_pct ?? 0) > 0 && prev.is_available;
  const startedAt = onSale ? (wasOnSale && prev.discount_started_at ? prev.discount_started_at : now) : null;
  await sql`
    insert into current_prices (mapping_id, game_id, store_id, region, currency, price_type, base_price, final_price, discount_pct,
      discount_started_at, is_available, source_id, fetched_at, changed_at)
    values (${m.id}, ${m.game_id}, ${m.store_id}, 'KR', ${p.currency}, ${p.priceType}, ${p.base}, ${p.final}, ${p.discount},
      ${startedAt}, ${p.available}, ${sourceId}, ${now}, ${now})
    on conflict (mapping_id) do update set
      currency = excluded.currency, price_type = excluded.price_type, base_price = excluded.base_price, final_price = excluded.final_price,
      discount_pct = excluded.discount_pct, discount_started_at = excluded.discount_started_at, is_available = excluded.is_available,
      discount_ends_at = case when excluded.discount_pct > 0 and excluded.is_available and current_prices.discount_pct = excluded.discount_pct then current_prices.discount_ends_at else null end,
      source_id = excluded.source_id, fetched_at = excluded.fetched_at,
      changed_at = case when ${changed} then excluded.changed_at else current_prices.changed_at end`;
  if (changed) {
    await sql`
      insert into price_history (mapping_id, game_id, store_id, observed_at, currency, price_type, base_price, final_price, discount_pct, is_available, source_id)
      values (${m.id}, ${m.game_id}, ${m.store_id}, ${now}, ${p.currency}, ${p.priceType}, ${p.base}, ${p.final}, ${p.discount}, ${p.available}, ${sourceId})
      on conflict (mapping_id, observed_at) do nothing`;
  }
  if (onSale && !wasOnSale) {
    await sql`
      insert into discount_events (kind, name, store_ids, game_id, mapping_id, starts_at, discount_pct, source_id, created_by)
      values ('detected_discount', ${`${m.title} 할인 감지 (-${p.discount}%)`}, ${[m.store_id]}, ${m.game_id}, ${m.id}, ${now}, ${p.discount}, ${sourceId}, 'collector')
      on conflict do nothing`;
  } else if (onSale && wasOnSale && prev.discount_pct !== p.discount) {
    await sql`update discount_events set discount_pct = greatest(discount_pct, ${p.discount}) where mapping_id = ${m.id} and kind = 'detected_discount' and ends_at is null`;
  } else if (!onSale && wasOnSale) {
    await sql`update discount_events set ends_at = ${now}, ends_at_estimated = true where mapping_id = ${m.id} and kind = 'detected_discount' and ends_at is null`;
  }
  return changed;
}

const JOBS: Record<Job, (c: JobCtx) => Promise<void>> = {
  async prices(c) {
    const rows = await c.sql`
      select m.id, m.game_id, m.store_id, m.external_id, g.title_ko as title, g.is_free from game_store_mapping m join games g on g.id = m.game_id
      where m.store_id = 'steam' and m.product_type = 'base' and m.active and g.active
      ${c.gameIds?.length ? c.sql`and m.game_id in ${c.sql(c.gameIds)}` : c.sql``}`;
    c.counts.total = rows.length;
    if (!rows.length) return;
    const prices = await steamPrices(rows.map((r) => r.external_id as string), c.stats);
    for (const r of rows) {
      const p = prices.get(r.external_id);
      if (!p) {
        c.counts.failed++;
        c.errors.push(`${r.game_id}: 응답 없음`);
        continue;
      }
      if (p.status === 'priced' && p.currency !== 'KRW') c.errors.push(`${r.game_id}: 예상과 다른 통화 ${p.currency}`);
      const input: PriceInput =
        p.status === 'priced'
          ? { currency: p.currency!, priceType: p.currency === 'KRW' ? 'local' : 'converted', base: p.initial!, final: p.final!, discount: p.discount!, available: true }
          : // 가격 정보가 없다고 무료는 아니다: 메타데이터로 무료 게임임이 확인된 경우만 0원
            p.status === 'free' && r.is_free === true
            ? { currency: 'KRW', priceType: 'local', base: 0, final: 0, discount: 0, available: true }
            : { currency: 'KRW', priceType: 'local', base: null, final: null, discount: null, available: false };
      const changed = await applyPrice(c.sql, { id: Number(r.id), game_id: r.game_id, store_id: r.store_id, title: r.title }, input, 'steam_store', c.now);
      if (p.status === 'free' && r.is_free !== true) c.errors.push(`${r.game_id}: Steam 단독 판매가 없음 (번들·다른 상품으로만 판매) — 매핑 확인 필요`);
      c.counts.ok++;
      if (changed) c.counts.changed++;
    }
  },

  async metadata(c) {
    const [setting] = await c.sql`select value from app_settings where key = 'metadata_refresh_days'`;
    const days = Number(setting?.value ?? 7);
    const rows = await c.sql`
      select g.id, m.external_id from games g join game_store_mapping m on m.game_id = g.id and m.store_id = 'steam' and m.product_type = 'base'
      where g.active ${c.gameIds?.length ? c.sql`and g.id in ${c.sql(c.gameIds)}` : c.sql``}
      ${c.force ? c.sql`` : c.sql`and (g.metadata_updated_at is null or g.metadata_updated_at < now() - make_interval(days => ${days}))`}
      order by g.metadata_updated_at nulls first limit ${c.limit(12)}`;
    c.counts.total = rows.length;
    for (const r of rows) {
      try {
        const meta = await steamMeta(r.external_id, c.stats);
        if (!meta) throw new Error('Steam 상세 정보 없음');
        const mp = multiplayerFrom(meta.categoryIds);
        await c.sql`
          update games set description_ko = ${meta.description}, header_image = ${meta.headerImage}, release_date = ${meta.releaseDate},
            release_date_text = ${meta.releaseDateText}, developers = ${meta.developers}, publishers = ${meta.publishers}, genres = ${meta.genres},
            categories = ${meta.categories}, korean_support = ${meta.koreanSupport}, supported_languages_raw = ${meta.languagesRaw},
            is_free = ${meta.isFree}, recommendations_total = ${meta.recommendations}, metacritic = ${meta.metacritic},
            multiplayer = ${c.sql.json(mp)}, metadata_source = 'steam_store', metadata_updated_at = now(), updated_at = now()
          where id = ${r.id}`;
        await c.sql`update game_store_mapping set product_name = ${meta.name}, updated_at = now() where game_id = ${r.id} and store_id = 'steam' and product_type = 'base'`;
        for (const pk of meta.packages.slice(0, 8)) {
          await c.sql`
            insert into game_store_mapping (game_id, store_id, external_id, product_type, edition, product_name, url, region, verified)
            values (${r.id}, 'steam', ${`sub:${pk.packageId}`}, 'edition', ${pk.title}, ${pk.title}, ${`https://store.steampowered.com/sub/${pk.packageId}/`}, 'KR', false)
            on conflict (store_id, external_id, region) do update set product_name = excluded.product_name, updated_at = now()`;
        }
        c.counts.ok++;
      } catch (e) {
        c.counts.failed++;
        c.errors.push(`${r.id}: ${(e as Error).message}`);
      }
    }
  },

  async editions(c) {
    const rows = await c.sql`
      select m.id, m.game_id, m.store_id, m.external_id, m.product_name as title, b.external_id as base_appid,
        b.product_name as base_name, bp.base_price as base_price
      from game_store_mapping m
      join game_store_mapping b on b.game_id = m.game_id and b.store_id = 'steam' and b.product_type = 'base'
      left join current_prices bp on bp.mapping_id = b.id
      left join current_prices cp on cp.mapping_id = m.id
      where m.store_id = 'steam' and m.product_type in ('edition','bundle') and (m.active or ${c.force})
      ${c.gameIds?.length ? c.sql`and m.game_id in ${c.sql(c.gameIds)}` : c.sql``}
      ${c.force ? c.sql`` : c.sql`and (cp.fetched_at is null or cp.fetched_at < now() - interval '20 hours')`}
      order by cp.fetched_at nulls first limit ${c.limit(30)}`;
    c.counts.total = rows.length;
    for (const r of rows) {
      try {
        const pk = await steamPackage(String(r.external_id).replace('sub:', ''), c.stats);
        if (!pk) throw new Error('패키지 정보 없음');
        // 일반판 단독 패키지(기본 상품과 같은 상품)만 중복으로 본다: 포함 앱이 본편뿐이고 이름 또는 정상가가 같을 때
        const norm = (x: string | null) => (x ?? '').toLowerCase().replace(/[^a-z0-9가-힣]/g, '').replace(/standardedition$/, '');
        const onlyBase =
          pk.apps.length === 1 && pk.apps[0].id === r.base_appid && (norm(pk.name) === norm(r.base_name) || (pk.initial !== null && pk.initial === r.base_price));
        await c.sql`update game_store_mapping set contents = ${c.sql.json(pk.apps)}, product_name = ${pk.name},
          active = ${!onlyBase}, notes = ${onlyBase ? '일반판 단독 패키지 — 기본 상품과 중복이므로 비활성' : null}, updated_at = now() where id = ${r.id}`;
        if (!onlyBase && pk.final !== null) {
          const changed = await applyPrice(
            c.sql,
            { id: Number(r.id), game_id: r.game_id, store_id: 'steam', title: pk.name },
            { currency: pk.currency ?? 'KRW', priceType: (pk.currency ?? 'KRW') === 'KRW' ? 'local' : 'converted', base: pk.initial, final: pk.final, discount: pk.discount, available: true },
            'steam_store',
            c.now,
          );
          if (changed) c.counts.changed++;
        }
        c.counts.ok++;
      } catch (e) {
        c.counts.failed++;
        c.errors.push(`${r.game_id}/${r.external_id}: ${(e as Error).message}`);
      }
    }
  },

  /** 평가 비율 + 할인 종료 시각 (Steam 공식 Web API, 앱 50개당 호출 1회 — 매 수집마다 실행) */
  async reviews(c) {
    const rows = await c.sql`
      select m.id, m.game_id, m.external_id, m.product_type, b.external_id as base_appid,
        cp.final_price, cp.discount_pct, cp.is_available, cp.discount_ends_at
      from game_store_mapping m
      join games g on g.id = m.game_id and g.active
      join game_store_mapping b on b.game_id = m.game_id and b.store_id = 'steam' and b.product_type = 'base'
      left join current_prices cp on cp.mapping_id = m.id
      where m.store_id = 'steam' and m.active
      ${c.gameIds?.length ? c.sql`and m.game_id in ${c.sql(c.gameIds)}` : c.sql``}`;
    const appids = [...new Set(rows.map((r) => String(r.base_appid)))];
    c.counts.total = appids.length;
    if (!appids.length) return;
    const items = await steamStoreItems(appids, c.stats);
    const done = new Set<string>();
    for (const r of rows) {
      const it = items.get(String(r.base_appid));
      if (!it) continue;
      if (r.product_type === 'base' && !done.has(r.game_id)) {
        done.add(r.game_id);
        if (it.reviews) {
          await c.sql`update games set review_total = ${it.reviews.total}, review_positive = ${Math.round((it.reviews.total * it.reviews.percentPositive) / 100)},
            review_score_desc = ${it.reviews.label}, stats_updated_at = now() where id = ${r.game_id}`;
        } else {
          await c.sql`update games set stats_updated_at = now() where id = ${r.game_id}`;
        }
      }
      if (r.final_price === null || r.final_price === undefined) continue;
      const onSale = (r.discount_pct ?? 0) > 0 && r.is_available;
      const ends = onSale
        ? matchDiscountEnd(it, {
            packageId: r.product_type === 'base' ? undefined : String(r.external_id).replace('sub:', ''),
            final: r.final_price,
            discount: r.discount_pct,
          })
        : null;
      const prev = r.discount_ends_at ? new Date(r.discount_ends_at).toISOString() : null;
      if (prev !== ends) {
        await c.sql`update current_prices set discount_ends_at = ${ends} where mapping_id = ${r.id}`;
        c.counts.changed++;
      }
    }
    for (const a of appids) {
      if (items.has(a)) c.counts.ok++;
      else {
        c.counts.failed++;
        c.errors.push(`app ${a}: Steam 응답에 없음`);
      }
    }
  },

  async players(c) {
    const rows = await c.sql`
      select g.id, m.external_id from games g join game_store_mapping m on m.game_id = g.id and m.store_id = 'steam' and m.product_type = 'base'
      where g.active ${c.gameIds?.length ? c.sql`and g.id in ${c.sql(c.gameIds)}` : c.sql``} limit ${c.limit(60)}`;
    c.counts.total = rows.length;
    for (const r of rows) {
      try {
        const n = await steamCurrentPlayers(r.external_id, c.stats);
        await c.sql`update games set current_players = ${n} where id = ${r.id}`;
        c.counts.ok++;
      } catch (e) {
        c.counts.failed++;
        c.errors.push(`${r.id}: ${(e as Error).message}`);
      }
    }
  },

  async fx(c) {
    const rates = await fetchKrwRates(c.stats);
    c.counts.total = rates.length;
    for (const r of rates) {
      await c.sql`insert into exchange_rates (base, quote, rate_date, rate, source_id) values (${r.base}, ${r.quote}, ${r.date}, ${r.rate}, 'frankfurter')
        on conflict (base, quote, rate_date) do update set rate = excluded.rate, fetched_at = now()`;
      c.counts.ok++;
    }
  },

  async predictions() {
    /* runCollection 에서 hooks 로 실행 */
  },
  async resolve() {
    /* runCollection 에서 hooks 로 실행 */
  },
};

export async function runCollection(opts: RunOptions): Promise<RunReport> {
  const sql = getDb();
  const runId = randomUUID();
  const startedAt = new Date();
  const report: RunReport = { runId, startedAt: startedAt.toISOString(), finishedAt: '', jobs: [] };
  if (!(await acquireLock(sql, runId))) {
    report.skipped = '다른 수집 작업이 실행 중입니다';
    report.finishedAt = new Date().toISOString();
    await sql`insert into collection_logs (run_id, job, trigger, status, finished_at, error_summary) values (${runId}, 'run', ${opts.trigger}, 'skipped', now(), ${report.skipped})`;
    return report;
  }
  // 이전 실행이 함수 시간 제한 등으로 중단돼 'running' 으로 남은 기록 정리
  await sql`update collection_logs set status = 'failed', finished_at = now(), error_summary = coalesce(error_summary, '중단됨 (실행 시간 초과 또는 프로세스 종료)')
    where status = 'running' and started_at < now() - interval '20 minutes'`;
  try {
    const requested = opts.jobs ?? ALL_JOBS;
    for (const job of requested) {
      if (!opts.jobs && !opts.force && !(await isDue(sql, job))) continue;
      const src = JOB_SOURCE[job];
      const stats: CallStats = { apiCalls: 0, retries: 0, http429: 0 };
      const ctx: JobCtx = {
        sql, runId, now: new Date(), stats, gameIds: opts.gameIds, force: !!opts.force,
        limit: (n) => (opts.gameIds?.length ? 1000 : n), errors: [], counts: { total: 0, ok: 0, failed: 0, changed: 0 }, details: {},
      };
      const [log] = await sql`insert into collection_logs (run_id, source_id, job, trigger) values (${runId}, ${src}, ${job}, ${opts.trigger}) returning id`;
      const denied = await sourceAllowed(sql, src);
      let status: JobReport['status'];
      let message: string | undefined;
      if (denied) {
        status = 'skipped';
        message = denied;
      } else {
        try {
          if (job === 'predictions' && opts.predictionHooks) {
            const r = await opts.predictionHooks.snapshot(sql, ctx.now);
            ctx.counts.total = r.total;
            ctx.counts.ok = r.inserted;
          } else if (job === 'resolve' && opts.predictionHooks) {
            const r = await opts.predictionHooks.resolve(sql, ctx.now);
            ctx.counts.total = r.total;
            ctx.counts.ok = r.resolved;
          } else {
            await JOBS[job](ctx);
          }
          status = ctx.counts.failed === 0 ? 'success' : ctx.counts.ok > 0 ? 'partial' : 'failed';
          if (ctx.counts.total === 0 && !ctx.errors.length) message = '처리할 항목 없음';
        } catch (e) {
          status = 'failed';
          ctx.errors.unshift((e as Error).message);
        }
        if (ctx.errors.length) message = ctx.errors.slice(0, 5).join(' / ');
      }
      await sql`
        update collection_logs set finished_at = now(), status = ${status}, items_total = ${ctx.counts.total}, items_ok = ${ctx.counts.ok},
          items_failed = ${ctx.counts.failed}, items_changed = ${ctx.counts.changed}, api_calls = ${stats.apiCalls}, retries = ${stats.retries},
          http_429 = ${stats.http429}, error_summary = ${message ?? null}, details = ${sql.json({ errors: ctx.errors.slice(0, 50) })}
        where id = ${log.id}`;
      report.jobs.push({ job, status, total: ctx.counts.total, ok: ctx.counts.ok, failed: ctx.counts.failed, changed: ctx.counts.changed, apiCalls: stats.apiCalls, message });
    }
  } finally {
    await releaseLock(sql, runId);
  }
  report.finishedAt = new Date().toISOString();
  return report;
}
