'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '@/server/db/client';
import { auditLog, requireAdmin } from '@/server/admin';
import { runCollection, ALL_JOBS, type Job } from '@/server/collect/pipeline';
import { predictionHooks } from '@/server/live/predictions';
import { invalidateWorld } from '@/server/world';

const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;

function done(path = '/admin') {
  invalidateWorld();
  revalidatePath(path);
}

export async function runJobsAction(form: FormData) {
  await requireAdmin();
  const jobs = String(form.get('jobs') ?? '')
    .split(',')
    .filter((j) => (ALL_JOBS as string[]).includes(j)) as Job[];
  const gameIds = String(form.get('games') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const report = await runCollection({ trigger: 'manual', jobs: jobs.length ? jobs : undefined, gameIds: gameIds.length ? gameIds : undefined, force: form.get('force') === 'on', predictionHooks });
  await auditLog('수동 수집 실행', { jobs, gameIds, runId: report.runId });
  done();
}

export async function registerSteamGameAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id') ?? '').trim();
  const appid = String(form.get('appid') ?? '').trim();
  const titleKo = String(form.get('title_ko') ?? '').trim();
  const series = String(form.get('series') ?? '').trim() || null;
  if (!SLUG.test(id)) throw new Error('게임 ID 는 영문 소문자·숫자·하이픈 2~61자');
  if (!/^\d{1,10}$/.test(appid)) throw new Error('Steam 앱 ID 는 숫자');
  if (!titleKo) throw new Error('한국어 게임명 필요');
  const sql = getDb();
  await sql.begin(async (tx) => {
    await tx`insert into games (id, title_ko, series) values (${id}, ${titleKo}, ${series}) on conflict (id) do update set title_ko = excluded.title_ko, series = excluded.series, updated_at = now()`;
    await tx`insert into game_store_mapping (game_id, store_id, external_id, product_type, url, verified)
      values (${id}, 'steam', ${appid}, 'base', ${`https://store.steampowered.com/app/${appid}/`}, true)
      on conflict (store_id, external_id, region) do nothing`;
  });
  // 등록 직후 메타데이터·가격을 가져온다 (Steam 응답이 없으면 로그에 실패로 남음)
  await runCollection({ trigger: 'manual', jobs: ['metadata', 'prices'], gameIds: [id], predictionHooks });
  await auditLog('게임 등록', { id, appid, titleKo });
  done('/admin/games');
}

export async function updateGameAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id'));
  const sql = getDb();
  await sql`update games set title_ko = ${String(form.get('title_ko'))}, title_en = ${String(form.get('title_en') ?? '') || null},
    series = ${String(form.get('series') ?? '') || null}, active = ${form.get('active') === 'on'}, updated_at = now() where id = ${id}`;
  await auditLog('게임 수정', { id });
  done('/admin/games');
}

export async function updateSourceAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id'));
  const flag = (k: string) => form.get(k) === 'on';
  const status = String(form.get('permission_status'));
  if (!['allowed', 'allowed_with_conditions', 'needs_permission', 'prohibited', 'unverified'].includes(status)) throw new Error('잘못된 상태');
  const sql = getDb();
  await sql`update data_sources set permission_status = ${status}, enabled = ${flag('enabled')}, allow_collect = ${flag('allow_collect')},
    allow_store = ${flag('allow_store')}, allow_republish = ${flag('allow_republish')}, allow_ml_training = ${flag('allow_ml_training')},
    allow_commercial = ${flag('allow_commercial')}, notes = ${String(form.get('notes') ?? '') || null}, reviewed_at = now(), updated_at = now() where id = ${id}`;
  await auditLog('데이터 출처 권한 변경', { id, status, enabled: flag('enabled') });
  done('/admin/sources');
}

export async function updateStoreAction(form: FormData) {
  await requireAdmin();
  const sql = getDb();
  await sql`update stores set enabled = ${form.get('enabled') === 'on'}, updated_at = now() where id = ${String(form.get('id'))}`;
  await auditLog('판매처 설정 변경', { id: form.get('id') });
  done('/admin/sources');
}

export async function addEventAction(form: FormData) {
  await requireAdmin();
  const url = String(form.get('source_url') ?? '').trim();
  if (!/^https:\/\//.test(url)) throw new Error('공식 공지 URL(https) 필수');
  const stores = form.getAll('stores').map(String);
  const sql = getDb();
  await sql`insert into discount_events (kind, series_id, name, store_ids, publisher, starts_at, ends_at, announced_at, source_id, source_url, created_by)
    values (${String(form.get('kind')) === 'publisher_sale' ? 'publisher_sale' : 'official_sale'}, ${String(form.get('series_id') ?? '') || null},
      ${String(form.get('name'))}, ${stores}, ${String(form.get('publisher') ?? '') || null},
      ${String(form.get('starts_at'))}::date, ${String(form.get('ends_at'))}::date, ${String(form.get('announced_at') || new Date().toISOString().slice(0, 10))}::date,
      'manual', ${url}, 'admin')`;
  await auditLog('행사 등록', { name: form.get('name'), url });
  done('/admin/events');
}

export async function deleteEventAction(form: FormData) {
  await requireAdmin();
  const sql = getDb();
  await sql`delete from discount_events where id = ${Number(form.get('id'))} and kind in ('official_sale','publisher_sale')`;
  await auditLog('행사 삭제', { id: form.get('id') });
  done('/admin/events');
}

export async function updateSettingAction(form: FormData) {
  await requireAdmin();
  const key = String(form.get('key'));
  const value = Number(form.get('value'));
  if (!['collection_interval_hours', 'min_history_days_for_prediction', 'metadata_refresh_days'].includes(key) || !Number.isFinite(value) || value <= 0) throw new Error('잘못된 설정');
  const sql = getDb();
  await sql`update app_settings set value = ${sql.json(value)}, updated_at = now() where key = ${key}`;
  await auditLog('운영 설정 변경', { key, value });
  done();
}
