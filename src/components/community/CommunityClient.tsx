'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Flag, MessageSquarePlus, Sparkles, ThumbsUp, User } from 'lucide-react';
import type { GameSummary, StoreId } from '@/lib/types';
import { useApp, type CommunityPost } from '@/components/providers/AppStore';
import { horizonFor } from '@/lib/recommend';
import { krw } from '@/lib/format';
import { addDays } from '@/lib/date';
import { STORES } from '@/lib/stores';
import { Tabs } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/inputs';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { VoteWidget } from '@/components/detail/GameActions';
import { DataTag } from '@/components/game/DataTag';
import { useDataMode } from '@/components/providers/ModeProvider';
import { cn } from '@/lib/cn';

type Tab = 'deal' | 'opinion' | 'vote' | 'predict' | 'compare' | 'report' | 'review';
interface SeedPost {
  id: string;
  type: 'deal' | 'opinion' | 'review';
  gameId: string;
  title: string;
  body: string;
  createdAt: string;
  author: string;
  likes: number;
  origin: 'demo' | 'system';
}
interface Resolved {
  id: string;
  title: string;
  cutoff: string;
  until: string;
  priceAtCutoff: number;
  aiPredicted: number;
  aiRange: [number, number];
  userMedian: number | null;
  userCount: number;
  actual: number;
  aiError: number;
  userError: number | null;
}

export function CommunityClient({
  games,
  seedPosts,
  seedVotes,
  seedPredictions,
  resolved,
  today,
  initialTab,
  initialGame,
}: {
  games: GameSummary[];
  seedPosts: SeedPost[];
  seedVotes: Record<string, { buyNow: number; wait: number }>;
  seedPredictions: Record<string, number[]>;
  resolved: Resolved[];
  today: string;
  initialTab: Tab;
  initialGame?: string;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const live = useDataMode().mode === 'live';
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  return (
    <div>
      <div className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted">
        <b className="text-fg">이용 원칙</b> · <span className="text-primary">✦ AI 예측</span>과 <span className="text-fg">👤 이용자 의견</span>은 항상 구분해 표시합니다. 금전적 베팅·보상·사행성 기능은 없습니다.
        {live ? (
          <>할인 정보 탭의 &lsquo;자동 수집 정보&rsquo;는 GAME FIT 수집기가 Steam 한국 스토어에서 확인한 실제 할인입니다. 가상 이용자 글·투표는 표시하지 않으며, 내가 작성한 글은 이 브라우저에만 저장됩니다 (서버 공유 기능은 준비 중).</>
        ) : (
          <>기존 게시글·투표 수·예상 가격은 <b className="text-warning">데모 데이터</b>이며, 내가 작성한 글은 이 브라우저에만 저장됩니다.</>
        )}
      </div>
      <Tabs<Tab>
        className="mb-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'deal', label: '할인 정보 공유' },
          { value: 'opinion', label: '구매 의견' },
          { value: 'vote', label: '지금 구매 vs 대기' },
          { value: 'predict', label: '이용자 예상 가격' },
          { value: 'compare', label: 'AI vs 이용자 예측' },
          { value: 'report', label: '가격 정보 신고' },
          { value: 'review', label: '할인 후기' },
        ]}
      />
      {(tab === 'deal' || tab === 'opinion' || tab === 'review') && <Posts type={tab} seed={seedPosts.filter((p) => p.type === tab)} games={games} byId={byId} today={today} />}
      {tab === 'vote' && <Votes games={games} seedVotes={seedVotes} />}
      {tab === 'predict' && <UserPredictions games={games} byId={byId} seed={seedPredictions} today={today} initialGame={initialGame} />}
      {tab === 'compare' && <Compare rows={resolved} />}
      {tab === 'report' && <Report games={games} byId={byId} today={today} />}
    </div>
  );
}

const TYPE_LABEL = { deal: '할인 정보', opinion: '구매 의견', review: '할인 후기' } as const;

