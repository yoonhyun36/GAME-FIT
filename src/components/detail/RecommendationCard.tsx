'use client';

import { AlertCircle } from 'lucide-react';
import type { HorizonPrediction } from '@/lib/types';
import { horizonFor, recommend, type RecInput } from '@/lib/recommend';
import { useApp } from '@/components/providers/AppStore';
import { RecBadge } from '@/components/game/RecBadge';
import { cn } from '@/lib/cn';
import { useDataMode } from '@/components/providers/ModeProvider';

export function RecommendationCard({ input, horizons }: { input: RecInput; horizons: HorizonPrediction[] }) {
  const { state, hydrated } = useApp();
  const live = useDataMode().mode === 'live';
  const wait = hydrated && state.settings.maxWait > 0 ? state.settings.maxWait : 30;
  const h = horizonFor(horizons, wait);
  const rec = recommend(input, h);
  const tone = rec.status === 'buy_now' ? 'border-success/50' : rec.status === 'wait' ? 'border-warning/50' : 'border-info/50';
  return (
    <div className={cn('card h-full border-2 p-5', tone)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label">AI 구매 시점 추천 · 최대 대기 {h.days}일 기준</span>
        <RecBadge status={rec.status} size="md" />
      </div>
      <p className="mt-3 text-lg font-semibold leading-snug">{rec.headline}</p>
      <ul className="mt-3 space-y-1.5 text-sm text-muted">
        {rec.reasons.map((r) => (
          <li key={r} className="flex gap-2">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-subtle" />
            <span>{r}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-3 gap-1.5 text-center text-[11px]">
        {(['buy_now', 'either', 'wait'] as const).map((s) => (
          <div key={s} className={cn('rounded-md border px-1 py-1.5', s === rec.status ? 'border-fg/40 bg-elevated font-semibold text-fg' : 'border-border text-subtle')}>
            {s === 'buy_now' ? '① 지금 구매 추천' : s === 'either' ? '② 구매·대기 모두 합리적' : '③ 할인 대기 추천'}
          </div>
        ))}
      </div>
      <p className="mt-4 flex gap-1.5 text-xs text-subtle">
        <AlertCircle size={13} className="mt-0.5 shrink-0" />
        {live ? '실제 가격 이력으로 계산한 규칙 기반 예측이며 실데이터 성능 검증 전입니다.' : '가상 데모 데이터로 계산한 규칙 기반 예측입니다.'} 실제 가격과 할인 여부를 보장하지 않으며, 기준 기간은 마이페이지의 &lsquo;최대 구매 대기 기간&rsquo;에서 바꿀 수 있습니다.
      </p>
    </div>
  );
}
