'use client';

import { useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { OpportunityView, PredictionCurvePoint, PricePoint } from '@/lib/types';
import { fromDay, toDay } from '@/lib/date';
import { krw } from '@/lib/format';
import { STORES } from '@/lib/stores';
import { useChartColors } from '@/lib/chart';
import { Segmented } from '@/components/ui/segmented';
import { useDataMode } from '@/components/providers/ModeProvider';

type Range = '30' | '90' | '365' | 'all';

interface Row {
  x: number;
  actual?: number;
  discount?: number;
  store?: string;
  pred?: number;
  band?: [number, number];
  p10?: number;
  p90?: number;
}

const manwon = (v: number) => (v === 0 ? '0' : v >= 10000 ? `${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}만` : `${Math.round(v / 1000)}천`);

export function PriceChart({
  history,
  saleWindows,
  curve,
  opportunities,
  today,
  basePrice,
  atlPrice,
  currentPrice,
}: {
  history: PricePoint[];
  saleWindows: { start: string; end: string; discount: number; label?: string }[];
  curve: PredictionCurvePoint[];
  opportunities: OpportunityView[];
  today: string;
  basePrice: number;
  atlPrice: number;
  currentPrice: number;
}) {
  const [range, setRange] = useState<Range>('365');
  const [showPred, setShowPred] = useState(true);
  const c = useChartColors();
  const live = useDataMode().mode === 'live';
  const todayN = toDay(today);
  const futureDays = 90;

  const { data, windows, opps, minX, maxX } = useMemo(() => {
    const from = range === 'all' ? -Infinity : todayN - Number(range);
    const rows: Row[] = history.filter((p) => toDay(p.date) >= from).map((p) => ({ x: toDay(p.date), actual: p.price, discount: p.discount, store: p.store }));
    if (rows.length && showPred) {
      const last = rows[rows.length - 1];
      last.pred = last.actual;
      last.band = [last.actual!, last.actual!];
      for (const pt of curve.slice(0, futureDays)) {
        rows.push({ x: toDay(pt.date), pred: pt.mean, band: [pt.p10, pt.p90], p10: pt.p10, p90: pt.p90 });
      }
    }
    const minX = rows.length ? rows[0].x : todayN;
    const maxX = rows.length ? rows[rows.length - 1].x : todayN;
    const windows = saleWindows.filter((w) => toDay(w.end) >= minX).map((w) => ({ ...w, x1: Math.max(minX, toDay(w.start)), x2: Math.min(todayN, toDay(w.end)) }));
    const opps = showPred
      ? opportunities
          .filter((o) => o.kind !== 'regular' && toDay(o.start) <= todayN + futureDays)
          .map((o) => ({ ...o, x1: toDay(o.start), x2: Math.min(todayN + futureDays, toDay(o.end)) }))
      : [];
    return { data: rows, windows, opps, minX, maxX };
  }, [history, curve, saleWindows, opportunities, range, showPred, todayN]);

  const span = maxX - minX;
  const tickFmt = (x: number) => {
    const iso = fromDay(x);
    const [y, m, d] = iso.split('-');
    return span > 500 ? `${y.slice(2)}.${Number(m)}` : `${Number(m)}/${Number(d)}`;
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented<Range>
          ariaLabel="기간 선택"
          size="sm"
          value={range}
          onChange={setRange}
          options={[
            { value: '30', label: '최근 30일' },
            { value: '90', label: '최근 90일' },
            { value: '365', label: '최근 1년' },
            { value: 'all', label: '전체 기록' },
          ]}
        />
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={showPred} onChange={(e) => setShowPred(e.target.checked)} className="accent-[rgb(var(--primary))]" />
          향후 90일 예측 표시
        </label>
      </div>
      <div className="h-[320px] w-full sm:h-[380px]" role="img" aria-label="과거 가격 변동 및 미래 가격 예측 그래프">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis dataKey="x" type="number" domain={[minX, maxX]} tickFormatter={tickFmt} stroke={c.axis} fontSize={11} tickLine={false} minTickGap={28} />
            <YAxis
              domain={[0, Math.ceil((basePrice * 1.08) / 1000) * 1000]}
              tickFormatter={manwon}
              stroke={c.axis}
              fontSize={11}
              width={44}
              tickLine={false}
              axisLine={false}
            />
            {windows.map((w, i) => (
              <ReferenceArea key={`w${i}`} x1={w.x1} x2={w.x2 + 0.9} fill={c.sale} fillOpacity={1} ifOverflow="hidden" />
            ))}
            {opps.map((o, i) => (
              <ReferenceArea
                key={`o${i}`}
                x1={o.x1}
                x2={o.x2}
                fill={o.status === 'confirmed' ? c.warning : c.primary}
                fillOpacity={0.07}
                stroke={o.status === 'confirmed' ? c.warning : c.primary}
                strokeOpacity={0.6}
                strokeDasharray={o.status === 'confirmed' ? undefined : '4 3'}
                ifOverflow="hidden"
              />
            ))}
            <ReferenceLine y={basePrice} stroke={c.axis} strokeDasharray="2 4" strokeOpacity={0.6} label={{ value: '정상가', position: 'insideTopLeft', fill: c.axis, fontSize: 10 }} />
            <ReferenceLine y={atlPrice} stroke={c.success} strokeDasharray="2 4" strokeOpacity={0.8} label={{ value: '역대 최저가', position: 'insideBottomLeft', fill: c.success, fontSize: 10 }} />
            {showPred && <Area type="stepAfter" dataKey="band" stroke="none" fill={c.band} fillOpacity={0.16} isAnimationActive={false} connectNulls={false} />}
            <Line type="stepAfter" dataKey="actual" stroke={c.actual} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} name="실제 가격" />
            {showPred && <Line type="stepAfter" dataKey="pred" stroke={c.primary} strokeWidth={2.2} strokeDasharray="6 4" dot={false} isAnimationActive={false} connectNulls={false} name="예상 최저가" />}
            <ReferenceLine x={todayN} stroke={c.text} strokeOpacity={0.7} label={{ value: '오늘', position: 'top', fill: c.text, fontSize: 11 }} />
            <Tooltip
              cursor={{ stroke: c.axis, strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as Row;
                const date = fromDay(r.x);
                const isFuture = r.x > todayN;
                const w = windows.find((x) => r.x >= x.x1 && r.x <= x.x2);
                const o = opps.find((x) => r.x >= x.x1 && r.x <= x.x2);
                return (
                  <div className="rounded-lg border px-3 py-2 text-xs shadow-lg" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}>
                    <p className="num mb-1 font-semibold">
                      {date} {isFuture ? <span style={{ color: c.primary }}>· 예측</span> : r.x === todayN ? '· 오늘' : '· 실제 관측'}
                    </p>
                    {!isFuture && r.actual !== undefined && (
                      <>
                        <p className="num">
                          가격 <b>{krw(r.actual)}</b>
                        </p>
                        <p className="num">할인율 {r.discount ? `${r.discount}%` : '없음 (정상가)'}</p>
                        {r.store && <p>최저가 판매처 {STORES[r.store as keyof typeof STORES]?.name ?? r.store}</p>}
                        {w?.label && r.discount ? <p style={{ color: c.success }}>{w.label}</p> : null}
                      </>
                    )}
                    {isFuture && r.pred !== undefined && (
                      <>
                        <p className="num" style={{ color: c.primary }}>
                          오늘~이 날짜 예상 최저가 <b>{krw(r.pred)}</b>
                        </p>
                        <p className="num">
                          예상 범위 {krw(r.p10)} ~ {krw(r.p90)}
                        </p>
                        <p className="num">예상 할인율 {Math.round((1 - r.pred / basePrice) * 100)}% (정상가 대비)</p>
                        {o && (
                          <p style={{ color: o.status === 'confirmed' ? c.warning : c.primary }}>
                            {o.label} ({o.status === 'confirmed' ? '확정' : '예측'} 일정)
                          </p>
                        )}
                        <p className="mt-1 opacity-70">{live ? '규칙 기반 예측' : '시뮬레이션 값'} · 실제 가격을 보장하지 않음</p>
                      </>
                    )}
                  </div>
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-5" style={{ background: c.actual }} /> 실제 가격 (실선)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed" style={{ borderColor: c.primary }} /> 예측: 오늘부터 해당 날짜까지 예상 최저가 (점선)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm" style={{ background: c.band, opacity: 0.25 }} /> 예상 가격 범위 10~90%
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm" style={{ background: c.sale, outline: `1px solid ${c.success}55` }} /> 과거 할인 기간
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border" style={{ borderColor: c.warning }} /> 확정 행사
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border border-dashed" style={{ borderColor: c.primary }} /> 예측 행사
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-0.5" style={{ background: c.text }} /> 현재 시점
        </li>
      </ul>
      <p className="mt-2 text-xs text-subtle">
        현재 최저가 {krw(currentPrice)} · 1년 이전 구간은 주 단위 최저가로 축약 표시 · {live ? '출처: Steam 한국 스토어 (GAME FIT 수집, 일 단위 최저가)' : '모든 가격은 데모 데이터'}
      </p>
    </div>
  );
}
