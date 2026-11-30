import { CheckCircle2, Database, Hourglass, Scale } from 'lucide-react';
import type { Recommendation } from '@/lib/types';
import { REC_LABEL } from '@/lib/recommend';
import { cn } from '@/lib/cn';

const STYLE: Record<Recommendation, { cls: string; icon: typeof CheckCircle2 }> = {
  buy_now: { cls: 'bg-success-soft text-success border-success/40', icon: CheckCircle2 },
  either: { cls: 'bg-info-soft text-info border-info/40', icon: Scale },
  wait: { cls: 'bg-warning-soft text-warning border-warning/40', icon: Hourglass },
  insufficient: { cls: 'bg-elevated text-muted border-border', icon: Database },
};

export function RecBadge({ status, size = 'sm', className }: { status: Recommendation; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = STYLE[status];
  const Icon = s.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border font-semibold',
        size === 'lg' ? 'px-3 py-1.5 text-base' : size === 'md' ? 'px-2 py-1 text-sm' : 'px-1.5 py-0.5 text-[11px]',
        s.cls,
        className,
      )}
    >
      <Icon size={size === 'lg' ? 18 : size === 'md' ? 14 : 12} aria-hidden />
      {REC_LABEL[status]}
    </span>
  );
}

export const REC_COLOR: Record<Recommendation, string> = { buy_now: 'text-success', either: 'text-info', wait: 'text-warning', insufficient: 'text-muted' };