function Posts({ type, seed, games, byId, today }: { type: 'deal' | 'opinion' | 'review'; seed: SeedPost[]; games: GameSummary[]; byId: Map<string, GameSummary>; today: string }) {
  const { state, hydrated, update } = useApp();
  const [gameId, setGameId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState('');
  const mine = hydrated ? state.posts.filter((p) => p.type === type) : [];
  const submit = () => {
    if (title.trim().length < 2) return setErr('제목을 2자 이상 입력하세요.');
    if (body.trim().length < 5) return setErr('내용을 5자 이상 입력하세요.');
    const post: CommunityPost = { id: `p${Date.now()}`, type, gameId: gameId || undefined, title: title.trim(), body: body.trim(), createdAt: today };
    update((s) => ({ ...s, posts: [post, ...s.posts] }));
    setTitle('');
    setBody('');
    setErr('');
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <ul className="space-y-3">
        {!hydrated && <Skeleton className="h-24" />}
        {[...mine.map((p) => ({ ...p, author: '나 (이 브라우저)', likes: 0, origin: 'mine' as const })), ...seed].map((p) => {
          const g = p.gameId ? byId.get(p.gameId) : undefined;
          return (
            <li key={p.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1"><User size={12} /> {p.author}</span>
                <span>· {p.origin === 'system' ? '자동 수집 정보 (이용자 의견 아님)' : '이용자 의견'}</span>
                {p.origin === 'demo' ? (
                  <DataTag kind="demo" label="데모 게시글" />
                ) : p.origin === 'system' ? (
                  <DataTag kind="demo" liveLabel="실데이터 · Steam KR" />
                ) : (
                  <span className="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] text-primary">내 글</span>
                )}
                <span className="ml-auto">{p.createdAt}</span>
              </div>
              <p className="mt-2 font-semibold">{p.title}</p>
              <p className="mt-1 text-sm text-muted">{p.body}</p>
              <div className="mt-2 flex items-center gap-3 text-xs">
                {g && <Link href={`/game/${g.id}`} className="rounded bg-elevated px-2 py-0.5 hover:text-primary">{g.title} · 현재 {krw(g.currentPrice)}</Link>}
                <span className="inline-flex items-center gap-1 text-muted"><ThumbsUp size={12} /> {p.likes}</span>
              </div>
            </li>
          );
        })}
        {hydrated && mine.length === 0 && seed.length === 0 && <EmptyState title="아직 글이 없습니다" description="첫 글을 작성해 보세요. (서버 공유 기능 준비 중 — 지금은 이 브라우저에만 저장)" />}
      </ul>
      <form className="card h-fit space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="flex items-center gap-2 font-semibold"><MessageSquarePlus size={16} /> {TYPE_LABEL[type]} 작성</p>
        <Field label="관련 게임 (선택)">
          <Select value={gameId} onChange={(e) => setGameId(e.target.value)}>
            <option value="">선택 안 함</option>
            {games.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </Select>
        </Field>
        <Field label="제목"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></Field>
        <Field label="내용"><Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} /></Field>
        {err && <p role="alert" className="text-xs text-danger">{err}</p>}
        <Button type="submit" className="w-full">등록</Button>
        <p className="text-[11px] text-subtle">서버에 전송되지 않고 이 브라우저에만 저장됩니다 (게시판 서버 저장은 준비 중).</p>
      </form>
    </div>
  );
}

function Votes({ games, seedVotes }: { games: GameSummary[]; seedVotes: Record<string, { buyNow: number; wait: number }> }) {
  const list = [...games].sort((a, b) => b.popularity - a.popularity).slice(0, 12);
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {list.map((g) => (
        <div key={g.id} className="card p-4">
          <div className="mb-3 flex items-start justify-between gap-2">
            <Link href={`/game/${g.id}`} className="font-semibold hover:text-primary">{g.title}</Link>
            <span className="num text-sm">{krw(g.currentPrice)}</span>
          </div>
          <p className="mb-3 flex items-center gap-1.5 rounded-md bg-primary-soft/50 px-2 py-1.5 text-xs text-primary">
            <Sparkles size={12} /> AI 예측: {g.recommendation.label}
            {g.predictionAvailable && ` · 30일 예상 ${krw(horizonFor(g.horizons, 30).expectedMin)}`}
          </p>
          <VoteWidget id={g.id} seed={seedVotes[g.id] ?? { buyNow: 1, wait: 1 }} />
        </div>
      ))}
    </div>
  );
}

function UserPredictions({ games, byId, seed, today, initialGame }: { games: GameSummary[]; byId: Map<string, GameSummary>; seed: Record<string, number[]>; today: string; initialGame?: string }) {
  const { state, hydrated, update } = useApp();
  const [gameId, setGameId] = useState(initialGame && byId.has(initialGame) ? initialGame : games[0].id);
  const [price, setPrice] = useState('');
  const [days, setDays] = useState(30);
  const [err, setErr] = useState('');
  const g = byId.get(gameId)!;
  const ai = horizonFor(g.horizons, days);
  const mine = hydrated ? state.userPredictions.filter((p) => p.gameId === gameId) : [];
  const all = [...(seed[gameId] ?? []), ...mine.map((m) => m.price)].sort((a, b) => a - b);
  const median = all.length ? all[Math.floor(all.length / 2)] : null;
  const submit = () => {
    const v = Number(price.replace(/[^0-9]/g, ''));
    if (!v) return setErr('예상 가격을 입력하세요.');
    if (v > g.basePrice) return setErr('정상가보다 높은 가격은 등록할 수 없습니다.');
    update((s) => ({ ...s, userPredictions: [...s.userPredictions, { id: `u${Date.now()}`, gameId, price: v, byDate: addDays(today, days), createdAt: today }] }));
    setPrice('');
    setErr('');
  };
  const max = g.basePrice;
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <form className="card h-fit space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="font-semibold">내 예상 할인 가격 등록</p>
        <Field label="게임">
          <Select value={gameId} onChange={(e) => setGameId(e.target.value)}>
            {games.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </Select>
        </Field>
        <Field label="예상 기간">
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 60, 90].map((d) => <option key={d} value={d}>향후 {d}일 이내 최저가</option>)}
          </Select>
        </Field>
        <Field label={`예상 최저가 (현재 ${krw(g.currentPrice)})`}>
          <Input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="예: 25000" />
        </Field>
        {err && <p role="alert" className="text-xs text-danger">{err}</p>}
        <Button type="submit" className="w-full">등록</Button>
        <p className="text-[11px] text-subtle">재미와 정보 공유를 위한 기능이며, 금전적 보상이나 베팅은 없습니다. 마감일 이후 실제 최저가와 비교됩니다.</p>
      </form>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card border-primary/50 p-4">
            <p className="flex items-center gap-1.5 text-xs text-primary"><Sparkles size={13} /> AI 예측 (시뮬레이션)</p>
            <p className="num mt-1 text-2xl font-bold text-primary">{g.predictionAvailable ? krw(ai.expectedMin) : '예측 보류'}</p>
            <p className="num text-xs text-muted">향후 {days}일 · 범위 {krw(ai.rangeLow)} ~ {krw(ai.rangeHigh)}</p>
          </div>
          <div className="card p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted"><User size={13} /> 이용자 예측 중앙값</p>
            <p className="num mt-1 text-2xl font-bold">{median ? krw(median) : '—'}</p>
            <p className="text-xs text-muted">{seed[gameId]?.length ? `${all.length}명 참여 (데모 ${seed[gameId].length} + 내 예측 ${mine.length})` : `내 예측 ${mine.length}건 (다른 이용자 예측 공유는 준비 중)`}</p>
          </div>
        </div>
        <div className="card p-4">
          <p className="mb-3 text-sm font-semibold">예상 가격 분포</p>
          <div className="relative h-16 rounded-lg bg-elevated">
            {all.map((v, i) => (
              <span key={i} className="absolute top-3 h-10 w-1 -translate-x-1/2 rounded bg-fg/50" style={{ left: `${(v / max) * 100}%` }} title={krw(v)} />
            ))}
            {mine.map((m) => (
              <span key={m.id} className="absolute top-1 h-14 w-1.5 -translate-x-1/2 rounded bg-warning" style={{ left: `${(m.price / max) * 100}%` }} title={`내 예측 ${krw(m.price)}`} />
            ))}
            {g.predictionAvailable && <span className="absolute top-0 h-16 w-0.5 bg-primary" style={{ left: `${(ai.expectedMin / max) * 100}%` }} title="AI 예측" />}
            <span className="absolute top-0 h-16 w-0.5 bg-danger" style={{ left: `${(g.currentPrice / max) * 100}%` }} title="현재가" />
          </div>
          <div className="num mt-1 flex justify-between text-[11px] text-subtle"><span>₩0</span><span>정상가 {krw(max)}</span></div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
            <span className="flex items-center gap-1"><span className="h-3 w-1 rounded bg-fg/50" /> 이용자 예측</span>
            <span className="flex items-center gap-1"><span className="h-3 w-1.5 rounded bg-warning" /> 내 예측</span>
            <span className="flex items-center gap-1"><span className="h-3 w-0.5 bg-primary" /> AI 예측</span>
            <span className="flex items-center gap-1"><span className="h-3 w-0.5 bg-danger" /> 현재가</span>
          </div>
        </div>
        {mine.length > 0 && (
          <div className="card p-4">
            <p className="mb-2 text-sm font-semibold">내 예측</p>
            <ul className="space-y-1 text-sm">
              {mine.map((m) => (
                <li key={m.id} className="flex justify-between">
                  <span className="num">{krw(m.price)} · {m.byDate}까지</span>
                  <span className="text-xs text-muted">결과 대기 중</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function Compare({ rows }: { rows: Resolved[] }) {
  const live = useDataMode().mode === 'live';
  const aiAvg = rows.reduce((a, r) => a + r.aiError, 0) / Math.max(1, rows.length);
  const withUser = rows.filter((r) => r.userError !== null);
  const userAvg = withUser.length ? withUser.reduce((a, r) => a + (r.userError ?? 0), 0) / withUser.length : null;
  if (!rows.length) {
    return (
      <EmptyState
        title="실제 가격이 확정된 예측이 아직 없습니다"
        description="서비스가 저장한 원본 예측의 기간(7·30·90일)이 끝나면 실제 최저가와 비교해 이곳에 표시합니다. 이용자 예측 비교는 서버 저장 기능 준비 후 제공합니다."
      />
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="label">비교 대상</p><p className="mt-1 font-semibold">실제 가격이 확정된 예측 {rows.length}건</p><p className="text-xs text-muted">예측일 {rows[0]?.cutoff} · 대상 기간 30일</p></div>
        <div className="card border-primary/50 p-4"><p className="flex items-center gap-1 text-xs text-primary"><Sparkles size={13} /> AI 평균 오차</p><p className="num mt-1 text-2xl font-bold text-primary">{krw(aiAvg)}</p></div>
        <div className="card p-4"><p className="flex items-center gap-1 text-xs text-muted"><User size={13} /> 이용자 중앙값 평균 오차</p><p className="num mt-1 text-2xl font-bold">{userAvg === null ? '—' : krw(userAvg)}</p></div>
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base min-w-[900px]">
          <thead>
            <tr>
              <th>게임</th>
              <th>대상 기간</th>
              <th className="text-right">예측 당시 가격</th>
              <th className="text-right">✦ AI 예측</th>
              <th className="text-right">👤 이용자 중앙값</th>
              <th className="text-right">실제 최저가</th>
              <th className="text-right">AI 오차</th>
              <th className="text-right">이용자 오차</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/game/${r.id}`} className="font-medium hover:text-primary">{r.title}</Link></td>
                <td className="num text-xs text-muted">{r.cutoff} ~ {r.until}</td>
                <td className="num text-right">{krw(r.priceAtCutoff)}</td>
                <td className="num text-right text-primary">{krw(r.aiPredicted)}</td>
                <td className="num text-right">{r.userMedian === null ? '—' : <>{krw(r.userMedian)} <span className="text-[11px] text-subtle">({r.userCount}명)</span></>}</td>
                <td className="num text-right font-bold">{krw(r.actual)}</td>
                <td className={cn('num text-right', r.userError === null || r.aiError <= r.userError ? 'text-success' : 'text-muted')}>{krw(r.aiError).replace('무료', '₩0')}</td>
                <td className={cn('num text-right', r.userError !== null && r.userError < r.aiError ? 'text-success' : 'text-muted')}>{r.userError === null ? '—' : krw(r.userError).replace('무료', '₩0')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-subtle">{live ? '저장된 원본 AI 예측과 실제 수집 가격의 비교입니다 (예측값은 사후 수정하지 않음).' : 'AI 예측은 예측일 이전 데이터만으로 다시 계산한 값입니다. 이용자 예측과 실제 가격은 모두 데모 데이터이며, 실제 성능 비교가 아닙니다.'}</p>
    </div>
  );
}

function Report({ games, byId, today }: { games: GameSummary[]; byId: Map<string, GameSummary>; today: string }) {
  const { state, hydrated, update } = useApp();
  const [gameId, setGameId] = useState(games[0].id);
  const [store, setStore] = useState<StoreId>(games[0].stores[0]);
  const [actual, setActual] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const g = byId.get(gameId)!;
  const shown = g.storePrices.find((p) => p.store === store)?.price ?? g.currentPrice;
  return (
    <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
      <form
        className="card h-fit space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Number(actual.replace(/[^0-9]/g, ''));
          if (!v) return;
          update((s) => ({ ...s, reports: [{ id: `r${Date.now()}`, gameId, store, shownPrice: shown, actualPrice: v, note, createdAt: today }, ...s.reports] }));
          setActual('');
          setNote('');
          setDone(true);
        }}
      >
        <p className="flex items-center gap-2 font-semibold"><Flag size={16} /> 잘못된 가격 정보 신고</p>
        <Field label="게임">
          <Select value={gameId} onChange={(e) => { setGameId(e.target.value); setStore(byId.get(e.target.value)!.stores[0]); setDone(false); }}>
            {games.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </Select>
        </Field>
        <Field label="판매처">
          <Select value={store} onChange={(e) => setStore(e.target.value as StoreId)}>
            {g.stores.map((s) => <option key={s} value={s}>{STORES[s].name}</option>)}
          </Select>
        </Field>
        <p className="text-sm text-muted">GAME FIT 표시 가격: <b className="num text-fg">{krw(shown)}</b></p>
        <Field label="실제 판매처 가격 (₩)"><Input inputMode="numeric" required value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
        <Field label="메모 (선택)"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 에디션이 다르게 표시됩니다" /></Field>
        <Button type="submit" className="w-full">신고하기</Button>
        {done && <p role="status" className="text-xs text-success">신고가 접수되었습니다. (이 브라우저에만 저장 — 운영자 전달 기능 준비 중)</p>}
      </form>
      <div className="card p-4">
        <p className="mb-3 font-semibold">내 신고 내역</p>
        {!hydrated ? <Skeleton className="h-20" /> : state.reports.length === 0 ? (
          <p className="text-sm text-muted">신고 내역이 없습니다. 실제 서비스에서는 신고된 가격을 운영자가 확인 후 데이터에 반영하고, 예측 재계산 여부를 공지합니다.</p>
        ) : (
          <ul className="divide-y divide-border">
            {state.reports.map((r) => (
              <li key={r.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{byId.get(r.gameId)?.title} · {STORES[r.store].name}</span>
                  <span className="text-xs text-muted">{r.createdAt} · 검토 대기</span>
                </div>
                <p className="num text-xs text-muted">표시 {krw(r.shownPrice)} → 신고 {krw(r.actualPrice)} {r.note && `· ${r.note}`}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
