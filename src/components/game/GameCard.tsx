import Link from 'next/link';
import { CalendarClock, Sparkles, Trophy } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { krw, prob } from '@/lib/format';
import { formatRange, formatKDate } from '@/lib/date';
import { horizonFor } from '@/lib/recommend';
import { GameCover } from './GameCover';
import { DiscountBadge, PriceBlock } from './Price';
import { RecBadge } from './RecBadge';
import { WishlistButton } from './WishlistButton';
import { atlLabel } from '@/lib/labels';
import { formatSaleEnd } from '@/lib/dateTime';

/** 예측값 표시 규칙: ✦(Sparkles) 아이콘 + primary 색상 = 예측(시뮬레이션) 값 */
export function PredLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-primary">
      <Sparkles size={11} aria-label="예측값" />
      {children}
    </span>
  );
}

function Row({ label, value, className }: { label: React.ReactNode; value: React.ReactNode; className?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted">{label}</span>
      <span className={`num font-semibold ${className ?? ''}`}>{value}</span>
    </div>
  );
}

function CardShell({ g, children, badge }: { g: GameSummary; children: React.ReactNode; badge?: React.ReactNode }) {
  return (
    <article className="card group relative flex flex-col overflow-hidden transition-colors hover:border-primary/50">
      <Link href={`/game/${g.id}`} className="focus-ring absolute inset-0 z-0 rounded-xl" aria-label={`${g.title} 상세 보기`} />
      <div className="pointer-events-none relative p-2.5 pb-0">
        <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} />
        <div className="absolute left-4 top-4 flex gap-1">{badge}</div>
      </div>
      <div className="absolute right-4 top-4 z-10">
        <WishlistButton id={g.id} price={g.currentPrice} title={g.title} />
      </div>
      <div className="pointer-events-none relative flex flex-1 flex-col gap-2 p-3.5">
        <div className="min-w-0">
          <h3 className="truncate font-semibold leading-tight group-hover:text-primary">{g.title}</h3>
          <p className="truncate text-xs text-subtle">
            {g.publisher}
            {g.rating !== null && (
              <span className={g.rating >= 80 ? 'text-success' : g.rating >= 70 ? 'text-fg' : 'text-warning'}> · 👍 {g.rating}%</span>
            )}
          </p>
        </div>
        {children}
      </div>
    </article>
  );
}

/** C. AI 추천 구매 게임 카드 */
export function BuyCard({ g }: { g: GameSummary }) {
  const h = horizonFor(g.horizons, 30);
  return (
    <CardShell g={g}>
      <PriceBlock price={g.currentPrice} base={g.basePrice} discount={g.currentDiscount} />
      <div className="space-y-1 border-t border-border pt-2">
        <Row label="정상 가격" value={krw(g.basePrice)} />
        <Row label={atlLabel(g.dataMode)} value={krw(g.atlPrice)} />
        <Row label={<PredLabel>30일 예상 최저가</PredLabel>} value={krw(h.expectedMin)} className="text-primary" />
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <RecBadge status={g.recommendation.status} />
        {g.isAtl && g.dataMode === 'demo' && <span className="text-[11px] font-medium text-success">역대 최저가</span>}
      </div>
    </CardShell>
  );
}

/** D. 구매 대기 추천 카드 */
export function WaitCard({ g }: { g: GameSummary }) {
  const h = horizonFor(g.horizons, 30);
  return (
    <CardShell g={g}>
      <PriceBlock price={g.currentPrice} base={g.basePrice} discount={g.currentDiscount} size="sm" />
      <div className="space-y-1 border-t border-border pt-2">
        <Row label={<PredLabel>30일 예상 최저가</PredLabel>} value={krw(h.expectedMin)} className="text-primary" />
        <Row label={<PredLabel>예상 절약 금액</PredLabel>} value={`${krw(h.expectedSavings)}`} className="text-success" />
        <Row label={<PredLabel>더 저렴해질 확률</PredLabel>} value={prob(h.probCheaper)} />
      </div>
      {h.bestWindow && (
        <div className="flex items-start gap-1.5 rounded-md bg-elevated px-2 py-1.5 text-[11px] text-muted">
          <CalendarClock size={12} className="mt-0.5 shrink-0 text-warning" />
          <span>
            예상 할인 기간 <b className="text-fg">{formatRange(h.bestWindow.start, h.bestWindow.end)}</b>
            <br />
            {h.bestWindow.label}
          </span>
        </div>
      )}
      <div className="mt-auto pt-1">
        <RecBadge status={g.recommendation.status} />
      </div>
    </CardShell>
  );
}

/** E. 인기 할인 카드 */
export function SaleCard({ g }: { g: GameSummary }) {
  return (
    <CardShell g={g}>
      <PriceBlock price={g.currentPrice} base={g.basePrice} discount={g.currentDiscount} size="sm" />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted">
        <RecBadge status={g.recommendation.status} />
        {g.saleEndsAtIso ? (
          <span className="font-medium text-warning">~{formatSaleEnd(g.saleEndsAtIso).replace(/\s\(.\)/, '')} 종료</span>
        ) : (
          g.saleEndsAt && <span>~{formatKDate(g.saleEndsAt, { year: false })} 종료</span>
        )}
      </div>
    </CardShell>
  );
}

/** F. 역대 최저가 카드 */
export function AtlCard({ g }: { g: GameSummary }) {
  return (
    <CardShell
      g={g}
      badge={
        <span className="inline-flex items-center gap-1 rounded bg-success px-1.5 py-0.5 text-[11px] font-bold text-white">
          <Trophy size={11} /> {g.dataMode === 'live' ? '수집 기간 최저가' : '역대 최저가'}
        </span>
      }
    >
      <PriceBlock price={g.currentPrice} base={g.basePrice} discount={g.currentDiscount} size="sm" />
      <p className="text-[11px] text-muted">
        {g.currentPrice < g.atlPrice ? '최저가 갱신' : '기존 최저가와 동일'} · {g.dataMode === 'live' ? `수집 시작 ${g.trackingSince}` : `추적 시작 ${g.trackingSince.slice(0, 4)}년`}
      </p>
      <div className="mt-auto">
        <RecBadge status={g.recommendation.status} />
      </div>
    </CardShell>
  );
}

/** 목록형 행 */
export function GameRowMini({ g, right }: { g: GameSummary; right?: React.ReactNode }) {
  return (
    <Link href={`/game/${g.id}`} className="focus-ring flex items-center gap-3 rounded-lg p-2 hover:bg-elevated">
      <div className="w-20 shrink-0">
        <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="sm" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{g.title}</p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <DiscountBadge pct={g.currentDiscount} className="text-[10px]" />
          <span className="num text-sm font-semibold">{krw(g.currentPrice)}</span>
        </div>
      </div>
      {right}
    </Link>
  );
}
