import { describe, expect, it } from 'vitest';
import { fromDay, toDay } from '@/lib/date';
import { buildDataset } from '@/server/prediction/dataset';
import { MODEL_CONFIGS, predictCore, summarizeHorizon } from '@/server/prediction/model';
import { similarGames } from '@/server/prediction/similarity';
import { knownEvents } from '@/server/data/events';
import { demoWorld } from '@/server/world/demo';

const TODAY = toDay('2026-11-30');

describe('미래 정보 누출 방지', () => {
  for (const cutoffIso of ['2025-03-01', '2025-11-15', '2026-06-20']) {
    it(`${cutoffIso}: 전체 이력에서 자른 데이터셋과 기준일까지만 생성한 데이터셋의 예측이 같다`, () => {
      const cutoff = toDay(cutoffIso);
      const full = buildDataset(demoWorld(TODAY, TODAY), cutoff); // 오늘까지 생성된 이력을 cutoff 에서 자름
      const past = buildDataset(demoWorld(cutoff, TODAY), cutoff); // cutoff 까지만 존재하는 세계
      expect(full.list.map((v) => v.id).sort()).toEqual(past.list.map((v) => v.id).sort());
      for (const v of full.list.slice(0, 20)) {
        for (const m of ['A', 'D'] as const) {
          const a = summarizeHorizon(predictCore(full, v.id, MODEL_CONFIGS[m], { maxDay: 90 }), 90);
          const b = summarizeHorizon(predictCore(past, v.id, MODEL_CONFIGS[m], { maxDay: 90 }), 90);
          expect(a).toEqual(b);
        }
      }
    });
  }

  it('기준일 이후 출시된 게임은 데이터셋과 유사 게임 후보에 포함되지 않는다', () => {
    const cutoff = toDay('2025-01-01');
    const ds = buildDataset(demoWorld(TODAY), cutoff);
    for (const v of ds.list) expect(v.release).toBeLessThanOrEqual(cutoff);
    expect(ds.games.has('monster-hunter-wilds')).toBe(false); // 2025-02-28 출시
    for (const s of similarGames(ds, 'monster-hunter-world')) expect(ds.games.get(s.id)!.release).toBeLessThanOrEqual(cutoff);
  });

  it('공지되지 않은 미래 행사는 확정 일정으로 쓰이지 않는다', () => {
    const cutoff = toDay('2026-01-10');
    for (const e of knownEvents(cutoff, 365, true)) {
      if (e.status === 'confirmed') expect(e.start).toBeGreaterThan(cutoff);
    }
    const noConfirm = knownEvents(cutoff, 365, false);
    expect(noConfirm.some((e) => e.status === 'confirmed')).toBe(false);
    expect(fromDay(cutoff)).toBe('2026-01-10');
  });

  it('데이터셋 뷰는 기준일 이후 가격에 접근할 수 없다', () => {
    const cutoff = toDay('2025-06-01');
    const ds = buildDataset(demoWorld(TODAY), cutoff);
    for (const v of ds.list) {
      expect(v.trackDays).toBe(cutoff - v.trackStart + 1);
      for (const r of v.runs) expect(r.end).toBeLessThanOrEqual(cutoff);
    }
  });
});
