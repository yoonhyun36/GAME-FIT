'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2, Users } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { useApp, type Friend } from '@/components/providers/AppStore';
import { krw } from '@/lib/format';
import { Input, Select } from '@/components/ui/inputs';
import { Button } from '@/components/ui/button';
import { ComingSoon, Skeleton } from '@/components/ui/states';
import { DataTag } from '@/components/game/DataTag';
import { cn } from '@/lib/cn';

function priceFor(g: GameSummary, launcher: Friend['launcher']) {
  const sp = g.storePrices;
  if (launcher === 'Steam') {
    const steamish = sp.filter((p) => ['steam', 'fanatical', 'humble', 'gmg'].includes(p.store));
    if (!steamish.length) return null;
    return Math.min(...steamish.map((p) => p.price));
  }
  if (launcher === 'Epic') {
    const e = sp.find((p) => p.store === 'epic');
    return e ? e.price : null;
  }
  return Math.min(...sp.map((p) => p.price));
}

export function analyzeGroup(g: GameSummary, friends: Friend[]) {
  const need = friends.filter((f) => !f.owned.includes(g.id));
  const launchers = new Set(friends.map((f) => f.launcher));
  const mixed = launchers.size > 1;
  const multiplayer = g.multiplayer.coop || g.multiplayer.pvp;
  // 최대 인원 정보가 없으면(0) 판정을 보류하고 통과시킨다
  const capacityOk = g.multiplayer.maxPlayers === 0 || g.multiplayer.maxPlayers >= friends.length;
  const perPerson = need.map((f) => ({ f, price: priceFor(g, f.launcher) }));
  const unavailable = perPerson.filter((x) => x.price === null).map((x) => x.f.name);
  let total = perPerson.reduce((a, x) => a + (x.price ?? 0), 0);
  let friendPass = false;
  if (g.multiplayer.friendPass && need.length > 0 && need.length < friends.length + 1) {
    // 프렌즈 패스: 한 명만 보유하면 함께 플레이 가능 (데모 규칙)
    friendPass = true;
    total = friends.some((f) => f.owned.includes(g.id)) ? 0 : Math.min(...perPerson.map((x) => x.price ?? Infinity));
    if (!Number.isFinite(total)) total = 0;
  }
  return { need, mixed, multiplayer, capacityOk, perPerson, unavailable, total, friendPass, crossplayOk: !mixed || g.multiplayer.crossplay };
}

