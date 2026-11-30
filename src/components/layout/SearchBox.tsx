'use client';

import { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { matchScore } from '@/lib/search';
import { cn } from '@/lib/cn';

export interface IndexItem {
  id: string;
  title: string;
  titleEn: string;
}

export function SearchBox({ index, size = 'md', placeholder, className, autoFocus }: { index: IndexItem[]; size?: 'md' | 'lg'; placeholder?: string; className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const results = useMemo(() => {
    if (!q.trim()) return [];
    return index
      .map((g) => ({ g, s: matchScore(q, g) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 7)
      .map((x) => x.g);
  }, [q, index]);

  const go = (id?: string) => {
    setOpen(false);
    if (id) router.push(`/game/${id}`);
    else router.push(`/explore?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className={cn('relative w-full', className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(active >= 0 ? results[active]?.id : undefined);
        }}
      >
        <Search className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-subtle', size === 'lg' ? 'left-4' : 'left-3')} size={size === 'lg' ? 20 : 16} />
        <input
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === 'Escape') setOpen(false);
          }}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="게임 검색"
          placeholder={placeholder ?? '게임명 검색 (한글·영문·초성)'}
          className={cn(
            'focus-ring w-full rounded-lg border border-border bg-bg text-fg placeholder:text-subtle',
            size === 'lg' ? 'h-14 pl-12 pr-28 text-base' : 'h-9 pl-9 pr-3 text-sm',
          )}
        />
        {size === 'lg' && (
          <button type="submit" className="focus-ring absolute right-2 top-1/2 h-10 -translate-y-1/2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary/90">
            검색
          </button>
        )}
      </form>
      {open && q.trim() && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-card shadow-xl">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted">일치하는 게임이 없습니다. Enter로 전체 검색</li>
          ) : (
            results.map((r, i) => (
              <li key={r.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(r.id)}
                  className={cn('flex w-full flex-col items-start px-3 py-2 text-left hover:bg-elevated', i === active && 'bg-elevated')}
                >
                  <span className="text-sm font-medium">{r.title}</span>
                  <span className="text-xs text-subtle">{r.titleEn}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
