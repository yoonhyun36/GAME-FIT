import type { HorizonPrediction } from '@/lib/types';
import { krw, pct, prob } from '@/lib/format';
import { formatRange } from '@/lib/date';
import { cn } from '@/lib/cn';

function ConfBar({ v }: { v: number }) {
  const level = v >= 70 ? '높음' : v >= 45 ? '보통' : '낮음';
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-elevated">
        <div className={cn('h-full rounded-full', v >= 70 ? 'bg-success' : v >= 45 ? 'bg-info' : 'bg-warning')} style={{ width: `${v}%` }} />
      </div>
      <span className="num w-14 text-right">
        {level} <span className="text-subtle">{v}</span>
      </span>
    </div>
  );
}

export function PredictionTable({ horizons, currentPrice }: { horizons: HorizonPrediction[]; currentPrice: number }) {
  const rows: { label: string; hint?: string; render: (h: HorizonPrediction) => React.ReactNode }[] = [
    { label: '예상 최저가', hint: '기간 전체 누적 최저가의 기댓값', render: (h) => <b className={cn(h.expectedMin < currentPrice && 'text-primary')}>{krw(h.expectedMin)}</b> },
    { label: '예상 가격 범위', hint: '10~90% 구간', render: (h) => <span className="text-muted">{h.rangeLow === h.rangeHigh ? krw(h.rangeLow) : `${krw(h.rangeLow)} ~ ${krw(h.rangeHigh)}`}</span> },
    { label: '예상 할인율', hint: '정상가 대비', render: (h) => pct(h.expectedDiscount) },
    { label: '현재가보다 저렴해질 확률', render: (h) => prob(h.probCheaper) },
    { label: '역대 최저가 갱신 가능성', render: (h) => prob(h.probNewAtl) },
    { label: '예상 절약 금액', render: (h) => <span className={cn(h.expectedSavings > 0 && 'text-success')}>{h.expectedSavings > 0 ? krw(h.expectedSavings) : '₩0'}</span> },
    { label: '가장 유력한 할인 시기', render: (h) => (h.bestWindow ? <span className="text-xs">{formatRange(h.bestWindow.start, h.bestWindow.end)}</span> : <span className="text-subtle">-</span>) },
    { label: '예측 신뢰도', hint: '데이터 충분도 기반', render: (h) => <ConfBar v={h.confidence} /> },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="table-base min-w-[560px]">
        <thead>
          <tr>
            <th className="w-48">항목</th>
            {horizons.map((h) => (
              <th key={h.days} className="text-right">
                향후 {h.days}일
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                <span className="font-medium">{r.label}</span>
                {r.hint && <span className="block text-[11px] text-subtle">{r.hint}</span>}
              </td>
              {horizons.map((h) => (
                <td key={h.days} className="num text-right">
                  {r.render(h)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
