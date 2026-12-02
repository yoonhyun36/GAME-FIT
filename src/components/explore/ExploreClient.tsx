'use client';

import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { GameSummary, StoreId } from '@/lib/types';
import { applyFilters, DEFAULT_FILTERS, filtersToQuery, SORT_LABEL, type ExploreFilters, type SortKey } from '@/lib/filters';
import { STORES } from '@/lib/stores';
import { useStoreOrder } from '@/components/providers/ModeProvider';
import { GameRow } from '@/components/game/GameRow';
import { Checkbox, Field, Input, Select } from '@/components/ui/inputs';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { Segmented } from '@/components/ui/segmented';
import { DataTag } from '@/components/game/DataTag';
import { cn } from '@/lib/cn';

const PAGE = 20;

export function ExploreClient({ games, initial }: { games: GameSummary[]; initial: ExploreFilters }) {
  const storeOrder = useStoreOrder();
  const [f, setF] = useState<ExploreFilters>(initial);
  const [horizon, setHorizon] = useState(30);
  const [shown, setShown] = useState(PAGE);
  const [panel, setPanel] = useState(false);
  const set = <K extends keyof ExploreFilters>(k: K, v: ExploreFilters[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setShown(PAGE);
  };
  useEffect(() => {
    const q = filtersToQuery(f);
    window.history.replaceState(null, '', q ? `/explore?${q}` : '/explore');
  }, [f]);

  const options = useMemo(() => {
    const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'ko'));
    return {
      genres: uniq(games.flatMap((g) => g.genres)),
      tags: uniq(games.flatMap((g) => g.tags)),
      devs: uniq(games.map((g) => g.developer)),
      pubs: uniq(games.map((g) => g.publisher)),
      years: uniq(games.map((g) => g.releaseDate.slice(0, 4))).map(Number),
    };
  }, [games]);
  const results = useMemo(() => applyFilters(games, f, horizon), [games, f, horizon]);
  const activeCount = Object.entries(f).filter(([k, v]) => k !== 'sort' && k !== 'q' && JSON.stringify(v) !== JSON.stringify(DEFAULT_FILTERS[k as keyof ExploreFilters])).length;
  const toggleArr = <T extends string>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[^0-9]/g, '')));

  const filters = (
    <div className="space-y-5">
      <Field label="게임명">
        <Input value={f.q} onChange={(e) => set('q', e.target.value)} placeholder="한글·영문·초성 (예: ㅎㄷㅅ)" />
      </Field>
      <div>
        <p className="label mb-2">장르</p>
        <div className="flex flex-wrap gap-1.5">
          {[...options.genres, ...options.tags.filter((t) => !options.genres.includes(t))].slice(0, 30).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => set('genres', toggleArr(f.genres, x))}
              aria-pressed={f.genres.includes(x)}
              className={cn('focus-ring rounded-full border px-2.5 py-1 text-xs', f.genres.includes(x) ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted hover:text-fg')}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      {storeOrder.length > 1 && (
        <div>
          <p className="label mb-2">판매 플랫폼</p>
          <div className="grid grid-cols-2 gap-1">
            {storeOrder.map((s) => (
              <Checkbox key={s} className="text-xs" checked={f.stores.includes(s)} onChange={() => set('stores', toggleArr<StoreId>(f.stores, s))} label={STORES[s].name} />
            ))}
          </div>
        </div>
      )}
      <Field label="개발사">
        <Select value={f.developer} onChange={(e) => set('developer', e.target.value)}>
          <option value="">전체</option>
          {options.devs.map((d) => <option key={d}>{d}</option>)}
        </Select>
      </Field>
      <Field label="퍼블리셔">
        <Select value={f.publisher} onChange={(e) => set('publisher', e.target.value)}>
          <option value="">전체</option>
          {options.pubs.map((d) => <option key={d}>{d}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="출시 연도 (부터)">
          <Select value={f.yearFrom ?? ''} onChange={(e) => set('yearFrom', e.target.value ? Number(e.target.value) : null)}>
            <option value="">전체</option>
            {options.years.map((y) => <option key={y}>{y}</option>)}
          </Select>
        </Field>
        <Field label="(까지)">
          <Select value={f.yearTo ?? ''} onChange={(e) => set('yearTo', e.target.value ? Number(e.target.value) : null)}>
            <option value="">전체</option>
            {options.years.map((y) => <option key={y}>{y}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="현재 가격 최소 (₩)">
          <Input inputMode="numeric" value={f.priceMin ?? ''} onChange={(e) => set('priceMin', num(e.target.value))} placeholder="0" />
        </Field>
        <Field label="최대 (₩)">
          <Input inputMode="numeric" value={f.priceMax ?? ''} onChange={(e) => set('priceMax', num(e.target.value))} placeholder="제한 없음" />
        </Field>
      </div>
      <Field label={`최소 할인율: ${f.discountMin}%`}>
        <input type="range" min={0} max={90} step={5} value={f.discountMin} onChange={(e) => set('discountMin', Number(e.target.value))} className="w-full" aria-label="최소 할인율" />
      </Field>
      <Field label={`최소 이용자 평가: ${f.ratingMin}%`} hint="평가 정보가 없는 게임은 이 조건을 켜면 제외됩니다">
        <input type="range" min={0} max={95} step={5} value={f.ratingMin} onChange={(e) => set('ratingMin', Number(e.target.value))} className="w-full" aria-label="최소 이용자 평가" />
      </Field>
      <Field label="한국어 지원">
        <Select value={f.korean} onChange={(e) => set('korean', e.target.value as ExploreFilters['korean'])}>
          <option value="any">전체</option>
          <option value="supported">자막 이상 지원</option>
          <option value="full">음성까지 지원</option>
        </Select>
      </Field>
      <div className="space-y-1.5">
        <Checkbox checked={f.saleOnly} onChange={(v) => set('saleOnly', v)} label="현재 할인 중" />
        <Checkbox checked={f.atlOnly} onChange={(v) => set('atlOnly', v)} label="역대 최저가 기록 중" />
        <Checkbox checked={f.moreExpected} onChange={(v) => set('moreExpected', v)} label={`${horizon}일 내 추가 할인 예상 (50%↑)`} />
      </div>
      <Field label={`최소 예상 절약 금액: ₩${f.savingsMin.toLocaleString('ko-KR')}`}>
        <input type="range" min={0} max={40000} step={1000} value={f.savingsMin} onChange={(e) => set('savingsMin', Number(e.target.value))} className="w-full" aria-label="최소 예상 절약 금액" />
      </Field>
      <Field label="구매 시점 추천">
        <Select value={f.rec} onChange={(e) => set('rec', e.target.value as ExploreFilters['rec'])}>
          <option value="any">전체</option>
          <option value="buy_now">지금 구매 추천</option>
          <option value="either">구매·대기 모두 합리적</option>
          <option value="wait">할인 대기 추천</option>
          <option value="insufficient">예측 보류 (데이터 부족)</option>
        </Select>
      </Field>
      <Button variant="secondary" className="w-full" onClick={() => setF({ ...DEFAULT_FILTERS, sort: f.sort })}>
        <RotateCcw size={14} /> 필터 초기화
      </Button>
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="hidden lg:block">
        <div className="card sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto p-4">{filters}</div>
      </aside>
      {panel && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="필터">
          <div className="absolute inset-0 bg-black/60" onClick={() => setPanel(false)} />
          <div className="relative ml-auto h-full w-[88%] max-w-sm overflow-y-auto bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-semibold">필터</p>
              <Button variant="ghost" size="icon" aria-label="닫기" onClick={() => setPanel(false)}>
                <X size={18} />
              </Button>
            </div>
            {filters}
            <Button className="mt-4 w-full" onClick={() => setPanel(false)}>
              결과 {results.length}개 보기
            </Button>
          </div>
        </div>
      )}
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setPanel(true)}>
            <SlidersHorizontal size={14} /> 필터 {activeCount > 0 && `(${activeCount})`}
          </Button>
          <p className="text-sm text-muted">
            <b className="num text-fg">{results.length}</b>개 게임 {f.q && <>· &lsquo;{f.q}&rsquo; 검색 결과</>}
          </p>
          <DataTag kind="demo" />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Segmented size="sm" ariaLabel="예측 기간" value={horizon} onChange={setHorizon} options={[7, 30, 60, 90].map((d) => ({ value: d, label: `${d}일` }))} />
            <Select aria-label="정렬 기준" className="h-8 w-auto text-xs" value={f.sort} onChange={(e) => set('sort', e.target.value as SortKey)}>
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABEL[k]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {results.length === 0 ? (
          <EmptyState
            title="검색 결과가 없습니다"
            description={f.q ? `'${f.q}'와 일치하는 게임이 없거나 필터 조건이 너무 좁습니다. 초성 검색(예: ㅇㄷㄹ)이나 영문명으로도 찾을 수 있습니다.` : '필터 조건을 완화해 보세요.'}
            action={<Button variant="secondary" onClick={() => setF(DEFAULT_FILTERS)}>필터 초기화</Button>}
          />
        ) : (
          <>
            <ul className="space-y-2">{results.slice(0, shown).map((g) => <GameRow key={g.id} g={g} horizon={horizon} />)}</ul>
            {shown < results.length && (
              <div className="mt-4 text-center">
                <Button variant="secondary" onClick={() => setShown((s) => s + PAGE)}>
                  더 보기 ({results.length - shown}개 남음)
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
