import { Database } from 'lucide-react';

/** 실데이터 가격 이력이 부족해 예측 기능을 보류할 때 공통 안내 */
export function InsufficientPanel({ title, days, need, children }: { title: string; days: number; need: number; children?: React.ReactNode }) {
  const pct = Math.min(100, Math.round((days / Math.max(1, need)) * 100));
  return (
    <div className="rounded-xl border border-dashed border-border bg-elevated/30 p-5">
      <p className="flex items-center gap-2 font-semibold">
        <Database size={16} className="text-muted" /> {title} — 예측 보류
      </p>
      <p className="mt-1 text-sm text-muted">
        실제 가격 이력이 {days}일치로, 예측에 필요한 최소 {need}일에 못 미칩니다. 근거가 부족한 예측은 제공하지 않습니다.
      </p>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        가격 이력 수집 중
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevated">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <span className="num">
          {days}/{need}일
        </span>
      </div>
      {children}
    </div>
  );
}
