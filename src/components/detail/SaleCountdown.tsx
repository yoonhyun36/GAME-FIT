'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatSaleEnd, remainingText } from '@/lib/dateTime';
import { cn } from '@/lib/cn';

/** Steam이 알려준 할인 종료 시각과 남은 시간 (1분마다 갱신) */
export function SaleCountdown({ iso, discount, className }: { iso: string; discount: number; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : Date.parse(iso) - now;
  const urgent = left !== null && left < 2 * 86400000;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-sm', urgent ? 'border-danger/40 bg-danger-soft' : 'border-success/40 bg-success-soft', className)}>
      <Clock size={15} className={urgent ? 'text-danger' : 'text-success'} aria-hidden />
      <span>
        <b>-{discount}% 할인 종료</b> {formatSaleEnd(iso)}
      </span>
      {now !== null && <span className={cn('font-semibold', urgent ? 'text-danger' : 'text-success')}>{remainingText(iso, now)}</span>}
      <span className="text-xs text-muted">· Steam 제공 정보</span>
    </div>
  );
}
