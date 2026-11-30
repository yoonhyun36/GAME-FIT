'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import type { GameSummary, KoreanSupport, StoreId, StorePrice } from '@/lib/types';
import { STORES, STORE_ORDER } from '@/lib/stores';
import { krw } from '@/lib/format';
import { matchScore } from '@/lib/search';
import { Input } from '@/components/ui/inputs';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { StoreComparison } from '@/components/detail/StoreComparison';
import { GameCover } from '@/components/game/GameCover';
import { DataTag } from '@/components/game/DataTag';
import { cn } from '@/lib/cn';

type Sort = 'price' | 'discount' | 'name' | 'gap';
interface StoresPayload {
  id: string;
  title: string;
  titleEn: string;
  steamAppId?: number;
  koreanSupport: KoreanSupport;
  basePrice: number;
  currentPrice: number;
  atlPrice: number;
  min30: number;
  min90: number;
  storePrices: StorePrice[];
  otherEditions: StorePrice[];
}

export function CompareClient({ games, initialId }: { games: GameSummary[]; initialId?: string }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('price');
  const [selected, setSelected] = useState<string | undefined>(initialId);
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'error' | 'done'; data?: StoresPayload; error?: string }>({ status: 'idle' });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!selected) return;
    const ctrl = new AbortController();
    setState({ status: 'loading' });
    window.history.replaceState(null, '', `/compare?game=${selected}`);
    fetch(`/api/games/${selected}/stores`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => setState({ status: 'done', data: j.data }))
      .catch((e) => {
        if (e.name !== 'AbortError') setState({ status: 'error', error: String(e.message ?? e) });
      });
    return () => ctrl.abort();
  }, [selected, retry]);

  const columns = STORE_ORDER.filter((s) => games.some((g) => g.stores.includes(s)));
  const rows = useMemo(() => {
    const list = games.filter((g) => !q || matchScore(q, g) > 0);
    const gap = (g: GameSummary) => g.currentPrice - g.atlPrice;
    list.sort((a, b) =>
      sort === 'price' ? a.currentPrice - b.currentPrice : sort === 'discount' ? b.currentDiscount - a.currentDiscount : sort === 'gap' ? gap(a) - gap(b) : a.title.localeCompare(b.title, 'ko'),
    );
    return list;
  }, [games, q, sort]);

  return (
    <div className="space-y-6">
      {selected && (
        <section className="card p-5" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">
              {state.data?.title ?? games.find((g) => g.id === selected)?.title} · 판매처별 상세 비교 <DataTag kind="demo" />
            </h2>
            <div className="flex gap-2">
              <Link href={`/game/${selected}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-elevated">
                가격 예측 보기 <ArrowRight size={14} />
              </Link>
              <Button variant="ghost" size="icon" aria-label="닫기" onClick={() => { setSelected(undefined); setState({ status: 'idle' }); window.history.replaceState(null, '', '/compare'); }}>
                <X size={18} />
              </Button>
            </div>
          </div>
          {state.status === 'loading' && (
            <div className="space-y-2" aria-busy="true">
              <Skeleton className="h-8 w-80" />
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
            </div>
          )}
          {state.status === 'error' && (
            <ErrorState description={`판매처 가격을 불러오지 못했습니다. (${state.error})`} action={<Button onClick={() => setRetry((r) => r + 1)}>다시 시도</Button>} />
          )}
          {state.status === 'done' && state.data && (
            <>
              <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  ['정상 가격', state.data.basePrice],
                  ['현재 최저가', state.data.currentPrice],
                  ['역대 최저가', state.data.atlPrice],
                  ['최근 30일 최저가', state.data.min30],
                  ['최근 90일 최저가', state.data.min90],
                ].map(([l, v]) => (
                  <div key={l as string} className="rounded-lg border border-border p-3">
                    <dt className="text-[11px] text-muted">{l}</dt>
                    <dd className="num mt-1 font-bold">{krw(v as number)}</dd>
                  </div>
                ))}
              </dl>
              <StoreComparison prices={state.data.storePrices} otherEditions={state.data.otherEditions} title={state.data.titleEn} steamAppId={state.data.steamAppId} korean={state.data.koreanSupport} />
            </>
          )}
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Input className="h-9 max-w-xs" placeholder="게임명으로 필터" value={q} onChange={(e) => setQ(e.target.value)} aria-label="게임명 필터" />
          <Segmented
            size="sm"
            ariaLabel="정렬"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'price', label: '최저가 낮은 순' },
              { value: 'discount', label: '할인율 높은 순' },
              { value: 'gap', label: '역대 최저가 근접 순' },
              { value: 'name', label: '이름순' },
            ]}
          />
          <span className="ml-auto text-xs text-muted">행을 선택하면 판매처별 구매 조건까지 비교합니다</span>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="일치하는 게임이 없습니다" action={<Button variant="secondary" onClick={() => setQ('')}>검색어 지우기</Button>} />
        ) : (
          <div className="card overflow-x-auto">
            <table className="table-base min-w-[1100px]">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card">게임 (일반판 기준)</th>
                  <th className="text-right">현재 최저가</th>
                  {columns.map((s) => (
                    <th key={s} className="text-right">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full" style={{ background: STORES[s].color }} />
                        {STORES[s].name}
                      </span>
                      <span className="block text-[10px] font-normal text-subtle">{STORES[s].type === 'authorized_reseller' ? '공인 키' : '공식'}</span>
                    </th>
                  ))}
                  <th className="text-right">역대 최저가</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => {
                  const map = new Map(g.storePrices.map((p) => [p.store, p]));
                  return (
                    <tr
                      key={g.id}
                      onClick={() => setSelected(g.id)}
                      className={cn('cursor-pointer', selected === g.id && 'bg-primary-soft/50')}
                      aria-selected={selected === g.id}
                    >
                      <td className="sticky left-0 z-10 bg-card">
                        <button type="button" className="focus-ring flex items-center gap-2 rounded text-left" onClick={() => setSelected(g.id)}>
                          <span className="w-14 shrink-0">
                            <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
                          </span>
                          <span className="max-w-[180px] truncate font-medium">{g.title}</span>
                        </button>
                      </td>
                      <td className="num text-right">
                        <b className={cn(g.currentDiscount > 0 && 'text-success')}>{krw(g.currentPrice)}</b>
                        <span className="block text-[10px] text-subtle">{STORES[g.currentStore].name}</span>
                      </td>
                      {columns.map((s: StoreId) => {
                        const p = map.get(s);
                        if (!p) return <td key={s} className="text-right text-subtle">—</td>;
                        const best = p.price === g.currentPrice;
                        return (
                          <td key={s} className={cn('num text-right', best && 'font-bold text-success')}>
                            {krw(p.price)}
                            {p.discount > 0 && <span className="block text-[10px] font-normal text-muted">-{p.discount}%</span>}
                          </td>
                        );
                      })}
                      <td className="num text-right text-muted">{krw(g.atlPrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
