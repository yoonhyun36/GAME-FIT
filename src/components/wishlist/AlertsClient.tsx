'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, CheckCheck, RefreshCw, Sparkles } from 'lucide-react';
import { useApp, type AlertPrefs } from '@/components/providers/AppStore';
import { ALERT_LABEL, buildNotifications, type AlertSource, type AlertType } from '@/lib/alerts';
import { krw } from '@/lib/format';
import { Button, LinkButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/inputs';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';

export function AlertsClient({ sources, today }: { sources: AlertSource[]; today: string }) {
  const { state, hydrated, update, patchWish, setSettings } = useApp();
  const [filter, setFilter] = useState<'all' | 'unread' | 'price' | 'prediction'>('all');
  const byId = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const notes = useMemo(() => (hydrated ? buildNotifications(state.wishlist, sources, state.snapshots, today) : []), [hydrated, state.wishlist, sources, state.snapshots, today]);

  if (!hydrated) return <Skeleton className="h-96" aria-busy="true" />;
  if (state.wishlist.length === 0) {
    return (
      <EmptyState
        icon={<BellOff size={20} />}
        title="알림을 받을 게임이 없습니다"
        description="위시리스트에 게임을 추가하면 가격 하락, 희망 가격 도달, 역대 최저가, 할인 종료 임박, 추가 할인 예측 알림을 받을 수 있습니다."
        action={<LinkButton href="/explore">게임 찾아보기</LinkButton>}
      />
    );
  }
  const unread = notes.filter((n) => !state.readNotifications.includes(n.key));
  const shown = notes.filter((n) => (filter === 'unread' ? !state.readNotifications.includes(n.key) : filter === 'price' ? !n.isPrediction : filter === 'prediction' ? n.isPrediction : true));
  const markAll = () => update((s) => ({ ...s, readNotifications: [...new Set([...s.readNotifications, ...notes.map((n) => n.key)])].slice(-500) }));
  const refreshSnapshots = () =>
    update((s) => ({
      ...s,
      snapshots: Object.fromEntries(s.wishlist.filter((w) => byId.has(w.id)).map((w) => [w.id, { rec: byId.get(w.id)!.rec, min30: byId.get(w.id)!.min30, at: today }])),
    }));

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            ariaLabel="알림 필터"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `전체 ${notes.length}` },
              { value: 'unread', label: `읽지 않음 ${unread.length}` },
              { value: 'price', label: '가격 알림' },
              { value: 'prediction', label: '예측 알림' },
            ]}
          />
          <Button size="sm" variant="secondary" className="ml-auto" onClick={markAll} disabled={!unread.length}>
            <CheckCheck size={14} /> 모두 읽음
          </Button>
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={<Bell size={20} />} title="표시할 알림이 없습니다" description="조건을 만족하는 가격 변화가 생기면 이곳에 표시됩니다." />
        ) : (
          <ul className="space-y-2">
            {shown.map((n) => {
              const read = state.readNotifications.includes(n.key);
              return (
                <li key={n.key} className={cn('card flex items-start gap-3 p-4', !read && 'border-primary/50')}>
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', n.isPrediction ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success')}>
                    {n.isPrediction ? <Sparkles size={15} /> : <Bell size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', n.isPrediction ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success')}>
                        {ALERT_LABEL[n.type as AlertType]}
                        {n.isPrediction && ' · 예측'}
                      </span>
                      {!read && <span className="h-2 w-2 rounded-full bg-primary" aria-label="읽지 않음" />}
                    </div>
                    <Link href={`/game/${n.gameId}`} className="mt-1 block font-semibold hover:text-primary">
                      {n.title}
                    </Link>
                    <p className="text-sm text-muted">{n.message}</p>
                  </div>
                  {!read && (
                    <Button size="sm" variant="ghost" onClick={() => update((s) => ({ ...s, readNotifications: [...s.readNotifications, n.key] }))}>
                      읽음
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className="space-y-4">
        <div className="card p-4">
          <p className="font-semibold">알림 수신 방법</p>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li className="flex items-center justify-between">
              웹 알림 (이 사이트)
              <Switch label="웹 알림" checked={state.settings.channels.web} onChange={(v) => setSettings({ channels: { ...state.settings.channels, web: v } })} />
            </li>
            <li className="flex items-center justify-between text-muted">
              <span>이메일 <span className="ml-1 rounded bg-elevated px-1.5 py-0.5 text-[10px]">준비 중</span></span>
              <Switch label="이메일 알림 (준비 중)" checked={false} onChange={() => undefined} disabled />
            </li>
            <li className="flex items-center justify-between text-muted">
              <span>모바일 푸시 <span className="ml-1 rounded bg-elevated px-1.5 py-0.5 text-[10px]">준비 중</span></span>
              <Switch label="푸시 알림 (준비 중)" checked={false} onChange={() => undefined} disabled />
            </li>
          </ul>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">게임별 알림 설정</p>
            <Button size="sm" variant="ghost" onClick={refreshSnapshots} title="현재 예측을 새 기준으로 저장">
              <RefreshCw size={13} /> 예측 기준 갱신
            </Button>
          </div>
          <ul className="mt-3 space-y-3">
            {state.wishlist.filter((w) => byId.has(w.id)).map((w) => {
              const s = byId.get(w.id)!;
              return (
                <li key={w.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/game/${w.id}`} className="truncate text-sm font-medium hover:text-primary">{s.title}</Link>
                    <span className="num text-xs text-muted">{krw(s.currentPrice)}{w.targetPrice ? ` · 희망 ${krw(w.targetPrice)}` : ''}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    {(Object.keys(ALERT_LABEL) as (keyof AlertPrefs)[]).map((k) => (
                      <label key={k} className="flex items-center justify-between gap-2 text-xs">
                        <span className={cn(k === 'targetReached' && !w.targetPrice && 'text-subtle')}>{ALERT_LABEL[k]}</span>
                        <Switch label={`${s.title} ${ALERT_LABEL[k]}`} checked={w.alerts[k]} onChange={(v) => patchWish(w.id, { alerts: { ...w.alerts, [k]: v } })} />
                      </label>
                    ))}
                  </div>
                  {!w.targetPrice && <p className="mt-1.5 text-[11px] text-subtle">희망 가격은 위시리스트 또는 게임 상세에서 설정하세요.</p>}
                </li>
              );
            })}
          </ul>
        </div>
      </aside>
    </div>
  );
}
