'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { GameSummary, Recommendation } from '@/lib/types';
import { horizonFor } from '@/lib/recommend';
import { krw, prob } from '@/lib/format';
import { formatRange } from '@/lib/date';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/inputs';
import { RecBadge } from '@/components/game/RecBadge';
import { GameCover } from '@/components/game/GameCover';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/cn';

type Sort = 'savings' | 'prob' | 'atl' | 'confidence';

export function PredictionBoard({ games }: { games: GameSummary[] }) {
  const [h, setH] = useState(30);
  const [rec, setRec] = useState<'all' | Recommendation>('all');
  const [sort, setSort] = useState<Sort>('savings');
  const rows = useMemo(() => {
    const list = games
      .map((g) => ({ g, p: horizonFor(g.horizons, h) }))
      .filter(({ g }) => rec === 'all' || g.recommendation.status === rec);
    const key = { savings: (x: (typeof list)[number]) => x.p.expectedSavings, prob: (x: (typeof list)[number]) => x.p.probCheaper, atl: (x: (typeof list)[number]) => x.p.probNewAtl, confidence: (x: (typeof list)[number]) => x.p.confidence }[sort];
    return list.sort((a, b) => key(b) - key(a));
  }, [games, h, rec, sort]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented ariaLabel="예측 기간" size="sm" value={h} onChange={setH} options={[7, 30, 60, 90].map((d) => ({ value: d, label: `향후 ${d}일` }))} />
        <Segmented<'all' | Recommendation>
          ariaLabel="추천 상태"
          size="sm"
          value={rec}
          onChange={setRec}
          options={[
            { value: 'all', label: '전체' },
            { value: 'buy_now', label: '지금 구매' },
            { value: 'either', label: '모두 합리적' },
            { value: 'wait', label: '할인 대기' },
            { value: 'insufficient', label: '예측 보류' },
          ]}
        />
        <Select aria-label="정렬" className="ml-auto h-8 w-auto text-xs" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="savings">예상 절약 금액 높은 순</option>
          <option value="prob">추가 할인 가능성 높은 순</option>
          <option value="atl">역대 최저가 갱신 가능성 순</option>
          <option value="confidence">예측 신뢰도 높은 순</option>
        </Select>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="조건에 맞는 게임이 없습니다" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base min-w-[980px]">
            <thead>
              <tr>
                <th>게임</th>
                <th className="text-right">현재 최저가</th>
                <th className="text-right">예상 최저가 ({h}일)</th>
                <th className="text-right">예상 범위</th>
                <th className="text-right">저렴해질 확률</th>
                <th className="text-right">역대 최저가 갱신</th>
                <th className="text-right">예상 절약</th>
                <th>유력 할인 시기</th>
                <th className="text-right">신뢰도</th>
                <th>추천 ({h}일)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ g, p }) => {
                if (!g.predictionAvailable) {
                  return (
                    <tr key={g.id}>
                      <td>
                        <Link href={`/game/${g.id}`} className="flex items-center gap-2 hover:text-primary">
                          <span className="w-14 shrink-0">
                            <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
                          </span>
                          <span className="max-w-[200px] truncate font-medium">{g.title}</span>
                        </Link>
                      </td>
                      <td className="num text-right">{krw(g.currentPrice)}</td>
                      <td colSpan={7} className="text-xs text-muted">예측 보류 — 가격 이력 {g.historyDays}일 (최소 기준 미달). 근거 없는 예측은 표시하지 않습니다.</td>
                      <td><RecBadge status="insufficient" /></td>
                    </tr>
                  );
                }
                const status = p.days === 30 ? g.recommendation.status : p.expectedSavings / g.currentPrice >= 0.15 && p.probCheaper >= 0.5 ? 'wait' : g.isAtl || p.probCheaper < 0.4 ? 'buy_now' : 'either';
                return (
                  <tr key={g.id}>
                    <td>
                      <Link href={`/game/${g.id}`} className="flex items-center gap-2 hover:text-primary">
                        <span className="w-14 shrink-0">
                          <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
                        </span>
                        <span className="max-w-[200px] truncate font-medium">{g.title}</span>
                      </Link>
                    </td>
                    <td className="num text-right">{krw(g.currentPrice)}</td>
                    <td className="num text-right font-bold text-primary">{krw(p.expectedMin)}</td>
                    <td className="num text-right text-xs text-muted">{p.rangeLow === p.rangeHigh ? '-' : `${krw(p.rangeLow)}~${krw(p.rangeHigh)}`}</td>
                    <td className="num text-right">{prob(p.probCheaper)}</td>
                    <td className="num text-right">{prob(p.probNewAtl)}</td>
                    <td className={cn('num text-right', p.expectedSavings > 0 && 'text-success')}>{p.expectedSavings > 0 ? krw(p.expectedSavings) : '₩0'}</td>
                    <td className="num whitespace-nowrap text-xs text-muted">{p.bestWindow ? formatRange(p.bestWindow.start, p.bestWindow.end) : '-'}</td>
                    <td className="num text-right text-xs">
                      <span className={p.confidence >= 70 ? 'text-success' : p.confidence >= 45 ? 'text-info' : 'text-warning'}>{p.confidence >= 70 ? '높음' : p.confidence >= 45 ? '보통' : '낮음'}</span>
                    </td>
                    <td>
                      <RecBadge status={status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-subtle">30일 외 기간의 추천은 같은 규칙을 해당 기간 예측에 적용한 값입니다. 모든 수치는 가상 데이터 기반 시뮬레이션입니다.</p>
    </div>
  );
}
