'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { GameSummary, SaleEventView, StoreId } from '@/lib/types';
import { useApp } from '@/components/providers/AppStore';
import { addDays, formatRange, fromDay, toDay, weekday, ymd } from '@/lib/date';
import { STORES } from '@/lib/stores';
import { Button } from '@/components/ui/button';
import { Checkbox, Select } from '@/components/ui/inputs';
import { ComingSoon } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { useDataMode, useStoreOrder } from '@/components/providers/ModeProvider';

type Kind = 'platform' | 'publisher' | 'detected' | 'game' | 'anniversary' | 'release' | 'dlc';

interface Item {
  id: string;
  kind: Kind;
  label: string;
  start: string;
  end: string;
  predicted: boolean;
  status?: SaleEventView['status'];
  stores: StoreId[];
  gameId?: string;
  href?: string;
  note?: string;
}

const KIND_LABEL: Record<Kind, string> = {
  platform: '공식 할인 행사',
  publisher: '퍼블리셔 할인 행사',
  detected: '감지된 실제 할인',
  game: '게임별 예상 할인 시점',
  anniversary: '게임 출시 기념일',
  release: '신작 출시',
  dlc: 'DLC 출시',
};

const KIND_STYLE: Record<Kind, { solid: string; dashed: string; dot: string }> = {
  platform: { solid: 'bg-info-soft text-info border-info/60', dashed: 'border-dashed border-info text-info', dot: 'bg-info' },
  publisher: { solid: 'bg-warning-soft text-warning border-warning/60', dashed: 'border-dashed border-warning text-warning', dot: 'bg-warning' },
  detected: { solid: 'bg-success-soft text-success border-success/60', dashed: 'border-dashed border-success text-success', dot: 'bg-success' },
  game: { solid: 'bg-primary-soft text-primary border-primary/60', dashed: 'border-dashed border-primary text-primary', dot: 'bg-primary' },
  anniversary: { solid: 'bg-elevated text-fg border-border', dashed: '', dot: 'bg-fg' },
  release: { solid: 'bg-success-soft text-success border-success/60', dashed: '', dot: 'bg-success' },
  dlc: { solid: 'bg-danger-soft text-danger border-danger/50', dashed: '', dot: 'bg-danger' },
};

