'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { BacktestMetrics, BacktestReport } from '@/lib/types';
import { axisWon, krw, pct } from '@/lib/format';
import { useChartColors } from '@/lib/chart';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/cn';

export function AccuracyCharts({ report }: { report: BacktestReport }) {
  const c = useChartColors();
  const [period, setPeriod] = useState<'test' | 'selection'>('test');
  const list = report[period];
  const models = list.filter((m) => ['A', 'B', 'C', 'D'].includes(m.modelId as string));
  const best = Math.min(...list.map((m) => m.mae));
  const calModel = list.find((m) => m.modelId === report.selectedModel)!;
  const tt = (children: React.ReactNode) => (
    <div className="rounded-lg border px-3 py-2 text-xs" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}>
      {children}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          ariaLabel="평가 구간"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'test', label: `검증 구간 (${report.testPeriod.from} ~ ${report.testPeriod.to})` },
            { value: 'selection', label: `선정 구간 (${report.selectionPeriod.from} ~ ${report.selectionPeriod.to})` },
          ]}
        />
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base min-w-[1100px]">
          <thead>
            <tr>
              <th>모델</th>
              <th className="text-right">예측 수</th>
              <th className="text-right">평균 절대 오차 (₩)</th>
              <th className="text-right">오차 (정상가 대비)</th>
              <th className="text-right">할인 발생 정확도</th>
              <th className="text-right">Brier 점수 ↓</th>
              <th className="text-right">할인 시점 오차</th>
              <th className="text-right">이력 1년 미만 MAE</th>
              <th className="text-right">이력 1년 이상 MAE</th>
              <th className="text-right">추천 따를 때 평균 절약</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m: BacktestMetrics) => (
              <tr key={String(m.modelId)} className={cn(m.modelId === report.selectedModel && 'bg-primary-soft/40')}>
                <td className="font-medium">
                  {m.label}
                  {m.modelId === report.selectedModel && <span className="ml-1.5 rounded bg-primary px-1 py-0.5 text-[10px] font-bold text-white">선정</span>}
                </td>
                <td className="num text-right">{m.n.toLocaleString()}</td>
                <td className={cn('num text-right', m.mae === best && 'font-bold text-success')}>{krw(m.mae)}</td>
                <td className="num text-right">{pct(m.maePct, 1)}</td>
                <td className="num text-right">{pct(m.directionAccuracy * 100, 1)}</td>
                <td className="num text-right">{m.brier.toFixed(3)}</td>
                <td className="num text-right">{m.timingErrorDays === null ? '—' : `${m.timingErrorDays.toFixed(1)}일 (n=${m.timingN})`}</td>
                <td className="num text-right">{m.shortHistoryMae === null ? '—' : krw(m.shortHistoryMae)}</td>
                <td className="num text-right">{m.longHistoryMae === null ? '—' : krw(m.longHistoryMae)}</td>
                <td className="num text-right">
                  {m.strategySavings === null ? '—' : `${krw(m.strategySavings).replace('무료', '₩0')} (${pct(m.strategySavingsPct ?? 0, 1)})`}
                  {m.waitShare !== null && m.waitShare > 0 && <span className="block text-[10px] text-subtle">대기 {pct(m.waitShare * 100)} · 성공 {pct((m.waitSuccessRate ?? 0) * 100)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <p className="font-semibold">30일 예상 최저가 평균 절대 오차</p>
          <p className="mb-3 text-xs text-muted">낮을수록 정확 · 기준선(현재가 유지, 작년 동기 반복) 포함</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={list.map((m) => ({ name: String(m.modelId) === 'naive' ? '현재가 유지' : String(m.modelId) === 'seasonal' ? '작년 동기' : `모델 ${m.modelId}`, mae: Math.round(m.mae), sel: m.modelId === report.selectedModel }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="name" stroke={c.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={c.axis} fontSize={11} width={48} tickFormatter={axisWon} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={({ active, payload }) => (active && payload?.length ? tt(<p className="num">{payload[0].payload.name}: {krw(payload[0].payload.mae)}</p>) : null)} />
                <Bar dataKey="mae" fill={c.primary} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <p className="font-semibold">가격 이력 길이별 오차</p>
          <p className="mb-3 text-xs text-muted">이력이 짧은 게임일수록 유사 게임 데이터(모델 C·D)의 효과가 큰지 확인</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={models.map((m) => ({ name: `모델 ${m.modelId}`, short: Math.round(m.shortHistoryMae ?? 0), long: Math.round(m.longHistoryMae ?? 0) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="name" stroke={c.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={c.axis} fontSize={11} width={48} tickFormatter={axisWon} tickLine={false} axisLine={false} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={({ active, payload }) => (active && payload?.length ? tt(<><p className="font-semibold">{payload[0].payload.name}</p><p className="num">1년 미만: {krw(payload[0].payload.short)}</p><p className="num">1년 이상: {krw(payload[0].payload.long)}</p></>) : null)} />
                <Bar dataKey="short" name="이력 1년 미만" fill={c.warning} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="long" name="이력 1년 이상" fill={c.info} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <p className="font-semibold">가격 하락 확률의 신뢰성 (보정 곡선) — 모델 {report.selectedModel}</p>
        <p className="mb-3 text-xs text-muted">대각선에 가까울수록 &lsquo;70%라고 예측한 경우 실제로 약 70% 하락&rsquo;처럼 확률이 믿을 만하다는 뜻입니다. 점 크기 = 표본 수.</p>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-72 lg:col-span-2">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid stroke={c.grid} />
                <XAxis type="number" dataKey="predicted" domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} stroke={c.axis} fontSize={11} name="예측 확률" />
                <YAxis type="number" dataKey="observed" domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} stroke={c.axis} fontSize={11} width={44} name="실제 비율" />
                <ZAxis type="number" dataKey="count" range={[40, 400]} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke={c.axis} strokeDasharray="4 4" />
                <Tooltip content={({ active, payload }) => (active && payload?.length ? tt(<><p className="font-semibold">구간 {payload[0].payload.bin}</p><p className="num">평균 예측 {Math.round(payload[0].payload.predicted * 100)}%</p><p className="num">실제 하락 {Math.round(payload[0].payload.observed * 100)}%</p><p className="num">표본 {payload[0].payload.count}건</p></>) : null)} />
                <Scatter data={calModel.calibration.filter((b) => b.count > 0)} fill={c.primary} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="table-base text-xs">
              <thead>
                <tr>
                  <th>예측 구간</th>
                  <th className="text-right">평균 예측</th>
                  <th className="text-right">실제</th>
                  <th className="text-right">n</th>
                </tr>
              </thead>
              <tbody>
                {calModel.calibration.map((b) => (
                  <tr key={b.bin}>
                    <td>{b.bin}</td>
                    <td className="num text-right">{b.count ? `${Math.round(b.predicted * 100)}%` : '—'}</td>
                    <td className="num text-right">{b.count ? `${Math.round(b.observed * 100)}%` : '—'}</td>
                    <td className="num text-right">{b.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
