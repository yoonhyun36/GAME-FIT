'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Heart, Link2, Trash2 } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { DEFAULT_ALERTS, useApp } from '@/components/providers/AppStore';
import { horizonFor } from '@/lib/recommend';
import { krw } from '@/lib/format';
import { formatRange } from '@/lib/date';
import { Button, LinkButton } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/inputs';
import { Segmented } from '@/components/ui/segmented';
import { ComingSoon, EmptyState, Skeleton } from '@/components/ui/states';
import { StatTile } from '@/components/ui/section';
import { GameCover } from '@/components/game/GameCover';
import { DiscountBadge } from '@/components/game/Price';
import { RecBadge } from '@/components/game/RecBadge';
import { DataTag } from '@/components/game/DataTag';
import { cn } from '@/lib/cn';

const STEAM_DEMO_IDS = ['baldurs-gate-3', 'hollow-knight-silksong', 'monster-hunter-wilds', 'ghost-of-tsushima', 'lies-of-p'];

export function WishlistClient({ games, today }: { games: GameSummary[]; today: string }) {
  const { state, hydrated, update, toggleWish, patchWish } = useApp();
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const [h, setH] = useState(30);
  const [adding, setAdding] = useState('');
  const [imported, setImported] = useState<number | null>(null);
  useEffect(() => {
    if (hydrated && [7, 30, 60, 90].includes(state.settings.maxWait)) setH(state.settings.maxWait);
  }, [hydrated, state.settings.maxWait]);
  // 예측 변경 알림을 위한 기준 스냅샷 (최초 1회)
  useEffect(() => {
    if (!hydrated) return;
    const missing = state.wishlist.filter((w) => !state.snapshots[w.id] && byId.has(w.id));
    if (!missing.length) return;
    update((s) => ({
      ...s,
      snapshots: {
        ...s.snapshots,
        ...Object.fromEntries(missing.map((w) => {
          const g = byId.get(w.id)!;
          return [w.id, { rec: g.recommendation.status, min30: horizonFor(g.horizons, 30).expectedMin, at: today }];
        })),
      },
    }));
  }, [hydrated, state.wishlist, state.snapshots, byId, update, today]);

  if (!hydrated) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-24" />
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
      </div>
    );
  }

  const items = state.wishlist.filter((w) => byId.has(w.id)).map((w) => ({ w, g: byId.get(w.id)!, p: horizonFor(byId.get(w.id)!.horizons, h) }));
  const sumNow = items.reduce((a, x) => a + x.g.currentPrice, 0);
  const sumPred = items.reduce((a, x) => a + x.p.expectedMin, 0);
  const reached = items.filter((x) => x.w.targetPrice && x.g.currentPrice <= x.w.targetPrice).length;

  const importDemo = () => {
    let n = 0;
    update((s) => {
      const list = [...s.wishlist];
      for (const id of STEAM_DEMO_IDS) {
        if (list.some((w) => w.id === id) || !byId.has(id)) continue;
        list.push({ id, addedAt: today, addedPrice: byId.get(id)!.currentPrice, alerts: { ...DEFAULT_ALERTS }, source: 'steam-demo' });
        n++;
      }
      return { ...s, wishlist: list };
    });
    setImported(n);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <p className="mb-2 font-semibold">게임 직접 등록</p>
          <div className="flex gap-2">
            <Select aria-label="추가할 게임" value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">게임 선택…</option>
              {games.filter((g) => !state.wishlist.some((w) => w.id === g.id)).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} · {krw(g.currentPrice)}
                </option>
              ))}
            </Select>
            <Button disabled={!adding} onClick={() => { toggleWish(adding, byId.get(adding)!.currentPrice); setAdding(''); }}>
              <Heart size={15} /> 추가
            </Button>
          </div>
        </div>
        <div className="card p-4">
          <p className="mb-1 flex items-center gap-1.5 font-semibold">
            <Link2 size={15} /> Steam 위시리스트 연동
          </p>
          <div className="flex gap-2">
            <Input disabled placeholder="Steam 프로필 URL (준비 중)" aria-label="Steam 프로필 URL" className="h-9" />
            <Button size="sm" variant="secondary" onClick={importDemo} title="실제 Steam 계정과 연결되지 않습니다">
              <Download size={14} /> 데모 연동
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-subtle">
            <b className="text-warning">데모 연동</b>은 실제 Steam 계정에 접속하지 않고 미리 정한 예시 게임 5개를 추가합니다. 실제 연동은 준비 중입니다.
          </p>
          {imported !== null && <p className="mt-1 text-xs text-success">데모 예시 게임 {imported}개를 추가했습니다.</p>}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Heart size={20} />}
          title="위시리스트가 비어 있습니다"
          description="관심 있는 게임을 담으면 예상 최저가와 구매 시점을 한눈에 비교하고 가격 알림을 받을 수 있습니다."
          action={<LinkButton href="/explore">게임 둘러보기</LinkButton>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="위시리스트" value={`${items.length}개`} />
            <StatTile label="현재 최저가 합계" value={krw(sumNow)} />
            <StatTile label={<span className="text-primary">✦ {h}일 예상 최저가 합계</span>} value={krw(sumPred)} tone="primary" sub={`예상 절약 ${krw(sumNow - sumPred).replace('무료', '₩0')} (예상치)`} />
            <StatTile label="희망 가격 도달" value={`${reached}개`} tone={reached ? 'success' : 'default'} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">예측 기간</span>
            <Segmented size="sm" ariaLabel="예측 기간" value={h} onChange={setH} options={[7, 30, 60, 90].map((d) => ({ value: d, label: `${d}일` }))} />
            <DataTag kind="sim" />
          </div>
          <div className="card overflow-x-auto">
            <table className="table-base min-w-[1040px]">
              <thead>
                <tr>
                  <th>게임</th>
                  <th className="text-right">현재 최저가</th>
                  <th className="text-right">역대 최저가</th>
                  <th className="text-right">향후 예상 최저가</th>
                  <th>예상 할인 기간</th>
                  <th>희망 구매 가격</th>
                  <th>구매 시점 추천</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map(({ w, g, p }) => {
                  const reach = w.targetPrice && g.currentPrice <= w.targetPrice;
                  return (
                    <tr key={w.id}>
                      <td>
                        <Link href={`/game/${g.id}`} className="flex items-center gap-2 hover:text-primary">
                          <span className="w-16 shrink-0">
                            <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
                          </span>
                          <span className="min-w-0">
                            <span className="block max-w-[200px] truncate font-medium">{g.title}</span>
                            <span className="text-[11px] text-subtle">
                              {w.source === 'steam-demo' ? '데모 연동으로 추가' : `${w.addedAt} 추가`} · 추가 시 {krw(w.addedPrice)}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="num text-right">
                        <span className="flex items-center justify-end gap-1.5">
                          <DiscountBadge pct={g.currentDiscount} className="text-[10px]" />
                          <b>{krw(g.currentPrice)}</b>
                        </span>
                      </td>
                      <td className="num text-right text-muted">{g.priceStatus === 'ok' ? krw(g.atlPrice) : '—'}</td>
                      <td className="num text-right">
                        {g.predictionAvailable ? (
                          <>
                            <b className="text-primary">✦ {krw(p.expectedMin)}</b>
                            <span className="block text-[11px] text-subtle">{h}일 · 하락 확률 {Math.round(p.probCheaper * 100)}%</span>
                          </>
                        ) : (
                          <span className="text-xs text-muted">예측 보류<span className="block text-[11px] text-subtle">이력 {g.historyDays}일</span></span>
                        )}
                      </td>
                      <td className="num text-xs">{p.bestWindow ? <>{formatRange(p.bestWindow.start, p.bestWindow.end)}<span className="block text-[11px] text-subtle">{p.bestWindow.label}</span></> : <span className="text-subtle">예상되는 할인 없음</span>}</td>
                      <td>
                        <Input
                          inputMode="numeric"
                          className={cn('h-8 w-28 text-right text-sm', reach && 'border-success text-success')}
                          placeholder="미설정"
                          aria-label={`${g.title} 희망 구매 가격`}
                          value={w.targetPrice ?? ''}
                          onChange={(e) => {
                            const v = Number(e.target.value.replace(/[^0-9]/g, ''));
                            patchWish(w.id, { targetPrice: v || undefined });
                          }}
                        />
                        {reach && <span className="mt-0.5 block text-[11px] text-success">도달!</span>}
                      </td>
                      <td>
                        <RecBadge status={g.recommendation.status} />
                      </td>
                      <td>
                        <Button variant="ghost" size="icon" aria-label={`${g.title} 삭제`} onClick={() => toggleWish(w.id, 0)}>
                          <Trash2 size={15} />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-subtle">위시리스트·희망 가격은 이 브라우저에 저장됩니다 (새로고침 후에도 유지). 구매 시점 추천은 30일 기준입니다.</p>
        </>
      )}
      <ComingSoon title="Steam 게임 라이브러리 연동" description="보유 게임을 자동으로 가져와 중복 구매를 막는 기능은 준비 중입니다. 지금은 마이페이지에서 보유 게임을 직접 등록할 수 있습니다." />
    </div>
  );
}
