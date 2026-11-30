import type postgres from 'postgres';
import type { ModelId } from '@/lib/types';
import { fromDay, toDay } from '@/lib/date';
import { recommend } from '@/lib/recommend';
import { buildDataset } from '../prediction/dataset';
import { MODEL_CONFIGS, firstLikelyDropDay, predictCore, summarizeHorizon } from '../prediction/model';
import { runBacktest } from '../prediction/backtest';
import { kstDay, loadLiveWorld } from '../world/live';

export const MODEL_VERSION = 'rules-1.0';
const HORIZONS = [7, 30, 90];

/**
 * 예측 스냅샷 저장 (하루 1회)
 * - 가격 이력이 충분한 게임만, 모델 A~D 모두 저장 → 실데이터 사후 비교 가능
 * - predictions 는 insert-only (DB 트리거로 수정·삭제 차단). 같은 날 같은 모델 예측은 중복 저장하지 않음
 */
async function snapshot(sql: postgres.Sql, now: Date) {
  const w = await loadLiveWorld(sql, now);
  const ds = buildDataset(w, w.today);
  const minDays = w.live!.minHistoryDays;
  const active = runBacktest(w).selectedModel;
  let total = 0;
  let inserted = 0;
  for (const v of ds.list) {
    if (v.trackDays < minDays) continue;
    for (const m of ['A', 'B', 'C', 'D'] as ModelId[]) {
      const core = predictCore(ds, v.id, MODEL_CONFIGS[m], { maxDay: 90 });
      for (const h of HORIZONS) {
        total++;
        const hp = summarizeHorizon(core, h);
        const rec = recommend({ currentPrice: v.currentPrice, basePrice: v.base, atlPrice: v.atlPrice, currentDiscount: v.currentPct, today: fromDay(w.today) }, hp);
        const res = await sql`
          insert into predictions (game_id, model_id, model_version, data_mode, as_of, horizon_days, current_price, base_price, expected_min, range_low, range_high,
            prob_cheaper, prob_new_atl, expected_discount, expected_savings, best_window_start, best_window_end, first_drop_day, confidence, recommendation, history_days)
          values (${v.id}, ${m}, ${MODEL_VERSION + (m === active ? ':active' : '')}, 'live', ${fromDay(w.today)}, ${h}, ${v.currentPrice}, ${v.base}, ${hp.expectedMin},
            ${hp.rangeLow}, ${hp.rangeHigh}, ${hp.probCheaper}, ${hp.probNewAtl}, ${hp.expectedDiscount}, ${hp.expectedSavings},
            ${hp.bestWindow?.start ?? null}, ${hp.bestWindow?.end ?? null}, ${firstLikelyDropDay(core, h)}, ${hp.confidence}, ${rec.status}, ${v.trackDays})
          on conflict (game_id, model_id, as_of, horizon_days, data_mode) do nothing returning id`;
        inserted += res.length;
      }
    }
  }
  return { total, inserted };
}

/**
 * 예측 기간이 끝난 예측의 실제 결과 기록 (원본 예측은 그대로 두고 prediction_results 에 별도 저장)
 */
async function resolve(sql: postgres.Sql, now: Date) {
  const today = kstDay(now);
  const due = await sql`
    select p.* from predictions p left join prediction_results r on r.prediction_id = p.id
    where r.prediction_id is null and p.data_mode = 'live' and p.as_of + p.horizon_days < ${fromDay(today)}::date
    order by p.as_of limit 2000`;
  if (!due.length) return { total: 0, resolved: 0 };
  const gameIds = [...new Set(due.map((d) => d.game_id as string))];
  const hist = await sql`
    select ph.game_id, ph.observed_at, ph.final_price, ph.is_available from price_history ph
    join game_store_mapping m on m.id = ph.mapping_id and m.product_type = 'base' and m.store_id = 'steam'
    where ph.price_type = 'local' and ph.game_id in ${sql(gameIds)} order by ph.observed_at`;
  const okDays = new Set(
    (await sql`select distinct (started_at + interval '9 hours')::date as d from collection_logs where job = 'prices' and status in ('success','partial')`).map((r) =>
      new Date(r.d).toISOString().slice(0, 10),
    ),
  );
  let resolved = 0;
  for (const p of due) {
    const asOf = toDay(new Date(p.as_of).toISOString().slice(0, 10));
    const pts = hist.filter((h) => h.game_id === p.game_id).map((h) => ({ day: kstDay(h.observed_at), price: h.is_available ? (h.final_price as number) : null }));
    const priceOn = (day: number) => {
      let v: number | null = null;
      for (const x of pts) {
        if (x.day > day) break;
        v = x.price;
      }
      return v;
    };
    let actualMin = p.current_price as number;
    let firstDrop: number | null = null;
    let covered = 0;
    let strategy = p.current_price as number;
    let bought = false;
    let last = p.current_price as number;
    for (let d = 1; d <= p.horizon_days; d++) {
      const pr = priceOn(asOf + d);
      if (okDays.has(fromDay(asOf + d))) covered++;
      if (pr === null) continue;
      last = pr;
      actualMin = Math.min(actualMin, pr);
      if (firstDrop === null && pr < p.current_price) firstDrop = d;
      if (p.recommendation === 'wait' && !bought && pr <= p.expected_min) {
        strategy = pr;
        bought = true;
      }
    }
    if (p.recommendation === 'wait' && !bought) strategy = last;
    await sql`
      insert into prediction_results (prediction_id, actual_min, actual_drop, actual_first_drop_day, abs_error, strategy_price, strategy_savings, coverage_ratio)
      values (${p.id}, ${actualMin}, ${firstDrop !== null}, ${firstDrop}, ${Math.abs(p.expected_min - actualMin)}, ${strategy}, ${p.current_price - strategy}, ${covered / p.horizon_days})
      on conflict (prediction_id) do nothing`;
    resolved++;
  }
  return { total: due.length, resolved };
}

export const predictionHooks = { snapshot, resolve };
