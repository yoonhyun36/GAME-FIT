import { formatSaleEnd } from '@/lib/dateTime';
import Link from 'next/link';
import type { GameSummary } from '@/lib/types';
import { krw, prob } from '@/lib/format';
import { formatRange } from '@/lib/date';
import { horizonFor } from '@/lib/recommend';
import { GameCover } from './GameCover';
import { DiscountBadge } from './Price';
import { RecBadge } from './RecBadge';
import { WishlistButton } from './WishlistButton';
import { PredLabel } from './GameCard';
import { cn } from '@/lib/cn';

/** 데이터 밀도가 높은 목록형 행 (탐색·예측 페이지 공용) */
export function GameRow({ g, horizon = 30 }: { g: GameSummary; horizon?: number }) {
  const h = horizonFor(g.horizons, horizon);
  return (
    <li className="card relative grid grid-cols-[88px_1fr_auto] items-center gap-3 p-3 transition-colors hover:border-primary/50 md:grid-cols-[120px_minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto] md:gap-4">
      <Link href={`/game/${g.id}`} className="focus-ring absolute inset-0 rounded-xl" aria-label={`${g.title} 상세 보기`} />
      <div className="pointer-events-none">
        <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
      </div>
      <div className="pointer-events-none min-w-0">
        <p className="truncate font-semibold">{g.title}</p>
        <p className="truncate text-xs text-subtle">
          {g.releaseDate.slice(0, 4)} · {g.developer} · {g.genres.join(', ')}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <RecBadge status={g.recommendation.status} />
          {g.isAtl && g.currentDiscount > 0 && g.priceStatus === 'ok' && (g.dataMode === 'demo' || g.historyDays >= 30) && (
            <span className="text-[11px] font-medium text-success">{g.dataMode === 'live' ? '수집 기간 최저가' : '역대 최저가'}</span>
          )}
          {g.predictionAvailable && g.dataStatus !== 'sufficient' && <span className="text-[11px] text-warning">{g.dataStatus === 'insufficient' ? '데이터 부족' : '데이터 제한적'}</span>}
          {g.priceStale && <span className="text-[11px] text-danger">가격 갱신 지연</span>}
        </div>
        {/* 모바일 가격 */}
        <div className="mt-1 flex items-center gap-1.5 md:hidden">
          {g.priceStatus === 'ok' ? (
            <>
              <DiscountBadge pct={g.currentDiscount} className="text-[10px]" />
              <span className="num font-bold">{krw(g.currentPrice)}</span>
              {g.predictionAvailable && <span className="num text-xs text-primary">→ {krw(h.expectedMin)}</span>}
              {g.currentDiscount > 0 && g.saleEndsAtIso && <span className="text-[11px] text-warning">~{formatSaleEnd(g.saleEndsAtIso).replace(/\s\(.\)/, '')}</span>}
            </>
          ) : (
            <span className="text-xs text-muted">{g.priceStatus === 'unavailable' ? '단독 판매가 확인 불가' : '가격 확인 불가'}</span>
          )}
        </div>
      </div>
      <Cell label="현재 최저가" className="hidden md:block">
        {g.priceStatus === 'ok' ? (
          <>
            <span className="flex items-center gap-1.5">
              <DiscountBadge pct={g.currentDiscount} className="text-[10px]" />
              <b className={cn(g.currentDiscount > 0 && 'text-success')}>{krw(g.currentPrice)}</b>
            </span>
            {g.currentDiscount > 0 && g.saleEndsAtIso ? (
              <span className="text-[11px] font-medium text-warning">{formatSaleEnd(g.saleEndsAtIso).replace(/\s\(.\)/, '')} 종료</span>
            ) : (
              <span className="text-[11px] text-subtle">{g.dataMode === 'live' ? `수집 ${g.historyDays}일 최저 ` : '역대 '}{krw(g.atlPrice)}</span>
            )}
          </>
        ) : (
          <span className="text-muted">{g.priceStatus === 'unavailable' ? '단독 판매가 확인 불가' : '가격 확인 불가'}</span>
        )}
      </Cell>
      {!g.predictionAvailable ? (
        <div className="pointer-events-none col-span-3 hidden text-xs text-muted md:block">
          예측 보류 — {g.priceStatus === 'ok' ? `가격 이력 수집 중 (${g.historyDays}일)` : '가격 데이터 없음'}
          <span className="block text-[11px] text-subtle">평가 {g.rating === null ? '미확보' : `${g.rating}%`}</span>
        </div>
      ) : (
      <>
      <Cell label={<PredLabel>{horizon}일 예상 최저가</PredLabel>} className="hidden md:block">
        <b className="text-primary">{krw(h.expectedMin)}</b>
        <span className="text-[11px] text-subtle">{h.rangeLow === h.rangeHigh ? '변동 적음' : `${krw(h.rangeLow)}~`}</span>
      </Cell>
      <Cell label={<PredLabel>추가 할인 가능성</PredLabel>} className="hidden md:block">
        <b>{prob(h.probCheaper)}</b>
        <span className="text-[11px] text-subtle">{h.bestWindow ? formatRange(h.bestWindow.start, h.bestWindow.end) : '-'}</span>
      </Cell>
      <Cell label={<PredLabel>예상 절약</PredLabel>} className="hidden md:block">
        <b className={cn(h.expectedSavings > 0 && 'text-success')}>{h.expectedSavings > 0 ? krw(h.expectedSavings) : '₩0'}</b>
        <span className="text-[11px] text-subtle">평가 {g.rating === null ? '미확보' : `${g.rating}%`}</span>
      </Cell>
      </>
      )}
      <div className="relative z-10">
        <WishlistButton id={g.id} price={g.currentPrice} title={g.title} />
      </div>
    </li>
  );
}

function Cell({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('pointer-events-none min-w-0', className)}>
      <p className="text-[11px] text-muted">{label}</p>
      <div className="num mt-0.5 flex flex-col text-sm">{children}</div>
    </div>
  );
}
