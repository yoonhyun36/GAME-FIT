'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, ErrorBar, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Target } from 'lucide-react';
import type { PredictionResult } from '@/lib/types';
import { axisWon, krw, prob } from '@/lib/format';
import { addDays, formatKDate, formatRange } from '@/lib/date';
import { horizonFor, recommend, type RecInput } from '@/lib/recommend';
import { daysToReach, probReach, requiredDiscount } from '@/lib/predictionMath';
import { useChartColors } from '@/lib/chart';
import { useApp } from '@/components/providers/AppStore';
import { Segmented } from '@/components/ui/segmented';
import { Input } from '@/components/ui/inputs';
import { Button } from '@/components/ui/button';
import { RecBadge } from '@/components/game/RecBadge';

const WAITS = [0, 7, 30, 60, 90] as const;

export function WaitAnalysis({ id, title, prediction, input }: { id: string; title: string; prediction: PredictionResult; input: RecInput }) {
  const { state, hydrated, isWished, toggleWish, patchWish } = useApp();
  const c = useChartColors();
  const [wait, setWait] = useState<number>(30);
  useEffect(() => {
    if (hydrated && WAITS.includes(state.settings.maxWait as (typeof WAITS)[number])) setWait(state.settings.maxWait);
  }, [hydrated, state.settings.maxWait]);
  const cur = prediction.currentPrice;
  const h = wait === 0 ? null : horizonFor(prediction.horizons, wait);
  const rec = h ? recommend(input, h) : null;

  const chartData = WAITS.map((w) => {
    if (w === 0) return { name: '즉시', value: cur, err: [0, 0] as [number, number], w };
    const x = horizonFor(prediction.horizons, w);
    return { name: `${w}일`, value: x.expectedMin, err: [x.expectedMin - x.rangeLow, x.rangeHigh - x.expectedMin] as [number, number], w };
  });

  const wish = state.wishlist.find((x) => x.id === id);
  const [target, setTarget] = useState<string>('');
  useEffect(() => {
    if (wish?.targetPrice) setTarget(String(wish.targetPrice));
  }, [wish?.targetPrice]);
  const targetNum = Number(target.replace(/[^0-9]/g, ''));
  const reach = useMemo(() => {
    if (!targetNum) return null;
    return {
      p: [7, 30, 60, 90, 180].map((d) => ({ d, p: probReach(prediction, targetNum, d) })),
      days: daysToReach(prediction, targetNum, 0.5),
      need: requiredDiscount(prediction.basePrice, targetNum),
    };
  }, [targetNum, prediction]);

  return (
    <div className="grid gap-5 lg:grid-cols-5 [&>*]:min-w-0">
      <div className="lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="label">얼마나 기다릴 수 있나요?</span>
          <Segmented
            ariaLabel="구매 대기 기간"
            value={wait}
            onChange={setWait}
            options={WAITS.map((w) => ({ value: w, label: w === 0 ? '즉시 구매' : `${w}일` }))}
          />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="예상 최저가" value={krw(h ? h.expectedMin : cur)} accent={!!h && h.expectedMin < cur} />
          <Metric label="예상 절약 금액" value={krw(h ? h.expectedSavings : 0).replace('무료', '₩0')} tone="success" />
          <Metric label="추가 할인 가능성" value={h ? prob(h.probCheaper) : '-'} />
          <Metric
            label="추천 구매 시점"
            value={
              !h
                ? '오늘'
                : rec?.status === 'buy_now'
                  ? '지금'
                  : h.bestWindow
                    ? formatRange(h.bestWindow.start, h.bestWindow.end)
                    : `${formatKDate(addDays(input.today, Math.round(h.days / 2)), { year: false })} 전후`
            }
            small
          />
        </div>
        {rec && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <RecBadge status={rec.status} />
            <span className="text-muted">{rec.headline}</span>
          </div>
        )}
        {!h && <p className="mt-3 text-sm text-muted">즉시 구매 시 현재 최저가 {krw(cur)}를 지불합니다. 기간을 선택하면 기다릴 때의 예상 가격과 비교할 수 있습니다.</p>}
        <div className="mt-4 h-56" role="img" aria-label="대기 기간별 현재 가격 대비 예상 최저가 비교 그래프">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={c.grid} vertical={false} />
              <XAxis dataKey="name" stroke={c.axis} fontSize={12} tickLine={false} />
              <YAxis stroke={c.axis} fontSize={11} width={48} tickLine={false} axisLine={false} tickFormatter={axisWon} domain={[0, 'auto']} />
              <ReferenceLine y={cur} stroke={c.danger} strokeDasharray="4 3" label={{ value: `현재가 ${krw(cur)}`, position: 'insideTopRight', fill: c.danger, fontSize: 11 }} />
              <Tooltip
                cursor={{ fill: c.grid, opacity: 0.4 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const r = payload[0].payload as (typeof chartData)[number];
                  return (
                    <div className="rounded-lg border px-3 py-2 text-xs" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}>
                      <p className="font-semibold">{r.w === 0 ? '즉시 구매' : `${r.w}일 대기 시`}</p>
                      <p className="num">예상 최저가 {krw(r.value)}</p>
                      {r.w > 0 && (
                        <p className="num opacity-80">
                          범위 {krw(r.value - r.err[0])} ~ {krw(r.value + r.err[1])}
                        </p>
                      )}
                      <p className="num" style={{ color: c.success }}>
                        절약 {krw(cur - r.value).replace('무료', '₩0')}
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={56}>
                {chartData.map((d) => (
                  <Cell key={d.w} fill={d.w === 0 ? c.axis : c.primary} fillOpacity={d.w === wait ? 1 : 0.35} />
                ))}
                <ErrorBar dataKey="err" width={6} stroke={c.text} strokeOpacity={0.5} />
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-subtle">막대: 대기 기간별 예상 최저가 · 오차 막대: 예상 범위(10~90%) · 빨간 점선: 현재 가격</p>
      </div>

      <div className="rounded-xl border border-border bg-bg/40 p-4 lg:col-span-2">
        <p className="flex items-center gap-1.5 font-semibold">
          <Target size={16} className="text-primary" /> 희망 구매 가격 분석
        </p>
        <p className="mt-1 text-xs text-muted">원하는 가격을 입력하면 해당 가격에 도달할 가능성과 예상 기간을 계산합니다.</p>
        <div className="mt-3 flex gap-2">
          <Input inputMode="numeric" aria-label="희망 구매 가격" placeholder={`예: ${Math.round(cur * 0.8)}`} value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            { l: '역대 최저가', v: prediction.atlPrice },
            { l: '30일 예상', v: horizonFor(prediction.horizons, 30).expectedMin },
            { l: '현재가 -20%', v: Math.round((cur * 0.8) / 100) * 100 },
          ].map((s) => (
            <button key={s.l} type="button" onClick={() => setTarget(String(s.v))} className="focus-ring rounded-full border border-border px-2 py-0.5 text-xs text-muted hover:text-fg">
              {s.l} {krw(s.v)}
            </button>
          ))}
        </div>
        {reach && (
          <div className="mt-4 space-y-2 text-sm">
            {targetNum >= cur ? (
              <p className="rounded-lg bg-success-soft px-3 py-2 text-success">현재 가격({krw(cur)})이 이미 희망 가격 이하입니다.</p>
            ) : (
              <>
                <p className="text-muted">
                  정상가 대비 <b className="text-fg">{reach.need}%</b> 이상 할인이 필요합니다.
                </p>
                <ul className="space-y-1.5">
                  {reach.p.map((x) => (
                    <li key={x.d} className="flex items-center gap-2">
                      <span className="w-14 text-xs text-muted">{x.d}일 이내</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(x.p * 100)}%` }} />
                      </div>
                      <span className="num w-10 text-right text-xs font-semibold">{prob(x.p)}</span>
                    </li>
                  ))}
                </ul>
                <p className="rounded-lg bg-elevated px-3 py-2">
                  {reach.days !== null ? (
                    <>
                      도달 가능성이 50%를 넘는 예상 시점: <b className="text-primary">약 {reach.days}일 후</b> ({formatKDate(addDays(input.today, reach.days), { year: false })})
                    </>
                  ) : (
                    <>향후 180일 안에 도달 가능성이 50%를 넘지 않을 것으로 예상됩니다.</>
                  )}
                </p>
              </>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() => {
                if (!isWished(id)) toggleWish(id, cur);
                setTimeout(() => patchWish(id, { targetPrice: targetNum, alerts: { ...(wish?.alerts ?? { priceDrop: true, targetReached: true, newAtl: true, saleEnding: true, morePredicted: false, predictionChanged: false }), targetReached: true } }), 0);
              }}
            >
              {wish?.targetPrice === targetNum ? '희망 가격 알림 설정됨' : `${krw(targetNum)} 도달 시 알림 받기`}
            </Button>
            <p className="text-[11px] text-subtle">확률은 가상 데이터 기반 시뮬레이션입니다 · {title}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Metric({ label, value, tone, accent, small }: { label: string; value: string; tone?: 'success'; accent?: boolean; small?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-bg/40 p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`num mt-1 font-bold ${small ? 'text-sm' : 'text-lg'} ${tone === 'success' ? 'text-success' : accent ? 'text-primary' : ''}`}>{value}</p>
    </div>
  );
}
