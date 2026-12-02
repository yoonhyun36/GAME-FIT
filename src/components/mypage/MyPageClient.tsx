'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Library, Loader2, Moon, Receipt, Settings2, Sun, Trash2 } from 'lucide-react';
import type { GameSummary, StoreId } from '@/lib/types';
import { useApp, type Purchase } from '@/components/providers/AppStore';
import { horizonFor } from '@/lib/recommend';
import { axisWon, krw } from '@/lib/format';
import { STORES, STORE_ORDER } from '@/lib/stores';
import { useStoreOrder } from '@/components/providers/ModeProvider';
import { useChartColors } from '@/lib/chart';
import { Button, LinkButton } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/inputs';
import { Segmented } from '@/components/ui/segmented';
import { ComingSoon, Skeleton } from '@/components/ui/states';
import { StatTile } from '@/components/ui/section';
import { cn } from '@/lib/cn';

export function MyPageClient({ games, today, genres }: { games: GameSummary[]; today: string; genres: string[] }) {
  const storeOrder = useStoreOrder();
  const { state, hydrated, update, setSettings, reset } = useApp();
  const c = useChartColors();
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const [form, setForm] = useState({ gameId: '', store: 'steam' as StoreId, date: today, price: '' });
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [ownedAdd, setOwnedAdd] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const months = useMemo(() => {
    const out: { month: string; spent: number }[] = [];
    const [y, m] = today.split('-').map(Number);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1 - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      out.push({ month: key, spent: state.purchases.filter((p) => p.date.startsWith(key)).reduce((a, p) => a + p.price, 0) });
    }
    return out;
  }, [state.purchases, today]);

  if (!hydrated) return <div className="space-y-3" aria-busy="true"><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;

  const s = state.settings;
  const confirmed = state.purchases.filter((p) => p.referencePrice !== null).reduce((a, p) => a + Math.max(0, (p.referencePrice ?? 0) - p.price), 0);
  const expected = state.wishlist.reduce((a, w) => {
    const g = byId.get(w.id);
    return g ? a + horizonFor(g.horizons, s.maxWait || 30).expectedSavings : a;
  }, 0);
  const thisMonth = months[months.length - 1].spent;

  const addPurchase = async () => {
    const price = Number(form.price.replace(/[^0-9]/g, ''));
    if (!form.gameId || !price || !form.date) return setMsg({ tone: 'err', text: '게임, 날짜, 결제 금액을 입력하세요.' });
    if (form.date > today) return setMsg({ tone: 'err', text: '미래 날짜는 입력할 수 없습니다.' });
    setSubmitting(true);
    setMsg(null);
    let ref: { basePrice: number; bestPrice: number | null; inRange: boolean } | null = null;
    try {
      const r = await fetch(`/api/games/${form.gameId}/price?date=${form.date}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      ref = (await r.json()).data;
    } catch {
      ref = null;
    }
    const p: Purchase = {
      id: `b${Date.now()}`, gameId: form.gameId, date: form.date, store: form.store, price,
      referencePrice: ref?.inRange ? ref.basePrice : null,
      bestPriceOnDate: ref?.inRange ? ref.bestPrice : null,
    };
    update((st) => ({ ...st, purchases: [p, ...st.purchases], owned: st.owned.includes(form.gameId) ? st.owned : [...st.owned, form.gameId] }));
    setSubmitting(false);
    setForm((f) => ({ ...f, price: '' }));
    setMsg(
      ref === null
        ? { tone: 'warn', text: '가격 기준을 불러오지 못해 비교 기준 없이 저장했습니다 (확정 절약액 미표시).' }
        : ref.inRange
          ? { tone: 'ok', text: '저장했습니다. 구매일 가격 기록으로 비교 기준을 확인했습니다.' }
          : { tone: 'warn', text: '구매일이 가격 추적 기간 밖이라 비교 기준 없이 저장했습니다.' },
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="위시리스트" value={`${state.wishlist.length}개`} />
        <StatTile label="보유 게임" value={`${state.owned.length}개`} />
        <StatTile label="이번 달 구매 금액" value={krw(thisMonth).replace('무료', '₩0')} sub={`월 예산 ${krw(s.monthlyBudget)}`} tone={thisMonth > s.monthlyBudget ? 'danger' : 'default'} />
        <StatTile label="확정 절약액" value={krw(confirmed).replace('무료', '₩0')} tone="success" sub="구매 기록 중 구매일 가격 기록으로 비교 기준이 확인된 건만" />
        <StatTile label={<span className="text-primary">✦ 예상 절약액</span>} value={krw(expected).replace('무료', '₩0')} tone="primary" sub={`위시리스트를 최대 ${s.maxWait || 30}일 기다릴 때 (예상)`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card space-y-4 p-5">
          <p className="flex items-center gap-2 font-semibold"><Settings2 size={16} /> 설정</p>
          <Field label="화면 테마">
            <Segmented
              value={s.theme}
              onChange={(v) => setSettings({ theme: v })}
              ariaLabel="화면 테마"
              options={[
                { value: 'dark', label: <span className="inline-flex items-center gap-1"><Moon size={13} /> 다크 모드</span> },
                { value: 'light', label: <span className="inline-flex items-center gap-1"><Sun size={13} /> 라이트 모드</span> },
              ]}
            />
          </Field>
          <Field label="최대 구매 대기 기간" hint="게임 상세·위시리스트의 기본 추천 기준 기간으로 사용됩니다.">
            <Segmented value={s.maxWait} onChange={(v) => setSettings({ maxWait: v })} ariaLabel="최대 구매 대기 기간" options={[0, 7, 30, 60, 90].map((d) => ({ value: d, label: d === 0 ? '기다리지 않음' : `${d}일` }))} />
          </Field>
          <Field label="월별 게임 구매 예산 (₩)">
            <Input inputMode="numeric" value={s.monthlyBudget} onChange={(e) => setSettings({ monthlyBudget: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} />
          </Field>
          <div>
            <p className="label mb-2">선호 장르</p>
            <div className="flex flex-wrap gap-1.5">
              {genres.map((g) => {
                const on = s.preferredGenres.includes(g);
                return (
                  <button key={g} type="button" aria-pressed={on} onClick={() => setSettings({ preferredGenres: on ? s.preferredGenres.filter((x) => x !== g) : [...s.preferredGenres, g] })} className={cn('focus-ring rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted')}>
                    {g}
                  </button>
                );
              })}
            </div>
          </div>
          {storeOrder.length > 1 && (
            <div>
              <p className="label mb-2">선호 판매처</p>
              <div className="flex flex-wrap gap-1.5">
                {storeOrder.map((st) => {
                  const on = s.preferredStores.includes(st);
                  return (
                    <button key={st} type="button" aria-pressed={on} onClick={() => { setSettings({ preferredStores: on ? s.preferredStores.filter((x) => x !== st) : [...s.preferredStores, st] }); update((x) => ({ ...x, optimizer: { ...x.optimizer, stores: on ? x.optimizer.stores.filter((y) => y !== st) : [...new Set([...x.optimizer.stores, st])] } })); }} className={cn('focus-ring rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted')}>
                      {STORES[st].name}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-subtle">구매 최적화의 선호 판매처에도 반영됩니다.</p>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
            <span>알림 설정 · 웹 알림 {s.channels.web ? '켜짐' : '꺼짐'}</span>
            <LinkButton href="/alerts" size="sm" variant="secondary">알림 설정 열기</LinkButton>
          </div>
        </section>

        <section className="card p-5">
          <p className="font-semibold">월별 게임 구매 금액</p>
          <p className="mb-3 text-xs text-muted">최근 6개월 · 점선: 월 예산</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="month" stroke={c.axis} fontSize={11} tickFormatter={(m) => `${Number(m.slice(5))}월`} tickLine={false} />
                <YAxis stroke={c.axis} fontSize={11} width={48} tickFormatter={axisWon} tickLine={false} axisLine={false} domain={[0, (max: number) => Math.max(max, s.monthlyBudget) * 1.1]} />
                <ReferenceLine y={s.monthlyBudget} stroke={c.warning} strokeDasharray="4 3" />
                <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={({ active, payload }) => (active && payload?.length ? <div className="rounded-lg border px-3 py-2 text-xs" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}><p className="font-semibold">{payload[0].payload.month}</p><p className="num">구매 {krw(payload[0].payload.spent).replace('무료', '₩0')}</p><p className="num">예산 {krw(s.monthlyBudget)}</p></div> : null)} />
                <Bar dataKey="spent" fill={c.primary} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {state.purchases.length === 0 && <p className="mt-2 text-sm text-muted">구매 기록을 추가하면 월별 구매 금액이 표시됩니다.</p>}
        </section>
      </div>

      <section className="card p-5">
        <p className="mb-3 flex items-center gap-2 font-semibold"><Receipt size={16} /> 구매 기록</p>
        <form className="grid gap-2 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); addPurchase(); }}>
          <Select aria-label="게임" value={form.gameId} onChange={(e) => { const g = byId.get(e.target.value); setForm((f) => ({ ...f, gameId: e.target.value, store: g?.stores[0] ?? 'steam' })); }}>
            <option value="">게임 선택…</option>
            {games.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </Select>
          <Select aria-label="판매처" value={form.store} onChange={(e) => setForm((f) => ({ ...f, store: e.target.value as StoreId }))}>
            {(byId.get(form.gameId)?.stores ?? STORE_ORDER).map((st) => <option key={st} value={st}>{STORES[st].name}</option>)}
          </Select>
          <Input type="date" aria-label="구매일" max={today} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          <Input inputMode="numeric" aria-label="결제 금액" placeholder="결제 금액 (₩)" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />
          <Button type="submit" disabled={submitting}>{submitting ? <><Loader2 size={14} className="animate-spin" /> 확인 중</> : '추가'}</Button>
        </form>
        {msg && <p role="status" className={cn('mt-2 text-xs', msg.tone === 'ok' ? 'text-success' : msg.tone === 'warn' ? 'text-warning' : 'text-danger')}>{msg.text}</p>}
        {state.purchases.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="table-base min-w-[760px]">
              <thead>
                <tr>
                  <th>게임</th>
                  <th>구매일</th>
                  <th>판매처</th>
                  <th className="text-right">결제 금액</th>
                  <th className="text-right">구매일 정상가</th>
                  <th className="text-right">당일 공식 최저가</th>
                  <th className="text-right">절약액</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{byId.get(p.gameId)?.title ?? p.gameId}</td>
                    <td className="num">{p.date}</td>
                    <td>{STORES[p.store].name}</td>
                    <td className="num text-right">{krw(p.price)}</td>
                    <td className="num text-right text-muted">{p.referencePrice ? krw(p.referencePrice) : '—'}</td>
                    <td className="num text-right text-muted">{p.bestPriceOnDate ? krw(p.bestPriceOnDate) : '—'}</td>
                    <td className="num text-right">
                      {p.referencePrice !== null ? (
                        <span className="text-success">확정 {krw(Math.max(0, p.referencePrice - p.price)).replace('무료', '₩0')}</span>
                      ) : (
                        <span className="text-xs text-subtle">비교 기준 없음</span>
                      )}
                    </td>
                    <td>
                      <Button variant="ghost" size="icon" aria-label="구매 기록 삭제" onClick={() => update((st) => ({ ...st, purchases: st.purchases.filter((x) => x.id !== p.id) }))}>
                        <Trash2 size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-subtle">확정 절약액 = 구매일의 정상가 − 결제 금액. 구매일 가격 기록이 확인된 경우에만 확정으로 표시합니다 (실데이터 모드: 수집 시작 이후 날짜만 확인 가능).</p>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <p className="mb-3 flex items-center gap-2 font-semibold"><Library size={16} /> 보유 게임 목록</p>
          <div className="flex gap-2">
            <Select aria-label="보유 게임 추가" value={ownedAdd} onChange={(e) => setOwnedAdd(e.target.value)}>
              <option value="">보유 게임 추가…</option>
              {games.filter((g) => !state.owned.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </Select>
            <Button variant="secondary" disabled={!ownedAdd} onClick={() => { update((st) => ({ ...st, owned: [...st.owned, ownedAdd] })); setOwnedAdd(''); }}>추가</Button>
          </div>
          {state.owned.length === 0 ? (
            <p className="mt-3 text-sm text-muted">등록된 보유 게임이 없습니다.</p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {state.owned.map((id) => (
                <li key={id} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs">
                  <Link href={`/game/${id}`} className="hover:text-primary">{byId.get(id)?.title ?? id}</Link>
                  <button type="button" aria-label="보유 게임 삭제" className="text-subtle hover:text-danger" onClick={() => update((st) => ({ ...st, owned: st.owned.filter((x) => x !== id) }))}>✕</button>
                </li>
              ))}
            </ul>
          )}
          {state.owned.some((id) => state.wishlist.some((w) => w.id === id)) && <p className="mt-2 text-xs text-warning">위시리스트에 이미 보유한 게임이 있습니다. 중복 구매에 주의하세요.</p>}
          <ComingSoon className="mt-3" title="Steam 라이브러리 자동 연동" />
        </section>
        <section className="card p-5">
          <p className="mb-3 font-semibold">위시리스트 요약</p>
          {state.wishlist.length === 0 ? (
            <p className="text-sm text-muted">위시리스트가 비어 있습니다.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {state.wishlist.slice(0, 6).map((w) => {
                const g = byId.get(w.id);
                if (!g) return null;
                const h = horizonFor(g.horizons, s.maxWait || 30);
                return (
                  <li key={w.id} className="flex items-center justify-between gap-2">
                    <Link href={`/game/${w.id}`} className="truncate hover:text-primary">{g.title}</Link>
                    <span className="num shrink-0 text-xs text-muted">{krw(g.currentPrice)} → <span className="text-primary">✦ {krw(h.expectedMin)}</span></span>
                  </li>
                );
              })}
            </ul>
          )}
          <LinkButton href="/wishlist" size="sm" variant="secondary" className="mt-3">위시리스트 전체 보기</LinkButton>
          <div className="mt-6 border-t border-border pt-4">
            <p className="text-sm font-medium">로컬 데이터 초기화</p>
            <p className="text-xs text-muted">이 브라우저에 저장된 위시리스트·설정·기록을 모두 삭제합니다.</p>
            {confirmReset ? (
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="danger" onClick={() => { reset(); setConfirmReset(false); }}>정말 삭제</Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>취소</Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setConfirmReset(true)}>초기화</Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
