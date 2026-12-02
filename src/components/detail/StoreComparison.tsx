'use client';

import { useMemo, useState } from 'react';
import { ExternalLink, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { useDataMode } from '@/components/providers/ModeProvider';
import { formatKDateTime, formatSaleEnd, remainingText } from '@/lib/dateTime';
import type { KoreanSupport, StoreId, StorePrice } from '@/lib/types';
import { STORES, storeUrl } from '@/lib/stores';
import { krw } from '@/lib/format';
import { formatKDate } from '@/lib/date';
import { Segmented } from '@/components/ui/segmented';
import { Checkbox } from '@/components/ui/inputs';
import { DiscountBadge } from '@/components/game/Price';
import { cn } from '@/lib/cn';
import { KOREAN_LABEL } from '@/lib/labels';


type Sort = 'price' | 'discount' | 'name';

export function StoreComparison({
  prices,
  otherEditions,
  title,
  steamAppId,
  korean,
  unavailable = [],
}: {
  prices: StorePrice[];
  otherEditions: StorePrice[];
  title: string;
  steamAppId?: number;
  korean: KoreanSupport;
  unavailable?: { store: StoreId; reason: string }[];
}) {
  const { mode } = useDataMode();
  const live = mode === 'live';
  const [sort, setSort] = useState<Sort>('price');
  const [showResellers, setShowResellers] = useState(true);
  const sorted = useMemo(() => {
    const list = [...prices];
    if (sort === 'price') list.sort((a, b) => a.price - b.price || a.store.localeCompare(b.store));
    if (sort === 'discount') list.sort((a, b) => b.discount - a.discount);
    if (sort === 'name') list.sort((a, b) => STORES[a.store].name.localeCompare(STORES[b.store].name));
    return list;
  }, [prices, sort]);
  const official = sorted.filter((p) => !p.isKeyReseller);
  const resellers = sorted.filter((p) => p.isKeyReseller);
  const minPrice = Math.min(...(showResellers ? prices : prices.filter((p) => !p.isKeyReseller)).map((p) => p.price));

  const table = (rows: StorePrice[], caption: string) => (
    <div className="overflow-x-auto">
      <table className="table-base min-w-[880px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th>판매처</th>
            <th className="text-right">정상가</th>
            <th className="text-right">현재가</th>
            <th className="text-right">{live ? '판매처 수집 기간 최저가' : '판매처 역대 최저가'}</th>
            <th>할인 종료일</th>
            <th>실행 플랫폼</th>
            <th>지역 제한</th>
            <th>구매 조건</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const s = STORES[p.store];
            const best = p.price === minPrice;
            return (
              <tr key={p.store + p.edition} className={cn(best && 'bg-success-soft/40')}>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                    <div>
                      <p className="font-medium">
                        {s.name} {best && <span className="ml-1 rounded bg-success px-1 py-0.5 text-[10px] font-bold text-white">최저가</span>}
                      </p>
                      <p className="text-[11px] text-subtle">
                        {s.typeLabel} · {p.editionLabel}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="num whitespace-nowrap text-right text-muted">{krw(p.basePrice)}</td>
                <td className="num whitespace-nowrap text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <DiscountBadge pct={p.discount} className="shrink-0" />
                    <b className={cn(p.discount > 0 && 'text-success')}>{krw(p.price)}</b>
                  </div>
                  {p.priceType === 'converted' ? (
                    <p className="text-[10px] text-warning">해외 가격 단순 환산</p>
                  ) : live ? (
                    <p className="text-[10px] text-success">한국 실제 판매가</p>
                  ) : (
                    s.currencyNote && <p className="text-[10px] text-subtle">{s.currencyNote.split(' — ')[0]}</p>
                  )}
                  {p.fetchedAt && <p className="text-[10px] text-subtle">수집 {formatKDateTime(p.fetchedAt)}</p>}
                </td>
                <td className="num text-right text-muted">{krw(p.storeAtl)}</td>
                <td className="num whitespace-nowrap text-xs">
                  {p.saleEndsAtIso ? (
                    <>
                      {formatSaleEnd(p.saleEndsAtIso)}
                      <span suppressHydrationWarning className="block text-[10px] text-subtle">{remainingText(p.saleEndsAtIso)}</span>
                    </>
                  ) : p.saleEndsAt ? formatKDate(p.saleEndsAt, { year: false }) : p.saleEndUnknown ? <span className="text-subtle">판매처 미제공</span> : <span className="text-subtle">-</span>}
                </td>
                <td className="text-xs">{p.drm}</td>
                <td className="text-xs">{p.regionLock}</td>
                <td className="max-w-[220px] text-[11px] text-muted">{s.refundPolicy}</td>
                <td>
                  <a
                    href={p.url ?? storeUrl(p.store, title, steamAppId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border px-2 py-1 text-xs hover:bg-elevated"
                    aria-label={`${s.name}에서 ${title} 보기 (새 창)`}
                  >
                    공식 페이지 <ExternalLink size={12} />
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      {prices.length > 1 && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Sort>
          size="sm"
          ariaLabel="정렬"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'price', label: '가격 낮은 순' },
            { value: 'discount', label: '할인율 높은 순' },
            { value: 'name', label: '판매처 이름순' },
          ]}
        />
        <Checkbox checked={showResellers} onChange={setShowResellers} label="공인 키 판매처 포함" />
      </div>
      )}
      <div>
        {!live && (
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck size={15} className="text-success" /> 공식 플랫폼 · 퍼블리셔 스토어
          </p>
        )}
        {table(official, '공식 플랫폼 판매 가격')}
      </div>
      {official.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted">가격 확인 불가 — 확보된 판매처 가격이 없습니다.</p>
      )}
      {showResellers && resellers.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck size={15} className="text-info" /> 퍼블리셔 공인 키 판매처 <span className="text-xs font-normal text-muted">(Steam 키 제공 · 해외 결제)</span>
          </p>
          {table(resellers, '공인 키 판매처 가격')}
        </div>
      )}
      {unavailable.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <ShieldQuestion size={15} className="text-muted" /> 데이터 미확보 판매처 <span className="text-xs font-normal text-muted">(가격을 추정하거나 지어내지 않습니다)</span>
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {unavailable.map((u) => (
              <li key={u.store} className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="h-2 w-2 rounded-full" style={{ background: STORES[u.store].color }} />
                  {STORES[u.store].name}
                </span>
                <span className="text-right text-muted">가격 확인 불가 · {u.reason}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-subtle">이 판매처들의 판매 여부·가격은 확인하지 못했습니다. 이용 허가·제휴가 완료되면 같은 표에 추가됩니다.</p>
        </div>
      )}
      <div className="grid gap-3 text-xs text-muted md:grid-cols-3">
        <p className="rounded-lg border border-border p-3">
          <b className="text-fg">동일 상품 기준 비교</b>
          <br />위 표는 모두 <b>일반판(Standard)·영구 이용권</b> 기준입니다. 다른 에디션·번들은 아래에 별도로 표시합니다.
        </p>
        <p className="rounded-lg border border-border p-3">
          <b className="text-fg">비공식 판매처 제외</b>
          <br />
          출처가 불분명한 키 재판매(그레이마켓) 사이트는 포함하지 않습니다.
        </p>
        <p className="rounded-lg border border-border p-3">
          <b className="text-fg">한국어 지원</b>
          <br />
          {KOREAN_LABEL[korean]} {live ? '(Steam 스토어 표기 기준)' : '(데모 데이터 — 구매 전 판매처 정보 확인)'}
        </p>
      </div>
      {otherEditions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">
            다른 에디션·상품 <span className="text-xs font-normal text-muted">(구성 콘텐츠가 달라 위 가격과 직접 비교하지 않음)</span>
          </p>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[520px]">
              <thead>
                <tr>
                  <th>상품</th>
                  <th>판매처</th>
                  <th className="text-right">정상가</th>
                  <th className="text-right">현재가</th>
                </tr>
              </thead>
              <tbody>
                {otherEditions.map((e) => (
                  <tr key={e.edition}>
                    <td className="font-medium">
                      {e.editionLabel}
                      {e.contents && e.contents.length > 0 && <span className="block text-[11px] font-normal text-subtle">포함: {e.contents.join(' + ')}</span>}
                    </td>
                    <td className="text-muted">{STORES[e.store as StoreId].name}</td>
                    <td className="num text-right text-muted">{krw(e.basePrice)}</td>
                    <td className="num text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <DiscountBadge pct={e.discount} />
                        <b>{krw(e.price)}</b>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
