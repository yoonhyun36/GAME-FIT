import 'server-only';
import { cookies } from 'next/headers';
import { ADMIN_COOKIE, verifyAdminToken } from '@/lib/adminToken';
import { getDb, hasDatabase } from './db/client';

export async function isAdmin() {
  const c = await cookies();
  return verifyAdminToken(process.env.ADMIN_SESSION_SECRET, c.get(ADMIN_COOKIE)?.value);
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error('관리자 인증이 필요합니다');
}

/** 무료 요금제 한도 (2026-12 공개 정보 기준, 요금제는 변경될 수 있어 정기 확인 필요) */
export const PLAN_LIMITS = {
  supabaseFreeDbBytes: 500 * 1024 * 1024,
  vercelHobbyCronPerDay: 1,
  steamWebApiDaily: 100000,
};

export async function adminOverview() {
  if (!hasDatabase()) return null;
  const sql = getDb();
  const [g] = await sql`
    select count(*)::int as games, count(*) filter (where active)::int as active,
      count(*) filter (where metadata_updated_at is null)::int as no_meta,
      count(*) filter (where review_total is null)::int as no_reviews
    from games`;
  const [p] = await sql`
    select count(distinct cp.game_id)::int as priced, max(cp.fetched_at) as last_fetch,
      count(*) filter (where cp.fetched_at < now() - make_interval(hours => (select (value)::int * 2 from app_settings where key = 'collection_interval_hours')))::int as stale,
      count(*) filter (where not cp.is_available)::int as unavailable
    from current_prices cp join game_store_mapping m on m.id = cp.mapping_id where m.product_type = 'base'`;
  const missingPrice = await sql`
    select g.id, g.title_ko from games g where g.active and not exists (
      select 1 from current_prices cp join game_store_mapping m on m.id = cp.mapping_id where m.game_id = g.id and m.product_type = 'base')`;
  const perStore = await sql`
    select s.id, s.name, s.enabled, s.data_source_id, count(m.id)::int as mappings, count(cp.mapping_id)::int as priced, max(cp.fetched_at) as last_fetch
    from stores s left join game_store_mapping m on m.store_id = s.id and m.active left join current_prices cp on cp.mapping_id = m.id
    group by s.id order by s.sort_order`;
  const sources = await sql`select * from data_sources order by enabled desc, id`;
  const jobStats = await sql`
    select job, count(*)::int as runs, count(*) filter (where status = 'success')::int as success, count(*) filter (where status = 'partial')::int as partial,
      count(*) filter (where status = 'failed')::int as failed, max(started_at) as last_run, sum(items_ok)::int as ok, sum(items_failed)::int as failed_items
    from collection_logs where started_at > now() - interval '7 days' and job <> 'admin' group by job order by job`;
  const calls = await sql`
    select coalesce(source_id, '-') as source, sum(api_calls) filter (where started_at > now() - interval '24 hours')::int as day,
      sum(api_calls)::int as month, sum(http_429)::int as rate_limited
    from collection_logs where started_at > now() - interval '30 days' group by source_id order by 3 desc nulls last`;
  const errors = await sql`
    select id, job, source_id, status, started_at, error_summary from collection_logs
    where status in ('failed','partial','skipped') and started_at > now() - interval '7 days' order by started_at desc limit 25`;
  const recent = await sql`select id, job, trigger, status, started_at, finished_at, items_total, items_ok, items_failed, items_changed, api_calls from collection_logs order by started_at desc limit 15`;
  const [pred] = await sql`
    select (select count(*)::int from predictions) as predictions, (select count(*)::int from prediction_results) as results, (select max(as_of) from predictions) as last_as_of`;
  const [hist] = await sql`select count(*)::int as rows, min(observed_at) as first from price_history`;
  const [size] = await sql`select pg_database_size(current_database())::bigint as bytes`;
  const tables = await sql`
    select relname as name, n_live_tup::int as rows, pg_total_relation_size(relid)::bigint as bytes from pg_stat_user_tables order by pg_total_relation_size(relid) desc limit 12`;
  const settings = await sql`select key, value from app_settings where key <> 'collection_lock' order by key`;
  const events = await sql`select * from discount_events where kind in ('official_sale','publisher_sale') order by starts_at desc limit 50`;
  return { g, p, missingPrice, perStore, sources, jobStats, calls, errors, recent, pred, hist, size: Number(size.bytes), tables, settings, events };
}

export async function adminGames() {
  const sql = getDb();
  return sql`
    select g.id, g.title_ko, g.title_en, g.series, g.active, g.korean_support, g.metadata_updated_at, g.review_total,
      m.external_id as steam_appid, cp.final_price, cp.discount_pct, cp.fetched_at,
      (select count(*)::int from price_history ph where ph.game_id = g.id) as history_rows,
      (select min(observed_at) from price_history ph where ph.game_id = g.id) as first_observed
    from games g
    left join game_store_mapping m on m.game_id = g.id and m.store_id = 'steam' and m.product_type = 'base'
    left join current_prices cp on cp.mapping_id = m.id
    order by g.title_ko`;
}

export async function auditLog(action: string, details: Record<string, unknown>) {
  const sql = getDb();
  await sql`insert into collection_logs (run_id, job, trigger, status, finished_at, error_summary, details)
    values (gen_random_uuid(), 'admin', 'manual', 'success', now(), ${action}, ${sql.json(details as never)})`;
}
