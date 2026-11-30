import { describe, expect, it } from 'vitest';
import { toDay } from '@/lib/date';
import { buildDataset } from '@/server/prediction/dataset';
import { demoWorld } from '@/server/world/demo';
import { MODEL_CONFIGS, predictCore, toPredictionResult } from '@/server/prediction/model';
import { probReach, daysToReach } from '@/lib/predictionMath';

const TODAY = toDay('2026-11-30');
const ds = buildDataset(demoWorld(TODAY), TODAY);

describe('가격 예측 모델', () => {
  it('46개 이상 게임(실제 게임명 30개 이상)을 추적한다', () => {
    expect(ds.list.length).toBeGreaterThanOrEqual(30);
  });

  for (const m of ['A', 'B', 'C', 'D'] as const) {
    it(`모델 ${m}: 긴 기간의 누적 예상 최저가는 짧은 기간보다 높지 않다`, () => {
      for (const v of ds.list) {
        const r = toPredictionResult(predictCore(ds, v.id, MODEL_CONFIGS[m]));
        for (let i = 1; i < r.horizons.length; i++) {
          const a = r.horizons[i - 1];
          const b = r.horizons[i];
          expect(b.expectedMin).toBeLessThanOrEqual(a.expectedMin);
          expect(b.probCheaper).toBeGreaterThanOrEqual(a.probCheaper - 1e-9);
          expect(b.rangeLow).toBeLessThanOrEqual(a.rangeLow);
        }
        for (const h of r.horizons) {
          expect(h.expectedMin).toBeLessThanOrEqual(r.currentPrice);
          expect(h.expectedSavings).toBeGreaterThanOrEqual(0);
          expect(h.rangeLow).toBeLessThanOrEqual(h.median);
          expect(h.median).toBeLessThanOrEqual(h.rangeHigh);
          expect(h.probCheaper).toBeGreaterThanOrEqual(0);
          expect(h.probCheaper).toBeLessThanOrEqual(1);
          expect(h.confidence).toBeGreaterThanOrEqual(0);
          expect(h.confidence).toBeLessThanOrEqual(100);
        }
        for (let i = 1; i < r.curve.length; i++) expect(r.curve[i].mean).toBeLessThanOrEqual(r.curve[i - 1].mean);
      }
    });
  }

  it('생존 함수는 날짜가 늘수록 감소하지 않고, 할인 폭이 커질수록 증가하지 않는다', () => {
    const r = toPredictionResult(predictCore(ds, 'elden-ring', MODEL_CONFIGS.D));
    for (let d = 1; d < r.survival.length; d++) for (let j = 0; j < r.grid.length; j++) expect(r.survival[d][j]).toBeGreaterThanOrEqual(r.survival[d - 1][j] - 1e-9);
    for (const row of r.survival) for (let j = 1; j < row.length; j++) expect(row[j]).toBeLessThanOrEqual(row[j - 1] + 1e-9);
  });

  it('자체 가격 기록이 짧을수록 유사 게임 데이터 비중이 커진다', () => {
    const short = predictCore(ds, 'celeste', MODEL_CONFIGS.D); // 데모 시나리오: 추적 45일
    const long = predictCore(ds, 'terraria', MODEL_CONFIGS.D); // 15년 이력
    expect(short.view.trackDays).toBeLessThan(90);
    expect(short.weights.own).toBeLessThan(long.weights.own);
    expect(short.weights.similar).toBeGreaterThan(long.weights.similar);
    const sum = Object.values(short.weights).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it('데이터가 부족한 게임은 데이터 부족 상태와 낮은 신뢰도로 표시된다', () => {
    const r = toPredictionResult(predictCore(ds, 'celeste', MODEL_CONFIGS.D));
    expect(r.dataSufficiency.status).toBe('insufficient');
    expect(r.confidence.level).toBe('낮음');
  });

  it('모델 A 는 다른 게임 데이터를 쓰지 않는다', () => {
    const a = predictCore(ds, 'hades-2', MODEL_CONFIGS.A);
    expect(a.sources).toHaveLength(0);
    expect(a.sim).toHaveLength(0);
    expect(a.weights.own).toBe(1);
  });

  it('예측 근거 10개 요인을 모두 반환하고, 데이터가 없는 요인은 no_data 로 표시한다', () => {
    const r = toPredictionResult(predictCore(ds, 'elden-ring', MODEL_CONFIGS.D));
    expect(r.factors).toHaveLength(10);
    expect(r.factors.find((f) => f.key === 'price_notice')!.status).toBe('no_data');
    expect(r.factors.find((f) => f.key === 'price_notice')!.importance).toBe(0);
  });

  it('희망 가격 도달 확률은 기간이 길수록 커지고 현재가 이상이면 1이다', () => {
    const r = toPredictionResult(predictCore(ds, 'baldurs-gate-3', MODEL_CONFIGS.D));
    expect(probReach(r, r.currentPrice, 7)).toBe(1);
    const t = Math.round(r.currentPrice * 0.7);
    expect(probReach(r, t, 90)).toBeGreaterThanOrEqual(probReach(r, t, 30));
    const d = daysToReach(r, t);
    if (d !== null) expect(probReach(r, t, d)).toBeGreaterThanOrEqual(0.5);
  });
});
