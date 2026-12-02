'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, Library, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { DEFAULT_ALERTS, useApp } from '@/components/providers/AppStore';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { DiscountBadge } from '@/components/game/Price';
import { krw } from '@/lib/format';
import { formatSaleEnd, remainingText } from '@/lib/dateTime';
import { cn } from '@/lib/cn';

interface Me {
  configured: boolean;
  connected: boolean;
  libraryAvailable?: boolean;
  profile?: { steamId: string; name: string | null; avatar: string | null; profileUrl: string };
}
interface Entry {
  appid: string;
  name: string;
  storeUrl: string;
  image: string | null;
  status: 'priced' | 'free' | 'unavailable';
  price: number | null;
  basePrice: number | null;
  discount: number;
  discountEndsAt: string | null;
  reviewPercent: number | null;
  reviewLabel: string | null;
  reviewCount: number | null;
  gameId: string | null;
}
interface Wishlist {
  status: 'ok' | 'private_or_empty';
  total: number;
  items: Entry[];
  fetchedAt: string;
  truncated: boolean;
}
interface LibraryRes {
  status: 'ok' | 'no_key' | 'private_or_empty';
  total: number;
  matched: string[];
}

const NOTICE: Record<string, { tone: 'success' | 'warning' | 'danger'; text: string }> = {
  connected: { tone: 'success', text: 'Steam 계정이 연결되었습니다.' },
  cancel: { tone: 'warning', text: 'Steam 로그인을 취소했습니다.' },
  error: { tone: 'danger', text: 'Steam 로그인 확인에 실패했습니다. 다시 시도해 주세요.' },
  not_configured: { tone: 'warning', text: 'Steam 연동이 아직 설정되지 않았습니다 (사이트 운영자 설정 필요).' },
};

type Filter = 'all' | 'sale' | 'ending' | 'tracked';

