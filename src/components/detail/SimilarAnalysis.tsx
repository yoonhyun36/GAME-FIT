'use client';

import Link from 'next/link';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SimilarAnalysis as SA } from '@/lib/types';
import { krw, pct } from '@/lib/format';
import { useChartColors } from '@/lib/chart';
import { GameCover } from '@/components/game/GameCover';

export function SimilarAnalysisView({ data, title, currentAgeMonths }: { data: SA; title: string; currentAgeMonths: number }) {
  const c = useChartColors();
  const chart = data.lifecycle.map((p) => ({ ...p, band: p.similarLow !== undefined ? [p.similarLow, p.similarHigh] : undefined }));
  if (!data.games.length) {
    return <p className="text-sm text-muted">유사도 기준(30% 이상)을 만족하는 비교 게임이 없어 시장 전체 데이터를 사전 정보로 사용했습니다.</p>;
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-5 [&>*]:min-w-0">
        <div className="lg:col-span-2">
          <p className="label mb-2">가격 예측에 활용된 유사 게임</p>
          <ul className="space-y-2">
            {data.games.map((g, i) => (
              <li key={g.id} className="rounded-lg border border-border p-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-16 shrink-0">
                    <GameCover title={g.title} hue={g.coverHue} size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/game/${g.id}`} className="truncate text-sm font-medium hover:text-primary">
                        <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c.series[i % c.series.length] }} />
                        {g.title}
                      </Link>
                      <span className="num shrink-0 text-sm font-bold text-primary">{Math.round(g.similarity * 100)}%</span>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-elevated">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${g.similarity * 100}%` }} />
                    </div>
                    <p className="num mt-1 text-[11px] text-muted">
                      평균 할인 {pct(g.avgDiscount)} · 최대 {g.maxDiscount}% · 연 {g.discountFrequency.toFixed(1)}회
                    </p>
                  </div>
                </div>
                {g.reasons.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {g.reasons.map((r) => (
                      <span key={r} className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-muted">
                        {r}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-subtle">
            유사도 = 퍼블리셔·개발사·시리즈·장르·출시가·경과 기간·판매 규모·리뷰 규모·플랫폼·할인 패턴의 가중 합. 데이터가 없는 요소는 제외 후 정규화.
          </p>
        </div>
        <div className="lg:col-span-3">
          <p className="label mb-2">출시 이후 경과 기간별 누적 최저가 (출시 정상가 대비 %)</p>
          <div className="h-72" role="img" aria-label="출시 후 경과 기간별 가격 변동 비교 그래프">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="month" stroke={c.axis} fontSize={11} tickLine={false} tickFormatter={(m) => `${m}개월`} />
                <YAxis stroke={c.axis} fontSize={11} width={40} tickLine={false} axisLine={false} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Area dataKey="band" stroke="none" fill={c.primary} fillOpacity={0.08} isAnimationActive={false} connectNulls />
                {data.games.map((g, i) => (
                  <Line key={g.id} dataKey={g.id} stroke={c.series[i % c.series.length]} strokeOpacity={0.55} strokeWidth={1.2} dot={false} isAnimationActive={false} connectNulls name={g.title} />
                ))}
                <Line dataKey="similarAvg" stroke={c.primary} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 2 }} isAnimationActive={false} connectNulls name="유사 게임 가중 평균" />
                <Line dataKey="target" stroke={c.actual} strokeWidth={2.6} dot={{ r: 3 }} isAnimationActive={false} connectNulls name={title} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="rounded-lg border px-3 py-2 text-xs" style={{ background: c.tooltipBg, borderColor: c.tooltipBorder, color: c.text }}>
                        <p className="mb-1 font-semibold">출시 후 {label}개월까지 누적 최저가</p>
                        {payload
                          .filter((p) => p.dataKey !== 'band' && p.value !== undefined)
                          .map((p) => (
                            <p key={String(p.dataKey)} className="num" style={{ color: p.color }}>
                              {p.name}: {Math.round(Number(p.value))}%
                            </p>
                          ))}
                      </div>
                    );
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <li className="flex items-center gap-1.5"><span className="h-0.5 w-5" style={{ background: c.actual }} />{title} (현재 {Math.floor(currentAgeMonths)}개월차)</li>
            <li className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed" style={{ borderColor: c.primary }} />유사 게임 가중 평균</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm" style={{ background: c.primary, opacity: 0.15 }} />유사 게임 최소~최대</li>
          </ul>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="table-base min-w-[640px]">
          <thead>
            <tr>
              <th>출시 후</th>
              <th className="text-right">평균 할인율 (이 게임)</th>
              <th className="text-right">평균 할인율 (유사 게임)</th>
              <th className="text-right">할인 일수 비율 (이 게임 / 유사)</th>
              <th className="text-right">누적 최저가 (이 게임 / 유사)</th>
            </tr>
          </thead>
          <tbody>
            {data.targetStats.map((t, i) => {
              const s = data.similarStats[i];
              const f = (v: number | null, mul = 1) => (v === null ? '—' : `${Math.round(v * mul)}%`);
              return (
                <tr key={t.month}>
                  <td className="num font-medium">{t.month}개월</td>
                  <td className="num text-right">{t.observed ? f(t.avgDiscount) : <span className="text-subtle">미도달·미관측</span>}</td>
                  <td className="num text-right">{f(s.avgDiscount)}</td>
                  <td className="num text-right">
                    {f(t.saleDayRatio, 100)} / {f(s.saleDayRatio, 100)}
                  </td>
                  <td className="num text-right">
                    {f(t.cumulativeMinPct)} / {f(s.cumulativeMinPct)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-subtle">평균 할인율은 각 구간(이전 시점~해당 시점)에서 할인 중이던 날의 평균입니다. &lsquo;—&rsquo;는 데이터가 없는 구간으로 임의로 채우지 않았습니다.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border p-4">
          <p className="font-semibold">이 게임과 유사 게임의 가격 패턴 차이</p>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            {data.differences.map((d) => (
              <li key={d} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-subtle" />
                {d}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-primary/40 bg-primary-soft/40 p-4">
          <p className="font-semibold">유사 게임 데이터가 최종 예측에 미친 영향</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-card p-2">
              <dt className="text-[11px] text-muted">자체 기록만 (모델 A)</dt>
              <dd className="num mt-1 font-bold">{krw(data.influence.ownOnlyMin30)}</dd>
            </div>
            <div className="rounded-md bg-card p-2">
              <dt className="text-[11px] text-muted">유사 게임 제외</dt>
              <dd className="num mt-1 font-bold">{krw(data.influence.withoutSimilarMin30)}</dd>
            </div>
            <div className="rounded-md bg-card p-2 ring-1 ring-primary">
              <dt className="text-[11px] text-muted">최종 예측</dt>
              <dd className="num mt-1 font-bold text-primary">{krw(data.influence.finalMin30)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted">30일 예상 최저가 기준 · 유사 게임 데이터 반영 비중 {Math.round(data.influence.weightSimilar * 100)}%</p>
          <p className="mt-2 text-sm">{data.influence.summary}</p>
        </div>
      </div>
    </div>
  );
}
