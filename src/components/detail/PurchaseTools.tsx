'use client';

import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Clock, Infinity as InfinityIcon, Layers, Repeat } from 'lucide-react';
import type { ContentItem, EditionProduct, SubscriptionInfo } from '@/lib/types';
import { axisWon, krw } from '@/lib/format';
import { optimizeEditions } from '@/lib/editions';
import { useChartColors } from '@/lib/chart';
import { Checkbox } from '@/components/ui/inputs';
import { Tabs } from '@/components/ui/segmented';
import { DiscountBadge } from '@/components/game/Price';
import { DataTag } from '@/components/game/DataTag';
import { cn } from '@/lib/cn';

type Tab = 'edition' | 'subscription' | 'value';

export function PurchaseTools(props: {
  editions: { contents: ContentItem[]; products: EditionProduct[]; note?: string };
  subscriptions: SubscriptionInfo[];
  currentPrice: number;
  expectedMin30: number | null;
  playtimeMain: number | null;
  playtimeComplete: number | null;
  rating: number | null;
  contentVolume: string | null;
  medianCostPerHour: number | null;
}) {
  const [tab, setTab] = useState<Tab>('edition');
  return (
    <div>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'edition', label: '에디션·DLC 구매 최적화' },
          { value: 'subscription', label: '구매 vs 구독 비교' },
          { value: 'value', label: '가성비 분석' },
        ]}
      />
      <div className="pt-5">
        {tab === 'edition' && <EditionOptimizer {...props.editions} />}
        {tab === 'subscription' && <SubscriptionCompare subs={props.subscriptions} price={props.currentPrice} expected={props.expectedMin30} />}
        {tab === 'value' && <ValueAnalysis {...props} />}
      </div>
    </div>
  );
}

