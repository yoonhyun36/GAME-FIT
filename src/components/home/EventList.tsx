import type { SaleEventView } from '@/lib/types';
import { STORES } from '@/lib/stores';
import { diffDays, formatRange } from '@/lib/date';
import { cn } from '@/lib/cn';

export function EventStatusChip({ status, unc }: { status: SaleEventView['status']; unc?: number }) {
  const map = {
    ended: { t: '종료', c: 'border-border text-subtle' },
    ongoing: { t: '진행 중', c: 'border-success bg-success-soft text-success' },
    confirmed: { t: '확정 일정', c: 'border-fg/60 text-fg' },
    predicted: { t: `예측${unc ? ` ±${unc}일` : ''}`, c: 'border-dashed border-primary text-primary' },
  }[status];
  return <span className={cn('inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold', map.c)}>{map.t}</span>;
}

export function EventList({ events, today }: { events: SaleEventView[]; today: string }) {
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => {
        const d = diffDays(e.start, today);
        return (
          <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className={cn('flex h-11 w-14 shrink-0 flex-col items-center justify-center rounded-lg border text-xs', e.status === 'predicted' ? 'border-dashed border-primary/60' : 'border-border bg-elevated')}>
              <span className="num font-bold">{e.status === 'ongoing' ? 'NOW' : `D-${d}`}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{e.name.replace(' (예측)', '')}</p>
              <p className="num text-xs text-muted">
                {formatRange(e.start, e.end)} · {e.stores.map((s) => STORES[s].name).join(', ')}
              </p>
            </div>
            <EventStatusChip status={e.status} unc={e.uncertaintyDays} />
          </li>
        );
      })}
    </ul>
  );
}