export function CalendarClient({
  events,
  games,
  releases,
  today,
}: {
  events: SaleEventView[];
  games: GameSummary[];
  releases: { gameId: string; title: string; date: string; kind: 'release' | 'dlc'; name: string }[];
  today: string;
}) {
  const storeOrder = useStoreOrder();
  const { state, hydrated } = useApp();
  const [ym, setYm] = useState<[number, number]>([Number(today.slice(0, 4)), Number(today.slice(5, 7))]);
  const [kinds, setKinds] = useState<Kind[]>(['platform', 'publisher', 'detected', 'game', 'anniversary', 'release', 'dlc']);
  const live = useDataMode().mode === 'live';
  const [stores, setStores] = useState<StoreId[]>([]);
  const [wishOnly, setWishOnly] = useState(false);
  const [gameId, setGameId] = useState('');

  const [y, m] = ym;
  const first = ymd(y, m, 1);
  const last = (m === 12 ? ymd(y + 1, 1, 1) : ymd(y, m + 1, 1)) - 1;
  const gridStart = first - weekday(first);
  const gridEnd = last + (6 - weekday(last));

  const focusGames = useMemo(() => {
    if (gameId) return games.filter((g) => g.id === gameId);
    if (wishOnly && hydrated) return games.filter((g) => state.wishlist.some((w) => w.id === g.id));
    return null;
  }, [gameId, wishOnly, hydrated, games, state.wishlist]);

  const items = useMemo(() => {
    const out: Item[] = [];
    const gset = focusGames ? new Set(focusGames.map((g) => g.id)) : null;
    const focusStores = focusGames ? new Set(focusGames.flatMap((g) => g.stores)) : null;
    const focusPubs = focusGames ? new Set(focusGames.map((g) => g.publisher)) : null;
    for (const e of events) {
      if (e.kind === 'detected') {
        const gid = e.seriesId.replace('detected-', '');
        if (gset && !gset.has(gid)) continue;
        out.push({ id: e.id, kind: 'detected', label: e.name, start: e.start, end: e.end, predicted: false, status: e.status, stores: e.stores, gameId: gid, href: `/game/${gid}`, note: e.status === 'ongoing' ? '진행 중 (종료일 미제공)' : '종료 시각은 수집 주기 기준 추정' });
        continue;
      }
      if (e.kind === 'publisher') {
        if (focusPubs && !focusPubs.has(e.publisher!)) continue;
      } else if (focusStores && !e.stores.some((s) => focusStores.has(s))) continue;
      out.push({ id: e.id, kind: e.kind === 'publisher' ? 'publisher' : 'platform', label: e.name.replace(' (예측)', ''), start: e.start, end: e.end, predicted: e.status === 'predicted', status: e.status, stores: e.stores, note: e.uncertaintyDays ? `±${e.uncertaintyDays}일` : undefined });
    }
    // 게임별 예상 할인: 특정 게임/위시리스트 선택 시 개별 표시, 전체 보기에서는 같은 기간끼리 묶어 표시
    const groups = new Map<string, { start: string; end: string; label: string; titles: string[] }>();
    for (const g of games) {
      if (gset && !gset.has(g.id)) continue;
      const seen = new Set<string>();
      for (const h of g.horizons) {
        if (!h.bestWindow || seen.has(h.bestWindow.start)) continue;
        seen.add(h.bestWindow.start);
        if (gset) {
          out.push({ id: `pred-${g.id}-${h.bestWindow.start}`, kind: 'game', label: `${g.title} 할인 예상`, start: h.bestWindow.start, end: h.bestWindow.end, predicted: true, stores: g.stores, gameId: g.id, href: `/game/${g.id}`, note: `${h.bestWindow.label} · 확률 ${Math.round(h.bestWindow.prob * 100)}%` });
        } else {
          const key = `${h.bestWindow.start}|${h.bestWindow.end}|${h.bestWindow.label}`;
          if (!groups.has(key)) groups.set(key, { start: h.bestWindow.start, end: h.bestWindow.end, label: h.bestWindow.label, titles: [] });
          groups.get(key)!.titles.push(g.title);
        }
      }
    }
    for (const [key, gr] of groups) {
      out.push({ id: `predgrp-${key}`, kind: 'game', label: `${gr.titles.length}개 게임 할인 예상`, start: gr.start, end: gr.end, predicted: true, stores: [], href: '/predict', note: `${gr.label} · ${gr.titles.slice(0, 4).join(', ')}${gr.titles.length > 4 ? ` 외 ${gr.titles.length - 4}개` : ''}` });
    }
    for (const g of games) {
      if (gset && !gset.has(g.id)) continue;
      const ann = `${y}-${g.releaseDate.slice(5)}`;
      const n = y - Number(g.releaseDate.slice(0, 4));
      if (n > 0 && ann.slice(5, 7) === String(m).padStart(2, '0')) {
        out.push({ id: `ann-${g.id}-${y}`, kind: 'anniversary', label: `${g.title} 출시 ${n}주년`, start: ann, end: ann, predicted: false, stores: g.stores, gameId: g.id, href: `/game/${g.id}` });
      }
    }
    for (const r of releases) {
      if (gset && !gset.has(r.gameId)) continue;
      out.push({ id: `${r.kind}-${r.gameId}-${r.name}`, kind: r.kind, label: r.kind === 'release' ? `${r.title} 출시` : `${r.title}: ${r.name}`, start: r.date, end: r.date, predicted: false, stores: [], gameId: r.gameId, href: `/game/${r.gameId}` });
    }
    return out.filter((i) => kinds.includes(i.kind) && (stores.length === 0 || i.stores.length === 0 || i.stores.some((s) => stores.includes(s))));
  }, [events, games, releases, focusGames, kinds, stores, y, m]);

  const ORDER: Record<Kind, number> = { platform: 0, publisher: 1, detected: 2, release: 3, dlc: 4, anniversary: 5, game: 6 };
  const inRange = (i: Item, d: number) => toDay(i.start) <= d && toDay(i.end) >= d;
  const monthItems = items.filter((i) => toDay(i.end) >= first && toDay(i.start) <= last).sort((a, b) => a.start.localeCompare(b.start) || ORDER[a.kind] - ORDER[b.kind]);
  const days: number[] = [];
  for (let d = gridStart; d <= gridEnd; d++) days.push(d);
  const todayN = toDay(today);
  const shift = (delta: number) => setYm(([yy, mm]) => {
    const t = mm + delta;
    return t < 1 ? [yy - 1, 12] : t > 12 ? [yy + 1, 1] : [yy, t];
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[260px_1fr]">
      <aside className="space-y-4">
        <div className="card space-y-3 p-4">
          <p className="font-semibold">표시 항목</p>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <Checkbox
              key={k}
              className="flex text-sm"
              checked={kinds.includes(k)}
              onChange={(v) => setKinds((l) => (v ? [...l, k] : l.filter((x) => x !== k)))}
              label={
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn('h-2.5 w-2.5 rounded-sm', KIND_STYLE[k].dot)} />
                  {KIND_LABEL[k]}
                </span>
              }
            />
          ))}
        </div>
        <div className="card space-y-3 p-4">
          <p className="font-semibold">관심 게임</p>
          <Checkbox checked={wishOnly} onChange={(v) => { setWishOnly(v); if (v) setGameId(''); }} label={`위시리스트 게임만 (${hydrated ? state.wishlist.length : 0})`} />
          <Select aria-label="특정 게임" value={gameId} onChange={(e) => { setGameId(e.target.value); if (e.target.value) setWishOnly(false); }}>
            <option value="">모든 게임</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
          <p className="text-[11px] text-subtle">관심 게임을 고르면 해당 게임의 판매처 행사·퍼블리셔 행사만 표시합니다.</p>
        </div>
        {storeOrder.length > 1 && (
          <div className="card p-4">
            <p className="mb-2 font-semibold">플랫폼</p>
            <div className="flex flex-wrap gap-1.5">
              {storeOrder.map((s) => {
                const on = stores.includes(s);
                return (
                  <button key={s} type="button" aria-pressed={on} onClick={() => setStores((l) => (on ? l.filter((x) => x !== s) : [...l, s]))} className={cn('focus-ring rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted')}>
                    {STORES[s].name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="card space-y-2 p-4 text-xs text-muted">
          <p className="font-semibold text-fg">범례</p>
          <p className="flex items-center gap-2"><span className="h-3 w-6 rounded border border-info/60 bg-info-soft" /> 확정·진행 중인 일정 (실선)</p>
          <p className="flex items-center gap-2"><span className="h-3 w-6 rounded border border-dashed border-primary" /> 예측 일정 (점선)</p>
          <p>{live ? '공식 일정은 운영자가 공지 URL과 함께 등록한 것만 표시합니다. \'감지된 실제 할인\'은 수집기가 확인한 할인입니다.' : '데모 모드의 확정 일정도 가상 시나리오입니다.'}</p>
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="icon" aria-label="이전 달" onClick={() => shift(-1)}>
            <ChevronLeft size={18} />
          </Button>
          <h2 className="num min-w-[130px] text-center text-xl font-bold" aria-live="polite">
            {y}년 {m}월
          </h2>
          <Button variant="secondary" size="icon" aria-label="다음 달" onClick={() => shift(1)}>
            <ChevronRight size={18} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setYm([Number(today.slice(0, 4)), Number(today.slice(5, 7))])}>
            오늘
          </Button>
          <span className="ml-auto text-sm text-muted">이번 달 {monthItems.length}건</span>
        </div>

        <div className="card hidden overflow-hidden md:block">
          <div className="grid grid-cols-7 border-b border-border text-center text-xs text-muted">
            {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => (
              <div key={d} className={cn('py-2', i === 0 && 'text-danger', i === 6 && 'text-info')}>
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const inMonth = d >= first && d <= last;
              const list = items.filter((i) => inRange(i, d)).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.start.localeCompare(b.start));
              const iso = fromDay(d);
              return (
                <div key={d} className={cn('min-h-[112px] border-b border-r border-border/60 p-1.5', !inMonth && 'bg-bg/50 opacity-50', d === todayN && 'bg-primary-soft/30')}>
                  <div className={cn('num mb-1 text-xs', d === todayN ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary font-bold text-white' : 'text-muted')}>{Number(iso.slice(8))}</div>
                  <ul className="space-y-0.5">
                    {list.slice(0, 4).map((i) => {
                      const showLabel = iso === i.start || weekday(d) === 0 || d === first;
                      const st = KIND_STYLE[i.kind];
                      return (
                        <li key={i.id} title={`${i.label} (${formatRange(i.start, i.end)})${i.predicted ? ' · 예측' : ''}${i.note ? ` · ${i.note}` : ''}`}>
                          {i.href ? (
                            <Link href={i.href} className={cn('block truncate rounded border px-1 text-[10px] leading-4', i.predicted ? st.dashed : st.solid)}>
                              {showLabel ? i.label : ' '}
                            </Link>
                          ) : (
                            <span className={cn('block truncate rounded border px-1 text-[10px] leading-4', i.predicted ? st.dashed : st.solid)}>{showLabel ? i.label : ' '}</span>
                          )}
                        </li>
                      );
                    })}
                    {list.length > 4 && <li className="text-[10px] text-muted">+{list.length - 4}건</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-4">
          <p className="mb-3 font-semibold">{m}월 일정 목록</p>
          {monthItems.length === 0 ? (
            <p className="text-sm text-muted">선택한 조건에 맞는 일정이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-border">
              {monthItems.map((i) => {
                const st = KIND_STYLE[i.kind];
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="num w-28 shrink-0 text-xs text-muted">{formatRange(i.start, i.end).replace(/~ (\d+\/\d+)$/, i.start === i.end ? '' : '~ $1')}</span>
                    <span className={cn('rounded border px-1.5 py-0.5 text-[10px] font-semibold', i.predicted ? st.dashed : st.solid)}>{KIND_LABEL[i.kind]}</span>
                    {i.href ? (
                      <Link href={i.href} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary">{i.label}</Link>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{i.label}</span>
                    )}
                    <span className="text-xs text-muted">
                      {i.predicted ? `예측${i.note ? ` · ${i.note}` : ''}` : i.status === 'ongoing' ? '진행 중' : i.status === 'ended' ? '종료' : i.status === 'confirmed' ? '확정' : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {toDay(addDays(today, 0)) <= last && <ComingSoon title="향후 신작·DLC 출시 일정" description="공식 발표 일정 데이터 연동 후 제공합니다. 현재는 추적 중인 게임의 과거 출시·DLC 일정만 표시합니다." />}
      </div>
    </div>
  );
}
