import { AlertTriangle, Construction, Database, SearchX } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-elevated', className)} aria-hidden />;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-12 text-center', className)}>
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-elevated text-muted">{icon ?? <SearchX size={20} />}</div>
      <p className="font-semibold">{title}</p>
      {description && <div className="mt-1 max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = '데이터를 불러오지 못했습니다', description, action }: { title?: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-xl border border-danger/40 bg-danger-soft/40 px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertTriangle size={20} />
      </div>
      <p className="font-semibold">{title}</p>
      {description && <div className="mt-1 max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function DataNotice({ status, message, className }: { status: 'sufficient' | 'limited' | 'insufficient'; message: string; className?: string }) {
  if (status === 'sufficient') return null;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        status === 'insufficient' ? 'border-warning/40 bg-warning-soft/50' : 'border-info/30 bg-info-soft/40',
        className,
      )}
    >
      <Database size={18} className={cn('mt-0.5 shrink-0', status === 'insufficient' ? 'text-warning' : 'text-info')} />
      <div>
        <p className="font-semibold">{status === 'insufficient' ? '데이터 부족' : '데이터 제한적'}</p>
        <p className="mt-0.5 text-muted">{message}</p>
      </div>
    </div>
  );
}

export function ComingSoon({ title, description, className }: { title: string; description?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border border-dashed border-border bg-elevated/40 px-4 py-3 text-sm', className)}>
      <Construction size={18} className="mt-0.5 shrink-0 text-muted" />
      <div>
        <p className="font-semibold">
          {title} <span className="ml-1 rounded bg-elevated px-1.5 py-0.5 text-[11px] font-medium text-muted">준비 중</span>
        </p>
        {description && <p className="mt-0.5 text-muted">{description}</p>}
      </div>
    </div>
  );
}