export function FriendGroup({ games }: { games: GameSummary[] }) {
  const { state, hydrated, update } = useApp();
  const friends = state.friends;
  const setFriends = (fn: (f: Friend[]) => Friend[]) => update((s) => ({ ...s, friends: fn(s.friends) }));
  const [name, setName] = useState('');
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const mpGames = games.filter((g) => g.multiplayer.coop || g.multiplayer.pvp);
  const target = byId.get(state.friendGame) ?? mpGames[0];

  const ranking = useMemo(
    () =>
      mpGames
        .map((g) => ({ g, a: analyzeGroup(g, friends) }))
        .filter((x) => x.a.capacityOk)
        .sort((a, b) => Number(b.a.crossplayOk) - Number(a.a.crossplayOk) || a.a.total - b.a.total)
        .slice(0, 8),
    [mpGames, friends],
  );

  if (!hydrated) return <Skeleton className="h-96" />;
  const a = analyzeGroup(target, friends);

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <aside className="space-y-4">
        <div className="card p-4">
          <p className="mb-1 flex items-center gap-2 font-semibold">
            <Users size={16} /> 그룹 구성원 ({friends.length}명)
          </p>
          <p className="mb-3 text-xs text-muted">각자의 실행 플랫폼과 보유 게임을 직접 입력하세요.</p>
          <ul className="space-y-3">
            {friends.map((f) => (
              <li key={f.id} className="rounded-lg border border-border p-3">
                <div className="flex items-center gap-2">
                  <Input className="h-8 text-sm" value={f.name} aria-label="이름" onChange={(e) => setFriends((l) => l.map((x) => (x.id === f.id ? { ...x, name: e.target.value } : x)))} />
                  <Select className="h-8 w-24 text-xs" aria-label="실행 플랫폼" value={f.launcher} onChange={(e) => setFriends((l) => l.map((x) => (x.id === f.id ? { ...x, launcher: e.target.value as Friend['launcher'] } : x)))}>
                    <option>Steam</option>
                    <option>Epic</option>
                    <option>기타</option>
                  </Select>
                  <button type="button" aria-label={`${f.name} 삭제`} disabled={friends.length <= 1} className="text-subtle hover:text-danger disabled:opacity-30" onClick={() => setFriends((l) => l.filter((x) => x.id !== f.id))}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {f.owned.map((id) => (
                    <button key={id} type="button" className="rounded bg-elevated px-1.5 py-0.5 text-[11px] text-muted hover:text-danger" onClick={() => setFriends((l) => l.map((x) => (x.id === f.id ? { ...x, owned: x.owned.filter((o) => o !== id) } : x)))}>
                      {byId.get(id)?.title ?? id} ✕
                    </button>
                  ))}
                  <Select
                    className="h-7 w-auto px-1.5 text-[11px]"
                    aria-label={`${f.name} 보유 게임 추가`}
                    value=""
                    onChange={(e) => e.target.value && setFriends((l) => l.map((x) => (x.id === f.id ? { ...x, owned: [...x.owned, e.target.value] } : x)))}
                  >
                    <option value="">+ 보유 게임</option>
                    {mpGames.filter((g) => !f.owned.includes(g.id)).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </Select>
                </div>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setFriends((l) => [...l, { id: `f${Date.now()}`, name: name.trim(), launcher: 'Steam', owned: [] }]);
              setName('');
            }}
          >
            <Input className="h-9" placeholder="친구 이름" value={name} onChange={(e) => setName(e.target.value)} aria-label="추가할 친구 이름" />
            <Button type="submit" size="sm" variant="secondary">
              <Plus size={14} /> 추가
            </Button>
          </form>
        </div>
        <ComingSoon title="Steam 친구 목록 연동" description="실제 계정 연동 전까지는 직접 입력만 지원합니다." />
      </aside>

      <section className="min-w-0 space-y-5">
        <div className="card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-semibold">함께 할 게임</p>
            <Select className="h-9 w-auto" aria-label="함께 할 게임" value={target.id} onChange={(e) => update((s) => ({ ...s, friendGame: e.target.value }))}>
              {mpGames.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
            <DataTag kind="demo" label="멀티플레이 정보·가격: 데모" />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted">그룹 추가 구매 비용</p>
              <p className="num mt-1 text-2xl font-bold">{krw(a.total).replace('무료', '₩0')}</p>
              <p className="text-xs text-muted">{a.friendPass ? '프렌즈 패스: 1명만 구매해도 함께 플레이' : `${a.need.length}명 구매 필요`}</p>
            </div>
            <Check ok={a.capacityOk && a.multiplayer} label="멀티플레이 지원" detail={a.multiplayer ? `${g2(target)} · ${target.multiplayer.maxPlayers ? `최대 ${target.multiplayer.maxPlayers}인` : '최대 인원 정보 없음'} (그룹 ${friends.length}인)` : '싱글 플레이 전용'} />
            <Check ok={a.crossplayOk} label="크로스플레이" detail={a.mixed ? (target.multiplayer.crossplay ? '서로 다른 플랫폼끼리 플레이 가능' : '플랫폼이 섞여 있어 함께 플레이 불가') : '모두 같은 플랫폼'} />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="table-base min-w-[480px]">
              <thead>
                <tr>
                  <th>구성원</th>
                  <th>플랫폼</th>
                  <th>보유</th>
                  <th className="text-right">추가 구매 비용</th>
                </tr>
              </thead>
              <tbody>
                {friends.map((f) => {
                  const owned = f.owned.includes(target.id);
                  const p = a.perPerson.find((x) => x.f.id === f.id);
                  return (
                    <tr key={f.id}>
                      <td className="font-medium">{f.name}</td>
                      <td className="text-muted">{f.launcher}</td>
                      <td>{owned ? <span className="text-success">보유</span> : <span className="text-muted">미보유</span>}</td>
                      <td className="num text-right">{owned ? '₩0' : p?.price === null ? <span className="text-danger">해당 플랫폼 미판매</span> : a.friendPass ? '프렌즈 패스' : krw(p?.price ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {a.unavailable.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
              <AlertTriangle size={13} /> {a.unavailable.join(', ')}의 플랫폼 가격은 확인할 수 없습니다 (판매하지 않거나 데이터 미확보).
            </p>
          )}
        </div>

        <div className="card p-5">
          <p className="font-semibold">우리 그룹에 맞는 멀티플레이 게임</p>
          <p className="mb-3 text-xs text-muted">인원 수용 가능 · 크로스플레이 가능 우선 · 그룹 추가 비용 낮은 순</p>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[560px]">
              <thead>
                <tr>
                  <th>게임</th>
                  <th className="text-right">그룹 추가 비용</th>
                  <th className="text-right">1인당</th>
                  <th>크로스플레이</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map(({ g, a: r }) => (
                  <tr key={g.id} className="cursor-pointer" onClick={() => update((s) => ({ ...s, friendGame: g.id }))}>
                    <td className="font-medium">{g.title}</td>
                    <td className="num text-right">{krw(r.total).replace('무료', '₩0')}</td>
                    <td className="num text-right text-muted">{krw(Math.round(r.total / Math.max(1, friends.length))).replace('무료', '₩0')}</td>
                    <td className={cn(r.crossplayOk ? 'text-success' : 'text-danger')}>{r.crossplayOk ? '문제 없음' : '불가'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function g2(g: GameSummary) {
  return [g.multiplayer.coop && '협동', g.multiplayer.pvp && '대전'].filter(Boolean).join('·');
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className={cn('rounded-lg border p-3', ok ? 'border-success/40' : 'border-danger/40')}>
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        {ok ? <CheckCircle2 size={15} className="text-success" /> : <AlertTriangle size={15} className="text-danger" />} {label}
      </p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </div>
  );
}
