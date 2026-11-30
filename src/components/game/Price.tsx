import { krw } from '@/lib/format';
import { cn } from '@/lib/cn';

export function DiscountBadge({ pct, className }: { pct: number; className?: string }) {
  if (!pct) return null;
  return <span className={cn('num inline-flex items-center rounded bg-success px-1.5 py-0.5 text-xs font-bold text-white', className)}>-{pct}%</span>;
}

export function PriceBlock({
  price,
  base,
  discount,
  size = 'md',
  className,
}: {
  price: number;
  base: number;
  discount: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}>
      <DiscountBadge pct={discount} />
      {discount > 0 && <span className={cn('num text-subtle line-through', size === 'lg' ? 'text-sm' : 'text-xs')}>{krw(base)}</span>}
      <span className={cn('num font-bold', size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-sm' : 'text-lg', discount > 0 && 'text-success')}>{krw(price)}</span>
    </div>
  );
}
