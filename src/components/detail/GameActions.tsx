'use client';

import { useState } from 'react';
import { Bell, BellRing, ThumbsUp, Timer } from 'lucide-react';
import { DEFAULT_ALERTS, useApp, type AlertPrefs } from '@/components/providers/AppStore';
import { ALERT_LABEL } from '@/lib/alerts';
import { Switch } from '@/components/ui/inputs';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export function AlertButton({ id, price }: { id: string; price: number }) {
  const { state, hydrated, isWished, toggleWish, patchWish } = useApp();
  const [open, setOpen] = useState(false);
  const wish = state.wishlist.find((w) => w.id === id);
  const prefs: AlertPrefs = wish?.alerts ?? DEFAULT_ALERTS;
  const active = hydrated && !!wish && Object.values(prefs).some(Boolean);
  const set = (k: keyof AlertPrefs, v: boolean) => {
    if (!isWished(id)) toggleWish(id, price);
    setTimeout(() => patchWish(id, { alerts: { ...prefs, [k]: v } }), 0);
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          'focus-ring inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium',
          active ? 'border-primary/50 bg-primary-soft text-primary' : 'border-border bg-elevated hover:bg-elevated/70',
        )}
      >
        {active ? <BellRing size={16} /> : <Bell size={16} />}
        가격 알림 설정
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-border bg-card p-4 shadow-2xl sm:left-auto sm:right-0">
          <p className="font-semibold">알림 조건</p>
          {!wish && <p className="mt-1 text-xs text-muted">알림을 켜면 위시리스트에 자동으로 추가됩니다.</p>}
          <ul className="mt-3 space-y-2.5">
            {(Object.keys(ALERT_LABEL) as (keyof AlertPrefs)[]).map((k) => (
              <li key={k} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {ALERT_LABEL[k]}
                  {(k === 'morePredicted' || k === 'predictionChanged') && <span className="ml-1 text-[10px] text-primary">예측</span>}
                </span>
                <Switch label={ALERT_LABEL[k]} checked={!!wish && prefs[k]} onChange={(v) => set(k, v)} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-subtle">웹 알림(알림 페이지)만 제공됩니다. 이메일·푸시 알림은 준비 중입니다.</p>
          <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => setOpen(false)}>
            닫기
          </Button>
        </div>
      )}
    </div>
  );
}

export function VoteWidget({ id, seed }: { id: string; seed: { buyNow: number; wait: number } }) {
  const { state, update, hydrated } = useApp();
  const mine = hydrated ? state.votes[id] : undefined;
  const buy = seed.buyNow + (mine === 'buy' ? 1 : 0);
  const wait = seed.wait + (mine === 'wait' ? 1 : 0);
  const total = Math.max(1, buy + wait);
  const vote = (v: 'buy' | 'wait') =>
    update((s) => {
      const votes = { ...s.votes };
      if (votes[id] === v) delete votes[id];
      else votes[id] = v;
      return { ...s, votes };
    });
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => vote('buy')} aria-pressed={mine === 'buy'} className={cn('focus-ring flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-semibold', mine === 'buy' ? 'border-success bg-success-soft text-success' : 'border-border hover:bg-elevated')}>
          <ThumbsUp size={16} /> 지금 구매
        </button>
        <button type="button" onClick={() => vote('wait')} aria-pressed={mine === 'wait'} className={cn('focus-ring flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-semibold', mine === 'wait' ? 'border-warning bg-warning-soft text-warning' : 'border-border hover:bg-elevated')}>
          <Timer size={16} /> 할인 대기
        </button>
      </div>
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-elevated">
        <div className="bg-success" style={{ width: `${(buy / total) * 100}%` }} />
        <div className="bg-warning" style={{ width: `${(wait / total) * 100}%` }} />
      </div>
      <div className="num mt-1.5 flex justify-between text-xs text-muted">
        <span>지금 구매 {Math.round((buy / total) * 100)}% ({buy})</span>
        <span>대기 {Math.round((wait / total) * 100)}% ({wait})</span>
      </div>
      <p className="mt-2 text-[11px] text-subtle">이용자 의견이며 AI 예측과 무관합니다. {seed.buyNow + seed.wait > 0 ? '기존 투표 수는 데모 데이터입니다.' : '내 투표만 이 브라우저에 저장됩니다 (전체 집계는 준비 중).'} 금전적 보상·베팅 기능은 없습니다.</p>
    </div>
  );
}
