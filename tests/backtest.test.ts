import { describe, expect, it } from 'vitest';
import { toDay } from '@/lib/date';
import { runBacktest } from '@/server/prediction/backtest';
import { demoWorld } from '@/server/world/demo';

describe('백테스트', () => {
  const r = runBacktest(demoWorld(toDay('2026-11-30')));
  it('선정 구간과 검증 구간이 시간 순서대로 겹치지 않는다', () => {
    expect(r.selectionPeriod.to < r.testPeriod.from).toBe(true);
    expect(r.selectionPeriod.cutoffs).toBeGreaterThan(10);
    expect(r.testPeriod.cutoffs).toBeGreaterThan(10);
  });
  it('네 모델과 두 기준선을 같은 표본으로 평가한다', () => {
    const ns = new Set(r.test.map((m) => m.n));
    expect(r.test).toHaveLength(6);
    expect(ns.size).toBe(1);
  });
  it('선정 모델은 선정 구간 MAE 가 가장 낮은 모델이다', () => {
    const candidates = r.selection.filter((m) => ['A', 'B', 'C', 'D'].includes(String(m.modelId)));
    const best = candidates.reduce((a, b) => (b.mae < a.mae ? b : a));
    expect(r.selectedModel).toBe(best.modelId);
  });
  it('데모 데이터임을 명시하고 충분한 표본으로 검증한다', () => {
    expect(r.isSyntheticData).toBe(true);
    expect(r.dataMode).toBe('demo');
    expect(r.status).toBe('ok');
  });
  it('보정 구간 표본 수 합계가 전체 예측 수와 같다', () => {
    for (const m of r.test.filter((x) => ['A', 'B', 'C', 'D'].includes(String(x.modelId)))) {
      expect(m.calibration.reduce((a, b) => a + b.count, 0)).toBe(m.n);
    }
  });
});
