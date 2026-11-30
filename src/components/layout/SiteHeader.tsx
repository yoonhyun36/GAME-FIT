'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { Bell, CalendarDays, Compass, Heart, LineChart, MessagesSquare, Moon, Scale, Sun, User, Wallet } from 'lucide-react';
import { useApp } from '@/components/providers/AppStore';
import { buildNotifications, type AlertSource } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { SearchBox, type IndexItem } from './SearchBox';

export const NAV = [
  { href: '/compare', label: '가격 비교', icon: Scale },
  { href: '/predict', label: 'AI 가격 예측', icon: LineChart },
  { href: '/optimize', label: '구매 최적화', icon: Wallet },
  { href: '/calendar', label: '할인 캘린더', icon: CalendarDays },
  { href: '/explore', label: '게임 탐색', icon: Compass },
  { href: '/community', label: '커뮤니티', icon: MessagesSquare },
];

function isActive(pathname: string, href: string) {
  if (href === '/explore' && pathname.startsWith('/game/')) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Logo() {
  return (
    <Link href="/" className="focus-ring flex shrink-0 items-center gap-2 rounded-md" aria-label="GAME FIT 홈">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M3 6l6 6 4-4 8 8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="21" cy="16" r="2" fill="currentColor" />
        </svg>
      </span>
      <span className="text-lg font-black tracking-tight">
        GAME<span className="text-primary"> FIT</span>
      </span>
    </Link>
  );
}

export function SiteHeader({ index, alertSources, today }: { index: IndexItem[]; alertSources: AlertSource[]; today: string }) {
  const pathname = usePathname();
  const { state, hydrated, setSettings } = useApp();
  const unread = useMemo(() => {
    if (!hydrated) return 0;
    const n = buildNotifications(state.wishlist, alertSources, state.snapshots, today);
    return n.filter((x) => !state.readNotifications.includes(x.key)).length;
  }, [hydrated, state.wishlist, state.snapshots, state.readNotifications, alertSources, today]);
  const theme = state.settings.theme;
  const iconLink = (href: string, label: string, Icon: typeof Heart, count?: number) => (
    <Link
      href={href}
      aria-label={count ? `${label} (${count})` : label}
      aria-current={isActive(pathname, href) ? 'page' : undefined}
      title={label}
      className={cn(
        'focus-ring relative inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors',
        isActive(pathname, href) ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-elevated hover:text-fg',
      )}
    >
      <Icon size={18} />
      {!!count && (
        <span className="num absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/80">
      <div className="container flex h-14 items-center gap-3 xl:gap-5">
        <Logo />
        <SearchBox index={index} className="hidden max-w-[300px] sm:block" />
        <nav aria-label="주요 메뉴" className="hidden flex-1 items-center gap-0.5 xl:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(pathname, n.href) ? 'page' : undefined}
              className={cn(
                'focus-ring relative whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                isActive(pathname, n.href) ? 'text-fg after:absolute after:inset-x-2.5 after:-bottom-[11px] after:h-0.5 after:rounded after:bg-primary' : 'text-muted hover:text-fg',
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-0.5 xl:ml-0">
          {iconLink('/wishlist', '위시리스트', Heart, hydrated ? state.wishlist.length : 0)}
          {iconLink('/alerts', '알림', Bell, unread)}
          {iconLink('/mypage', '마이페이지', User)}
          <button
            type="button"
            onClick={() => setSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            title={theme === 'dark' ? '라이트 모드' : '다크 모드'}
            className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-fg"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </div>
      {/* 태블릿·모바일: 가로 스크롤 메뉴 */}
      <nav aria-label="주요 메뉴" className="border-t border-border xl:hidden">
        <div className="container flex gap-1 overflow-x-auto py-1.5 scrollbar-none">
          {NAV.map((n) => {
            const Icon = n.icon;
            const on = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium',
                  on ? 'bg-primary-soft text-primary' : 'text-muted hover:text-fg',
                )}
              >
                <Icon size={15} />
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