function EditionOptimizer({ contents, products, note }: { contents: ContentItem[]; products: EditionProduct[]; note?: string }) {
  const [owned, setOwned] = useState<string[]>([]);
  const [wanted, setWanted] = useState<string[]>(contents.map((c) => c.id));
  const options = useMemo(() => optimizeEditions(contents, products, owned, wanted), [contents, products, owned, wanted]);
  const toggle = (list: string[], set: (v: string[]) => void, id: string, on: boolean) => set(on ? [...list, id] : list.filter((x) => x !== id));
  return (
    <div className="grid gap-5 lg:grid-cols-5 [&>*]:min-w-0">
      <div className="space-y-4 lg:col-span-2">
        <div>
          <p className="label mb-2">판매 중인 상품 <DataTag kind="demo" className="ml-1" /></p>
          <ul className="space-y-1.5 text-sm">
            {products.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                <span className="min-w-0">
                  <span className="font-medium">{p.name}</span>
                  <span className="block truncate text-[11px] text-subtle">{p.contents.map((c) => contents.find((x) => x.id === c)?.name).join(' + ')}</span>
                </span>
                <span className="num flex shrink-0 items-center gap-1.5">
                  <DiscountBadge pct={p.discount} />
                  {krw(p.price)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-4 rounded-lg border border-border p-3 [&>*]:min-w-0">
          <div>
            <p className="label mb-2">이미 보유한 콘텐츠</p>
            {contents.map((c) => (
              <Checkbox key={c.id} className="flex py-0.5 text-xs" checked={owned.includes(c.id)} onChange={(v) => toggle(owned, setOwned, c.id, v)} label={c.name} />
            ))}
          </div>
          <div>
            <p className="label mb-2">원하는 콘텐츠</p>
            {contents.map((c) => (
              <Checkbox key={c.id} className="flex py-0.5 text-xs" checked={wanted.includes(c.id)} onChange={(v) => toggle(wanted, setWanted, c.id, v)} label={c.name} />
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        <p className="label mb-2">원하는 콘텐츠를 확보하는 구매 조합 (총비용 낮은 순)</p>
        {note && <p className="mb-3 text-xs text-muted">{note}</p>}
        {products.length <= 1 && !note && <p className="mb-3 text-sm text-muted">일반판 외 에디션·DLC 정보가 없습니다.</p>}
        {options.length === 0 ? (
          <p className="text-sm text-muted">선택한 콘텐츠를 모두 포함하는 조합이 없습니다.</p>
        ) : (
          <ol className="space-y-2">
            {options.slice(0, 5).map((o, i) => (
              <li key={i} className={cn('rounded-lg border p-3', i === 0 ? 'border-success/60 bg-success-soft/30' : 'border-border')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {i === 0 && <span className="mr-1.5 rounded bg-success px-1.5 py-0.5 text-[10px] font-bold text-white">최저 비용</span>}
                    {o.products.length ? o.products.map((p) => p.name).join(' + ') : '추가 구매 필요 없음'}
                  </span>
                  <span className="num text-lg font-bold">{krw(o.cost)}</span>
                </div>
                {o.duplicateCost > 0 && <p className="num mt-1 text-xs text-danger">이미 보유한 콘텐츠 중복 구매 비용 약 {krw(o.duplicateCost)} 포함</p>}
                {i > 0 && <p className="num mt-1 text-xs text-muted">최저 조합보다 {krw(o.cost - options[0].cost)} 더 비쌈</p>}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-[11px] text-subtle">현재 할인가 기준 · 중복 비용은 단품 정상가 비율로 안분한 추정치입니다.</p>
      </div>
    </div>
  );
}

function SubscriptionCompare({ subs, price, expected }: { subs: SubscriptionInfo[]; price: number; expected: number | null }) {
  const [months, setMonths] = useState(3);
  const c = useChartColors();
  const known = subs.filter((s) => s.monthlyPrice !== null);
  if (!known.length) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">
          구독 서비스 요금과 카탈로그 포함 여부는 <b className="text-fg">데이터 미확보</b>입니다. 공식 데이터 연동 전까지 구독 비교 계산을 하지 않습니다 (지금 구매가 {price.toLocaleString('ko-KR')}원).
        </p>
        <ul className="grid gap-2 sm:grid-cols-3">
          {subs.map((s) => (
            <li key={s.id} className="rounded-lg border border-dashed border-border p-3 text-sm">
              <p className="font-medium">{s.name}</p>
              <p className="text-xs text-muted">{s.note}</p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">직접 구매는 영구 이용권, 구독은 구독 기간·카탈로그 포함 기간 동안만 이용할 수 있는 기간제 이용권입니다.</p>
      </div>
    );
  }
  const included = known.filter((s) => s.includes);
  const chartSubs = included.length ? included : known.slice(0, 1);
  const data = Array.from({ length: 25 }, (_, m) => {
    const row: Record<string, number> = { m };
    for (const s of chartSubs) row[s.id] = (s.monthlyPrice ?? 0) * m;
    return row;
  });
  return (
    <div className="grid gap-5 lg:grid-cols-5 [&>*]:min-w-0">
      <div className="space-y-3 lg:col-span-2">
        <label className="block">
          <span className="label">예상 이용 기간: <b className="num text-fg">{months}개월</b></span>
          <input type="range" min={1} max={24} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="mt-2 w-full" aria-label="예상 이용 기간 (개월)" />
        </label>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center justify-between rounded-lg border border-border p-3">
            <span className="flex items-center gap-2">
              <InfinityIcon size={16} className="text-success" /> 지금 구매 (영구 이용권)
            </span>
            <b className="num">{krw(price)}</b>
          </li>
          <li className="flex items-center justify-between rounded-lg border border-border p-3">
            <span className="flex items-center gap-2">
              <InfinityIcon size={16} className="text-primary" /> 30일 내 예상 최저가에 구매
            </span>
            <b className="num text-primary">{expected === null ? '예측 보류' : krw(expected)}</b>
          </li>
          {known.map((s) => {
            const monthly = s.monthlyPrice ?? 0;
            const cost = monthly * months;
            const breakeven = Math.ceil(price / Math.max(1, monthly));
            return (
              <li key={s.id} className={cn('rounded-lg border p-3', s.includes ? 'border-border' : 'border-dashed border-border opacity-60')}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Repeat size={16} className="text-info" /> {s.name}
                  </span>
                  <b className="num">{s.includes ? krw(cost) : '미포함'}</b>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  월 {krw(monthly)} · {s.note}
                  {s.includes && ` · ${breakeven}개월 이상 이용 시 구매가 더 저렴`}
                </p>
              </li>
            );
          })}
        </ul>
        <DataTag kind="demo" label="구독 요금·카탈로그는 데모 데이터" />
      </div>
      <div className="lg:col-span-3">
        <div className="h-60" role="img" aria-label="구독 누적 비용과 구매 가격 비교 그래프">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={c.grid} vertical={false} />
              <XAxis dataKey="m" stroke={c.axis} fontSize={11} tickFormatter={(m) => `${m}개월`} tickLine={false} />
              <YAxis stroke={c.axis} fontSize={11} width={48} tickFormatter={axisWon} tickLine={false} axisLine={false} />
              <ReferenceLine y={price} stroke={c.success} strokeDasharray="4 3" label={{ value: '구매가', fill: c.success, fontSize: 11, position: 'insideTopLeft' }} />
              <ReferenceLine x={months} stroke={c.axis} />
              {chartSubs.map((s, i) => (
                <Line key={s.id} dataKey={s.id} name={s.name} stroke={c.series[i]} strokeWidth={2} dot={false} isAnimationActive={false} />
              ))}
              <Tooltip
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="rounded-lg border px-3 py-2 text-xs" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}>
                      <p className="font-semibold">{label}개월 이용</p>
                      {payload.map((p) => (
                        <p key={String(p.dataKey)} className="num" style={{ color: p.color }}>
                          {p.name}: {krw(Number(p.value))}
                        </p>
                      ))}
                      <p className="num" style={{ color: c.success }}>구매: {krw(price)}</p>
                    </div>
                  ) : null
                }
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2">
          <p className="rounded-lg border border-border p-3">
            <b className="flex items-center gap-1 text-fg"><InfinityIcon size={13} /> 직접 구매 = 영구 이용권</b>
            한 번 결제하면 판매처 계정에서 계속 이용할 수 있습니다. 재설치·오프라인 플레이(DRM-free 제외 조건 있음)가 가능합니다.
          </p>
          <p className="rounded-lg border border-border p-3">
            <b className="flex items-center gap-1 text-fg"><Clock size={13} /> 구독 = 기간제 이용권</b>
            구독 기간 동안만 이용할 수 있고, 카탈로그에서 제외되면 구독 중이어도 플레이할 수 없습니다. 저장 데이터 이전 조건은 서비스별로 다릅니다.
          </p>
        </div>
      </div>
    </div>
  );
}

function ValueAnalysis({
  currentPrice,
  playtimeMain,
  playtimeComplete,
  rating,
  contentVolume,
  medianCostPerHour,
}: {
  currentPrice: number;
  playtimeMain: number | null;
  playtimeComplete: number | null;
  rating: number | null;
  contentVolume: string | null;
  medianCostPerHour: number | null;
}) {
  const [hours, setHours] = useState(playtimeMain ?? 20);
  const cph = currentPrice / Math.max(1, hours);
  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm">
          {[
            ['현재 구매 가격', krw(currentPrice)],
            ['이용자 평가', rating === null ? '데이터 미확보' : `긍정 ${rating}%`],
            ['메인 플레이 시간 (참고)', playtimeMain === null ? '데이터 미확보' : `약 ${playtimeMain}시간`],
            ['완전 공략 (참고)', playtimeComplete === null ? '데이터 미확보' : `약 ${playtimeComplete}시간`],
            ['콘텐츠 분량', contentVolume ?? '데이터 미확보'],
            ['카탈로그 중앙값', medianCostPerHour === null ? '데이터 미확보' : `${krw(medianCostPerHour)}/시간`],
          ].map(([l, v]) => (
            <div key={l} className="rounded-lg border border-border p-3">
              <p className="text-[11px] text-muted">{l}</p>
              <p className="num mt-1 font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <label className="block">
          <span className="label">
            나의 예상 플레이 시간: <b className="num text-fg">{hours}시간</b>
          </span>
          <input type="range" min={1} max={Math.max(playtimeComplete ?? 0, 100)} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="mt-2 w-full" aria-label="예상 플레이 시간" />
        </label>
      </div>
      <div className="flex flex-col justify-center rounded-xl border border-border bg-bg/40 p-5">
        <p className="label flex items-center gap-1.5">
          <Layers size={14} /> 시간당 게임 비용
        </p>
        <p className="num mt-2 text-4xl font-black">{krw(cph)}</p>
        <p className="mt-1 text-sm text-muted">
          {hours}시간 플레이 기준{medianCostPerHour !== null ? ` · 카탈로그 중앙값(${krw(medianCostPerHour)}/시간) 대비 ${cph <= medianCostPerHour ? '낮은 편' : '높은 편'}` : ' · 플레이 시간 통계가 없어 직접 입력한 시간으로 계산'}
        </p>
        <p className="mt-4 rounded-lg bg-elevated px-3 py-2 text-xs text-muted">
          예상 플레이 시간은 참고 지표이며 게임의 품질이나 재미와 같지 않습니다. 짧고 밀도 높은 게임이 더 큰 만족을 줄 수 있습니다. {playtimeMain === null ? '평균 플레이 시간은 허가된 데이터 출처가 없어 수집하지 않습니다.' : '플레이 시간·평가는 데모 데이터입니다.'}
        </p>
      </div>
    </div>
  );
}
