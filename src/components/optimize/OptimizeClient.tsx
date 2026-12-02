'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, PauseCircle, Plus, ShoppingCart, Trash2, Wallet } from 'lucide-react';
import type { GameSummary, HorizonPrediction, StoreId } from '@/lib/types';
import { useApp, type OptimizerState } from '@/components/providers/AppStore';
import { optimizePlan, type PlanItem } from '@/lib/optimizer';
import { krw, prob } from '@/lib/format';
import { formatKDate, formatRange } from '@/lib/date';
import { STORES } from '@/lib/stores';
import { useStoreOrder } from '@/components/providers/ModeProvider';
import { Tabs, Segmented } from '@/components/ui/segmented';
import { Field, Input, Select, Switch } from '@/components/ui/inputs';
import { Button, LinkButton } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { StatTile } from '@/components/ui/section';
import { DataTag } from '@/components/game/DataTag';
import { FriendGroup } from './FriendGroup';
import { cn } from '@/lib/cn';

const PRIORITY_LABEL: Record<number, string> = { 5: '최우선', 4: '높음', 3: '보통', 2: '낮음', 1: '여유' };

/** 선호 판매처 기준 현재가 + 예측 보정 (선호 판매처의 가격 차이가 유지된다고 가정) */
function preferredView(g: GameSummary, stores: StoreId[]) {
  const pref = stores.length ? g.storePrices.filter((p) => stores.includes(p.store)) : g.storePrices;
  if (!pref.length) return { price: g.currentPrice, store: g.currentStore, horizons: g.horizons, fallback: true };
  const best = pref.reduce((a, b) => (b.price < a.price ? b : a));
  const gap = best.price - g.currentPrice;
  const horizons: HorizonPrediction[] = g.horizons.map((h) => {
    const expectedMin = Math.min(best.price, h.expectedMin + gap);
    return { ...h, expectedMin, expectedSavings: best.price - expectedMin };
  });
  return { price: best.price, store: best.store, horizons, fallback: false };
}

export function OptimizeClient({ games, today }: { games: GameSummary[]; today: string }) {
  const [tab, setTab] = useState<'plan' | 'friends'>('plan');
  return (
    <div>
      <Tabs
        className="mb-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'plan', label: '예산 기반 구매 계획' },
          { value: 'friends', label: '친구 그룹 구매 비교' },
        ]}
      />
      {tab === 'plan' ? <PlanTab games={games} today={today} /> : <FriendGroup games={games} />}
    </div>
  );
}

