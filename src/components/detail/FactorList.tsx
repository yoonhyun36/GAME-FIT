import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { FactorView, SourceWeights } from '@/lib/types';
import { cn } from '@/lib/cn';

const STATUS = {
  used: { t: '반영', c: 'border-success/40 bg-success-soft text-success' },
  no_data: { t: '데이터 없음 · 미반영', c: 'border-border bg-elevated text-subtle' },
  not_used_by_model: { t: '현재 모델 미사용', c: 'border-border text-subtle' },
} as const;

export function FactorList({ factors }: { factors: FactorView[] }) {
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {factors.map((f) => {
        const s = STATUS[f.status];
        const Icon = f.effect === 'down' ? ArrowDownRight : f.effect === 'up' ? ArrowUpRight : Minus;
        return (
          <li key={f.key} className={cn('rounded-lg border border-border p-3', f.status !== 'used' && 'opacity-75')}>
            <div className="flex flex-wrap items-center gap-2">
              <Icon
                size={16}
                className={cn('shrink-0', f.status !== 'used' ? 'text-subtle' : f.effect === 'down' ? 'text-success' : f.effect === 'up' ? 'text-danger' : 'text-muted')}
                aria-label={f.effect === 'down' ? '가격 하락 요인' : f.effect === 'up' ? '가격 유지·상승 요인' : '중립'}
              />
              <span className="font-medium">{f.name}</span>
              <span className={cn('ml-auto rounded border px-1.5 py-0.5 text-[10px] font-semibold', s.c)}>{s.t}</span>
            </div>
            <p className="mt-1.5 text-sm">{f.value}</p>
            {f.detail && <p className="mt-1 text-xs text-muted">{f.detail}</p>}
            {f.status === 'used' && f.importance > 0 && (
              <div className="mt-2 flex items-center gap-2 text-[11px] text-subtle">
                영향도
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-elevated">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, f.importance * 100)}%` }} />
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const W_LABEL: Record<keyof SourceWeights, string> = {
  own: '자체 가격 기록',
  similar: '유사 게임',
  publisher: '동일 퍼블리셔',
  series: '동일 시리즈',
  developer: '동일 개발사',
  market: '시장 전체 추세',
};
const W_COLOR: Record<keyof SourceWeights, string> = {
  own: 'bg-fg/80',
  similar: 'bg-primary',
  publisher: 'bg-info',
  series: 'bg-warning',
  developer: 'bg-success',
  market: 'bg-subtle',
};

export function WeightBar({ weights }: { weights: SourceWeights }) {
  const keys = (Object.keys(W_LABEL) as (keyof SourceWeights)[]).filter((k) => weights[k] > 0.004);
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-elevated" role="img" aria-label="데이터 출처별 반영 비중">
        {keys.map((k) => (
          <div key={k} className={W_COLOR[k]} style={{ width: `${weights[k] * 100}%` }} title={`${W_LABEL[k]} ${Math.round(weights[k] * 100)}%`} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {keys.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', W_COLOR[k])} />
            {W_LABEL[k]} <b className="num text-fg">{Math.round(weights[k] * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