export function SteamConnect({ today, prices }: { today: string; prices: Map<string, number> }) {
  const { update } = useApp();
  const [me, setMe] = useState<Me | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wl, setWl] = useState<Wishlist | null>(null);
  const [lib, setLib] = useState<LibraryRes | null>(null);
  const [busy, setBusy] = useState<'wishlist' | 'library' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const loadMe = useCallback(async () => {
    try {
      const r = await fetch('/api/steam/me', { cache: 'no-store' });
      setMe(await r.json());
    } catch {
      setMe({ configured: false, connected: false });
    }
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('steam');
    if (q && NOTICE[q]) {
      setNotice(q);
      const url = new URL(window.location.href);
      url.searchParams.delete('steam');
      window.history.replaceState(null, '', url.toString());
    }
    loadMe();
  }, [loadMe]);

  const get = async <T,>(path: string, kind: 'wishlist' | 'library'): Promise<T | null> => {
    setBusy(kind);
    setErr(null);
    setMsg(null);
    try {
      const r = await fetch(path, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `오류 (${r.status})`);
      return j as T;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const logout = async () => {
    await fetch('/api/steam/logout', { method: 'POST' }).catch(() => undefined);
    setWl(null);
    setLib(null);
    setMsg(null);
    loadMe();
  };

  const tracked = useMemo(() => (wl?.items ?? []).filter((x) => x.gameId && prices.has(x.gameId)), [wl, prices]);

  const addTracked = () => {
    let n = 0;
    update((s) => {
      const list = [...s.wishlist];
      for (const x of tracked) {
        if (list.some((w) => w.id === x.gameId)) continue;
        list.push({ id: x.gameId!, addedAt: today, addedPrice: prices.get(x.gameId!)!, alerts: { ...DEFAULT_ALERTS }, source: 'steam' });
        n++;
      }
      return { ...s, wishlist: list };
    });
    setMsg(n ? `GAME FIT 위시리스트에 ${n}개를 추가했습니다.` : '이미 모두 위시리스트에 있습니다.');
  };

  const applyLibrary = (r: LibraryRes) => {
    let n = 0;
    update((s) => {
      const owned = [...s.owned];
      for (const id of r.matched) if (!owned.includes(id)) { owned.push(id); n++; }
      return { ...s, owned };
    });
    setMsg(`보유 게임 ${r.total.toLocaleString('ko-KR')}개 중 GAME FIT 추적 게임 ${r.matched.length}개를 확인했습니다${n ? ` (새로 ${n}개 반영)` : ''}. 마이페이지 보유 목록에서 볼 수 있습니다.`);
  };

  const rows = useMemo(() => {
    const items = wl?.items ?? [];
    const soon = Date.now() + 3 * 86400000;
    return items.filter((x) =>
      filter === 'sale' ? x.discount > 0 : filter === 'ending' ? !!x.discountEndsAt && Date.parse(x.discountEndsAt) < soon : filter === 'tracked' ? !!x.gameId : true,
    );
  }, [wl, filter]);
  const onSale = (wl?.items ?? []).filter((x) => x.discount > 0).length;

  return (
    <section className="card p-4" aria-labelledby="steam-connect">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="steam-connect" className="flex items-center gap-2 font-semibold">
            <SteamMark /> Steam 계정 연동
          </h2>
          <p className="mt-1 text-xs text-muted">
            Steam 공식 로그인으로 계정을 연결하면 Steam 찜 목록의 실시간 가격·할인 종료 시각·평가를 한 번에 볼 수 있습니다.
          </p>
        </div>
        {me?.connected && me.profile && (
          <div className="flex items-center gap-2 text-sm">
            {me.profile.avatar && <img src={me.profile.avatar} alt="" className="h-8 w-8 rounded" />}
            <a href={me.profile.profileUrl} target="_blank" rel="noreferrer" className="hover:underline">
              {me.profile.name ?? `SteamID ${me.profile.steamId}`}
            </a>
            <Button size="sm" variant="ghost" onClick={logout} title="연결 해제">
              <LogOut size={14} /> 연결 해제
            </Button>
          </div>
        )}
      </div>

      {notice && (
        <p className={cn('mt-3 rounded-md px-3 py-2 text-xs', NOTICE[notice].tone === 'success' ? 'bg-success-soft text-success' : NOTICE[notice].tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger')}>
          {NOTICE[notice].text}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {me === null ? (
          <span className="text-xs text-subtle">연결 상태 확인 중…</span>
        ) : !me.configured ? (
          <span className="text-xs text-warning">{NOTICE.not_configured.text}</span>
        ) : !me.connected ? (
          <a href="/api/steam/login" className="focus-ring inline-flex h-10 items-center gap-2 rounded-md bg-[#171a21] px-4 text-sm font-semibold text-white hover:bg-[#2a475e]">
            <SteamMark /> Steam으로 로그인
          </a>
        ) : (
          <>
            <Button size="sm" onClick={async () => setWl(await get<Wishlist>('/api/steam/wishlist', 'wishlist'))} disabled={busy !== null}>
              {busy === 'wishlist' ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />} 찜 목록 불러오기
            </Button>
            {me.libraryAvailable ? (
              <Button size="sm" variant="secondary" disabled={busy !== null} onClick={async () => { const r = await get<LibraryRes>('/api/steam/library', 'library'); if (r) { setLib(r); if (r.status === 'ok') applyLibrary(r); } }}>
                {busy === 'library' ? <RefreshCw size={14} className="animate-spin" /> : <Library size={14} />} 보유 게임 불러오기
              </Button>
            ) : (
              <span className="text-[11px] text-subtle">보유 게임 불러오기는 운영자가 Steam Web API 키를 설정하면 사용할 수 있습니다.</span>
            )}
          </>
        )}
      </div>

      <p className="mt-2 flex items-start gap-1.5 text-[11px] text-subtle">
        <ShieldCheck size={13} className="mt-px shrink-0 text-success" />
        <span>
        비밀번호는 Steam 사이트에서만 입력하며 GAME FIT에 전달되지 않습니다. GAME FIT은 Steam이 확인해 준 SteamID만 이 브라우저 쿠키에 보관하고, 찜 목록은 서버에 저장하지 않습니다.
        찜 목록·보유 게임은 Steam 프로필의 <b>게임 세부 정보</b>가 <b>공개</b>일 때만 불러올 수 있습니다.
        </span>
      </p>

      {err && <p className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">{err}</p>}
      {msg && <p className="mt-3 rounded-md bg-success-soft px-3 py-2 text-xs text-success">{msg}</p>}
      {lib && lib.status === 'private_or_empty' && (
        <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">보유 게임을 불러오지 못했습니다. Steam 프로필 → 개인정보 설정에서 ‘게임 세부 정보’를 공개로 바꾼 뒤 다시 시도하세요.</p>
      )}

      {wl && wl.status === 'private_or_empty' && (
        <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
          찜 목록이 비어 있거나 비공개입니다. Steam 프로필 → 개인정보 설정에서 ‘게임 세부 정보’를 공개로 바꾼 뒤 다시 불러오세요.
        </p>
      )}

      {wl && wl.status === 'ok' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b>Steam 찜 {wl.total.toLocaleString('ko-KR')}개</b>
            <span className="text-muted">· 할인 중 {onSale}개 · GAME FIT 추적 게임 {tracked.length}개</span>
            {tracked.length > 0 && (
              <Button size="sm" variant="secondary" onClick={addTracked}>
                추적 게임 {tracked.length}개를 위시리스트에 추가
              </Button>
            )}
            <span className="ml-auto text-[11px] text-subtle">Steam 한국 스토어 실시간 정보 · {new Date(wl.fetchedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 조회</span>
          </div>
          <Segmented
            size="sm"
            ariaLabel="찜 목록 필터"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: '전체' },
              { value: 'sale', label: '할인 중' },
              { value: 'ending', label: '3일 내 종료' },
              { value: 'tracked', label: 'GAME FIT 추적' },
            ]}
          />
          {wl.truncated && <p className="text-[11px] text-subtle">찜 목록이 많아 우선순위 상위 300개만 표시합니다.</p>}
          <div className="overflow-x-auto">
            <table className="table-base min-w-[760px]">
              <thead>
                <tr>
                  <th>게임</th>
                  <th className="text-right">현재가</th>
                  <th>할인 종료</th>
                  <th>평가</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-sm text-muted">조건에 맞는 게임이 없습니다.</td>
                  </tr>
                )}
                {rows.map((x) => (
                  <tr key={x.appid}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-[77px] shrink-0 overflow-hidden rounded bg-elevated">
                          {x.image && <img src={x.image} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{x.name}</p>
                          {x.gameId && <span className="text-[10px] font-semibold text-primary">GAME FIT 추적 중</span>}
                        </div>
                      </div>
                    </td>
                    <td className="num whitespace-nowrap text-right">
                      {x.status === 'priced' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          {x.discount > 0 && <DiscountBadge pct={x.discount} />}
                          <div>
                            {x.discount > 0 && x.basePrice && <p className="text-[10px] text-subtle line-through">{krw(x.basePrice)}</p>}
                            <b className={cn(x.discount > 0 && 'text-success')}>{krw(x.price!)}</b>
                          </div>
                        </div>
                      ) : x.status === 'free' ? (
                        <b>무료</b>
                      ) : (
                        <span className="text-xs text-subtle">판매 정보 없음</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {x.discountEndsAt ? (
                        <>
                          {formatSaleEnd(x.discountEndsAt)}
                          <span className="block text-[10px] text-subtle">{remainingText(x.discountEndsAt)}</span>
                        </>
                      ) : x.discount > 0 ? (
                        <span className="text-subtle">미제공</span>
                      ) : (
                        <span className="text-subtle">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {x.reviewPercent !== null ? (
                        <>
                          <b className={x.reviewPercent >= 80 ? 'text-success' : x.reviewPercent >= 70 ? '' : 'text-warning'}>{x.reviewPercent}%</b> {x.reviewLabel}
                          {x.reviewCount !== null && <span className="block text-[10px] text-subtle">리뷰 {x.reviewCount.toLocaleString('ko-KR')}개</span>}
                        </>
                      ) : (
                        <span className="text-subtle">평가 없음</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right text-xs">
                      {x.gameId ? (
                        <Link href={`/game/${x.gameId}`} className="text-primary hover:underline">가격 예측 보기</Link>
                      ) : (
                        <a href={x.storeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted hover:text-fg">
                          Steam <ExternalLink size={11} />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-subtle">가격 예측·구매 시점 추천은 GAME FIT이 가격 이력을 수집하는 게임에서만 제공합니다. 그 밖의 게임은 Steam이 알려준 현재 정보만 보여 줍니다.</p>
        </div>
      )}
    </section>
  );
}

function SteamMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-9.96 9.04l5.35 2.21a2.83 2.83 0 0 1 1.6-.49l2.39-3.46v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.4 2.43a2.84 2.84 0 0 1-5.64.48L2.2 14.4A10 10 0 1 0 12 2Zm-4.72 15.18-1.22-.5a2.13 2.13 0 1 0 1.17-2.91l1.26.52a1.57 1.57 0 1 1-1.2 2.9Zm9.48-7.42a2.52 2.52 0 1 0-2.52 2.52 2.52 2.52 0 0 0 2.52-2.52Zm-4.4 0a1.89 1.89 0 1 1 1.89 1.89 1.89 1.89 0 0 1-1.89-1.89Z" />
    </svg>
  );
}
