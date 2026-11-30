'use client';

import { Heart } from 'lucide-react';
import { useApp } from '@/components/providers/AppStore';
import { cn } from '@/lib/cn';

export function WishlistButton({ id, price, title, variant = 'icon', className }: { id: string; price: number; title: string; variant?: 'icon' | 'full'; className?: string }) {
  const { isWished, toggleWish, hydrated } = useApp();
  const on = hydrated && isWished(id);
  const label = on ? `${title} 위시리스트에서 삭제` : `${title} 위시리스트에 추가`;
  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleWish(id, price);
        }}
        aria-pressed={on}
        aria-label={label}
        className={cn(
          'focus-ring inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors',
          on ? 'border-danger/50 bg-danger-soft text-danger' : 'border-border bg-elevated text-fg hover:bg-elevated/70',
          className,
        )}
      >
        <Heart size={16} className={on ? 'fill-current' : ''} />
        {on ? '위시리스트에 담김' : '위시리스트 추가'}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWish(id, price);
      }}
      aria-pressed={on}
      aria-label={label}
      title={on ? '위시리스트에서 삭제' : '위시리스트에 추가'}
      className={cn(
        'focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors',
        on ? 'border-danger/50 bg-danger-soft text-danger' : 'border-border bg-card/90 text-muted hover:text-fg',
        className,
      )}
    >
      <Heart size={15} className={on ? 'fill-current' : ''} />
    </button>
  );
}