function PlanTab({ games, today }: { games: GameSummary[]; today: string }) {
  const storeOrder = useStoreOrder();
  const { state, hydrated, update } = useApp();
  const opt = state.optimizer;
  const set = (patch: Partial<OptimizerState>) => update((s) => ({ ...s, optimizer: { ...s.optimizer, ...patch } }));
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const wishIds = state.wishlist.map((w) => w.id).filter((id) => byId.has(id));
  const pool = [...new Set([...wishIds, ...opt.selected])];
  const selected = opt.selected.filter((id) => byId.has(id));
  const [adding, setAdding] = useState('');

  const plan = useMemo(() => {
    const list = selected.map((id) => {
      const g = byId.get(id)!;
      const pv = preferredView(g, opt.stores);
      return { id, title: g.title, currentPrice: pv.price, priority: opt.priorities[id] ?? 3, horizons: pv.horizons, predictionAvailable: g.predictionAvailable };
    });
    return optimizePlan({ games: list, budget: opt.budget, horizonDays: opt.horizon, conservative: opt.conservative, today });
  }, [selected, byId, opt, today]);

  if (!hydrated) {
    return (
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]" aria-busy="true">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const toggle = (id: string) => set({ selected: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] });
  const now = plan.items.filter((i) => i.action === 'buy_now');
  const wait = plan.items.filter((i) => i.action === 'wait');
  const skip = plan.items.filter((i) => i.action === 'skip');

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <aside className="space-y-4">
        <div className="card p-4">
          <p className="mb-1 font-semibold">1. 구매할 게임 선택</p>
          <p className="mb-3 text-xs text-muted">위시리스트의 게임 중 이번에 살 게임을 고르고 우선순위를 정하세요.</p>
          {pool.length === 0 ? (
            <EmptyState
              className="py-6"
              title="위시리스트가 비어 있습니다"
              description="게임을 위시리스트에 담거나 아래에서 바로 추가하세요."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <LinkButton href="/explore" size="sm">게임 탐색</LinkButton>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const ids = [...games].sort((a, b) => b.popularity - a.popularity).slice(0, 6).map((g) => g.id);
                      set({ selected: ids, priorities: Object.fromEntries(ids.map((id, i) => [id, 5 - Math.min(4, i)])) });
                    }}
                  >
                    예시 게임 6개로 체험
                  </Button>
                </div>
              }
            />
          ) : (
            <ul className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {pool.map((id) => {
                const g = byId.get(id)!;
                const on = selected.includes(id);
                return (
                  <li key={id} className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-2', on ? 'border-primary/50 bg-primary-soft/30' : 'border-border')}>
                    <input type="checkbox" checked={on} onChange={() => toggle(id)} aria-label={`${g.title} 선택`} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{g.title}</p>
                      <p className="num text-[11px] text-muted">
                        {krw(preferredView(g, opt.stores).price)}
                        {!wishIds.includes(id) && ' · 직접 추가'}
                      </p>
                    </div>
                    <Select
                      aria-label={`${g.title} 우선순위`}
                      disabled={!on}
                      className="h-8 w-[86px] px-2 text-xs"
                      value={opt.priorities[id] ?? 3}
                      onChange={(e) => set({ priorities: { ...opt.priorities, [id]: Number(e.target.value) } })}
                    >
                      {[5, 4, 3, 2, 1].map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </option>
                      ))}
                    </Select>
                    {!wishIds.includes(id) && (
                      <button type="button" aria-label="목록에서 제거" className="text-subtle hover:text-danger" onClick={() => set({ selected: selected.filter((x) => x !== id) })}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 flex gap-2">
            <Select aria-label="게임 직접 추가" className="h-9 text-xs" value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">다른 게임 직접 추가…</option>
              {games.filter((g) => !pool.includes(g.id)).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
            <Button size="sm" variant="secondary" disabled={!adding} onClick={() => { set({ selected: [...selected, adding] }); setAdding(''); }}>
              <Plus size={14} /> 추가
            </Button>
          </div>
        </div>

        <div className="card space-y-4 p-4">
          <p className="font-semibold">2. 조건 입력</p>
          <Field label={`전체 구매 예산: ${krw(opt.budget)}`}>
            <div className="flex items-center gap-2">
              <input type="range" min={0} max={500000} step={5000} value={opt.budget} onChange={(e) => set({ budget: Number(e.target.value) })} className="flex-1" aria-label="전체 구매 예산 슬라이더" />
              <Input inputMode="numeric" className="h-9 w-28 text-right" value={opt.budget} onChange={(e) => set({ budget: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} aria-label="전체 구매 예산 (원)" />
            </div>
          </Field>
          <Field label="구매 희망 기간 (최대 대기)">
            <Segmented size="sm" ariaLabel="구매 희망 기간" value={opt.horizon} onChange={(v) => set({ horizon: v })} options={[7, 30, 60, 90].map((d) => ({ value: d, label: `${d}일` }))} />
          </Field>
          {storeOrder.length > 1 && (
            <div>
              <p className="label mb-2">선호 판매처 (미선택 시 전체 공식 판매처)</p>
              <div className="flex flex-wrap gap-1.5">
                {storeOrder.map((s) => {
                  const on = opt.stores.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ stores: on ? opt.stores.filter((x) => x !== s) : [...opt.stores, s] })}
                      className={cn('focus-ring rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted')}
                    >
                      {STORES[s].name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">보수적 예산 계산</p>
              <p className="text-xs text-muted">대기 게임도 할인이 안 될 경우의 현재가로 예산을 잡습니다.</p>
            </div>
            <Switch label="보수적 예산 계산" checked={opt.conservative} onChange={(v) => set({ conservative: v })} />
          </div>
        </div>
      </aside>

      <section className="min-w-0 space-y-5" aria-live="polite">
        {selected.length === 0 ? (
          <EmptyState icon={<Wallet size={20} />} title="구매할 게임을 선택하세요" description="왼쪽에서 게임을 고르면 예산 안에서 지금 살 게임과 기다릴 게임을 계산합니다." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <StatTile label="지금 모두 구매 시 총비용" value={krw(plan.totalNow)} sub={`${selected.length}개 게임 · 현재 최저가`} />
              <StatTile label={<span className="text-primary">✦ 추천 계획 예상 총비용</span>} value={krw(plan.planCost)} tone="primary" sub={`할인 실패 시 최대 ${krw(plan.planWorstCase)}`} />
              <StatTile label={<span className="text-primary">✦ 예상 절약 금액</span>} value={krw(plan.savings).replace('무료', '₩0')} tone="success" sub="계획 대상 게임 기준" />
              <StatTile
                label="예산 사용"
                value={`${Math.round((plan.budgetUsed / Math.max(1, plan.budget)) * 100)}%`}
                tone={plan.budgetUsed > plan.budget ? 'danger' : 'default'}
                sub={`${krw(plan.budgetUsed)} / ${krw(plan.budget)}${plan.skippedCount ? ` · ${plan.skippedCount}개 보류` : ''}`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <DataTag kind="sim" /> 예산 내에서 우선순위 가중치 합이 최대가 되는 조합을 계산했습니다 (동점이면 총비용이 낮은 조합). 예측은 실제 가격을 보장하지 않습니다.
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <PlanList byId={byId} title="지금 구매할 게임" icon={<ShoppingCart size={16} className="text-success" />} items={now} empty="지금 사는 것이 유리한 게임이 없습니다." />
              <PlanList byId={byId} title="추가 할인을 기다릴 게임" icon={<CalendarClock size={16} className="text-warning" />} items={wait} empty="기다릴 만한 게임이 없거나, 가격 이력이 부족해 대기 효과를 추정하지 않았습니다." />
            </div>
            {skip.length > 0 && <PlanList byId={byId} title="예산 초과로 보류" icon={<PauseCircle size={16} className="text-subtle" />} items={skip} empty="" muted />}

            <div className="card p-5">
              <p className="font-semibold">월별 구매 계획</p>
              <p className="mb-4 text-xs text-muted">예상 구매 시점 기준 · 마이페이지 월 예산 {krw(state.settings.monthlyBudget)} 대비</p>
              {plan.months.length === 0 ? (
                <p className="text-sm text-muted">계획된 구매가 없습니다.</p>
              ) : (
                <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {plan.months.map((m) => {
                    const over = m.total > state.settings.monthlyBudget;
                    return (
                      <li key={m.month} className="rounded-lg border border-border p-3">
                        <div className="flex items-baseline justify-between">
                          <span className="font-bold">
                            {Number(m.month.slice(0, 4))}년 {Number(m.month.slice(5))}월
                          </span>
                          <span className={cn('num text-sm font-semibold', over ? 'text-danger' : 'text-fg')}>{krw(m.total)}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div className={cn('h-full rounded-full', over ? 'bg-danger' : 'bg-primary')} style={{ width: `${Math.min(100, (m.total / Math.max(1, state.settings.monthlyBudget)) * 100)}%` }} />
                        </div>
                        {over && <p className="mt-1 text-[11px] text-danger">월 예산 초과</p>}
                        <ul className="mt-2 space-y-1.5">
                          {m.items.map((i) => (
                            <li key={i.id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate">
                                <span className={cn('mr-1 inline-block h-1.5 w-1.5 rounded-full', i.action === 'wait' ? 'bg-warning' : 'bg-success')} />
                                {i.title}
                              </span>
                              <span className="num shrink-0 text-muted">{formatKDate(i.expectedDate, { year: false })}</span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function PlanList({ title, icon, items, empty, muted, byId }: { title: string; icon: React.ReactNode; items: PlanItem[]; empty: string; muted?: boolean; byId: Map<string, GameSummary> }) {
  return (
    <div className={cn('card p-4', muted && 'opacity-80')}>
      <p className="mb-3 flex items-center gap-2 font-semibold">
        {icon} {title} <span className="text-sm font-normal text-muted">{items.length}</span>
      </p>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/game/${i.id}`} className="truncate font-medium hover:text-primary">
                  {i.title}
                </Link>
                <span className="shrink-0 rounded bg-elevated px-1.5 py-0.5 text-[10px] text-muted">{PRIORITY_LABEL[i.priority]}</span>
              </div>
              <div className="num mt-1 flex flex-wrap items-baseline gap-x-2 text-sm">
                {i.action === 'wait' ? (
                  <>
                    <span className="text-subtle line-through">{krw(i.currentPrice)}</span>
                    <b className="text-primary">✦ {krw(i.plannedPrice)}</b>
                    <span className="text-xs text-success">-{krw(i.savings)} 예상</span>
                  </>
                ) : (
                  <b>{krw(i.currentPrice)}</b>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                {i.action === 'wait' && i.window ? `예상 구매 시점 ${formatRange(i.window.start, i.window.end)} (${i.window.label}) · ` : i.action === 'buy_now' ? '예상 구매 시점: 지금 · ' : ''}
                {i.reason}
                {i.action !== 'skip' && byId.get(i.id)?.predictionAvailable && ` · 하락 확률 ${prob(i.probCheaper)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
