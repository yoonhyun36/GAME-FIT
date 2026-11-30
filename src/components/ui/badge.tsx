import { cn } from '@/lib/cn';

type Tone = 'neutral' | 'primary' | 'success' | 'danger' | 'warning' | 'info' | 'outline';

const tones: Record<Tone, string> = {
  neutral: 'bg-elevated text-muted border border-border',
  primary: 'bg-primary-soft text-primary border border-primary/30',
  success: 'bg-success-soft text-success border border-success/30',
  danger: 'bg-danger-soft text-danger border border-danger/30',
  warning: 'bg-warning-soft text-warning border border-warning/30',
  info: 'bg-info-soft text-info border border-info/30',
  outline: 'border border-border text-muted',
};

export function Badge({ tone = 'neutral', className, ...props }: { tone?: Tone } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4', tones[tone], className)}
      {...props}
    />
  );
}
