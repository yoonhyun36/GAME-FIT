import Link from 'next/link';
import { FlaskConical } from 'lucide-react';

export function DemoBanner({ message }: { message: string }) {
  return (
    <div role="note" className="border-b border-warning/30 bg-warning-soft">
      <div className="container flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-xs text-fg sm:text-[13px]">
        <FlaskConical size={14} className="shrink-0 text-warning" aria-hidden />
        <strong className="text-warning">데모 모드</strong>
        <span className="text-muted">실제 가격 API 미연결 ·</span>
        <span>{message.replace('데모 모드: ', '')}</span>
        <Link href="/about" className="ml-auto font-medium text-warning underline-offset-2 hover:underline">
          자세히
        </Link>
      </div>
    </div>
  );
}
