/**
 * 실데이터 경로 통합 테스트 (PostgreSQL 필요)
 *   TEST_DATABASE_URL=postgresql://... npm test
 * 테스트 DB의 public 스키마를 지우고 마이그레이션부터 다시 적용하므로 운영 DB를 지정하지 말 것.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { applyPrice } from '@/server/collect/pipeline';
import { loadLiveWorld, kstDay } from '@/server/world/live';
import { buildDataset } from '@/server/prediction/dataset';
import { runBacktest } from '@/server/prediction/backtest';
import { predictionHooks } from '@/server/live/predictions';
import { parseKorean } from '@/server/collectors/steam';

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;
const DAY = 86400000;

d('실데이터 경로 (DB)', () => {
  let sql: postgres.Sql;
  const now = new Date('2026-12-01T03:00:00Z');
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);

  beforeAll(async () => {
    sql = postgres(URL!, { onnotice: () => undefined, max: 2 });
    await sql.unsafe('drop schema public cascade; create schema public;');
    const dir = path.join(process.cwd(), 'supabase/migrations');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await sql.unsafe(readFileSync(path.join(dir, f), 'utf8'));
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it('마이그레이션: 46개 게임·Steam 매핑, 허가 안 된 출처는 비활성', async () => {
    const [g] = await sql`select count(*)::int n from games`;
    expect(g.n).toBe(46);
    const off = await sql`select id from data_sources where enabled and permission_status not in ('allowed','allowed_with_conditions')`;
    expect(off).toHaveLength(0);
  });

  it('가격은 바뀔 때만 이력에 저장되고 할인 시작·종료가 감지된다', async () => {
    const [m] = await sql`select id, game_id, store_id from game_store_mapping where game_id = 'hades' and product_type = 'base'`;
    const mm = { id: Number(m.id), game_id: m.game_id, store_id: m.store_id, title: '하데스' };
    const p = (final: number, disc: number) => ({ currency: 'KRW', priceType: 'local' as const, base: 26000, final, discount: disc, available: true });
    expect(await applyPrice(sql, mm, p(26000, 0), 'steam_store', at(200))).toBe(true);
    expect(await applyPrice(sql, mm, p(26000, 0), 'steam_store', at(199))).toBe(false); // 동일 → 이력 추가 안 함
    for (let k = 0; k < 6; k++) {
      // 30일마다 7일간 50% 할인
      await applyPrice(sql, mm, p(13000, 50), 'steam_store', at(180 - k * 30));
      await applyPrice(sql, mm, p(26000, 0), 'steam_store', at(173 - k * 30));
    }
    const [h] = await sql`select count(*)::int n from price_history where mapping_id = ${mm.id}`;
    expect(h.n).toBe(13);
    const ev = await sql`select starts_at, ends_at, discount_pct from discount_events where mapping_id = ${mm.id} order by starts_at`;
    expect(ev).toHaveLength(6);
    expect(ev.every((e) => e.ends_at !== null && e.discount_pct === 50)).toBe(true);
  });

  it('짧은 이력 게임과 긴 이력 게임을 일별 시리즈로 복원한다', async () => {
    const [m] = await sql`select id, game_id, store_id from game_store_mapping where game_id = 'celeste' and product_type = 'base'`;
    await applyPrice(sql, { id: Number(m.id), game_id: 'celeste', store_id: 'steam', title: '셀레스트' }, { currency: 'KRW', priceType: 'local', base: 21500, final: 5370, discount: 75, available: true }, 'steam_store', at(5));
    const w = await loadLiveWorld(sql, now);
    expect(w.mode).toBe('live');
    const hades = w.series.get('hades')!;
    expect(hades.today - hades.trackStart).toBe(200);
    expect(hades.base).toBe(26000);
    const idx = kstDay(at(178)) - hades.trackStart;
    expect(hades.bestPrice[idx]).toBe(13000);
    expect(hades.bestPct[idx]).toBe(50);
    expect(hades.bestPrice[hades.bestPrice.length - 1]).toBe(26000);
    expect(w.series.get('celeste')!.today - w.series.get('celeste')!.trackStart).toBe(5);
    expect(w.series.has('elden-ring')).toBe(false); // 가격 없는 게임은 시리즈 없음
    expect(w.live!.perGame.get('elden-ring')!.priceStatus).toBe('missing');
    const ds = buildDataset(w, w.today);
    expect(ds.games.get('hades')!.runs.length).toBe(6);
    expect(ds.games.get('hades')!.trackDays).toBeGreaterThanOrEqual(w.live!.minHistoryDays);
    expect(ds.games.get('celeste')!.trackDays).toBeLessThan(w.live!.minHistoryDays);
  });

  it('실데이터 백테스트는 표본이 부족하면 성능을 산출하지 않는다', async () => {
    const r = runBacktest(await loadLiveWorld(sql, now));
    expect(r.dataMode).toBe('live');
    expect(r.isSyntheticData).toBe(false);
    expect(r.status).toBe('insufficient');
    expect(r.selectedModel).toBe('D');
  });

  it('예측은 이력이 충분한 게임만 저장되고, 저장된 예측은 수정·삭제할 수 없다', async () => {
    const r = await predictionHooks.snapshot(sql, now);
    expect(r.inserted).toBe(12); // hades 1개 × 모델 4 × 기간 3
    const again = await predictionHooks.snapshot(sql, now);
    expect(again.inserted).toBe(0); // 같은 날 중복 저장 없음
    await expect(sql`update predictions set expected_min = 1`).rejects.toThrow(/수정·삭제/);
    await expect(sql`delete from predictions`).rejects.toThrow(/수정·삭제/);
  });

  it('예측 기간이 지나면 실제 결과를 별도 테이블에 기록한다', async () => {
    // 40일 전 시점의 30일 예측 (as_of = 40일 전, 그 뒤 30일 안에 50% 할인이 있었음)
    const asOf = new Date(kstDay(at(40)) * DAY).toISOString().slice(0, 10);
    await sql`insert into predictions (game_id, model_id, model_version, data_mode, as_of, horizon_days, current_price, base_price, expected_min, range_low, range_high,
      prob_cheaper, prob_new_atl, expected_discount, expected_savings, first_drop_day, confidence, recommendation, history_days)
      values ('hades', 'D', 'test', 'live', ${asOf}, 30, 26000, 26000, 15000, 13000, 26000, 0.8, 0, 40, 11000, 20, 60, 'wait', 160)`;
    await sql`insert into collection_logs (run_id, job, status, started_at) select gen_random_uuid(), 'prices', 'success', d from generate_series(${at(45)}::timestamptz, ${now}::timestamptz, interval '1 day') d`;
    const res = await predictionHooks.resolve(sql, now);
    expect(res.resolved).toBeGreaterThanOrEqual(1);
    const [row] = await sql`select r.* from prediction_results r join predictions p on p.id = r.prediction_id where p.model_version = 'test'`;
    expect(row.actual_min).toBe(13000);
    expect(row.actual_drop).toBe(true);
    expect(row.abs_error).toBe(2000);
    expect(row.strategy_price).toBe(13000); // 대기 추천 → 예상 최저가 이하로 떨어진 날 구매
    expect(row.strategy_savings).toBe(13000);
    const [p] = await sql`select expected_min from predictions where model_version = 'test'`;
    expect(p.expected_min).toBe(15000); // 원본 예측은 그대로
  });
});

describe('Steam 한국어 지원 파싱', () => {
  it('음성(*)·자막·미지원 구분', () => {
    expect(parseKorean('영어<strong>*</strong>, 한국어<strong>*</strong>')).toBe('full');
    expect(parseKorean('영어<strong>*</strong>, 일본어, 한국어, 폴란드어')).toBe('subtitles');
    expect(parseKorean('영어, 일본어')).toBe('none');
    expect(parseKorean(null)).toBe('unknown');
  });
});
