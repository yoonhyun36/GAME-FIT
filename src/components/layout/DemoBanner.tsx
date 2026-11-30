import Link from 'next/link';
import { AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${m}분 전`;
  if (m < 60 * 48) return `${Math.round(m / 60)}시간 전`;
  return `${Math.round(m / 1440)}일 전`;
}

export function DemoBanner({ mode, message, collectedAt, stale }: { mode: 'demo' | 'live'; message: string; collectedAt: string | null; stale: boolean }) {
  if (mode === 'live') {
    return (
      <div role="note" className={stale ? 'border-b border-danger/30 bg-danger-soft' : 'border-b border-success/30 bg-success-soft'}>
        <div className="container flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-xs text-fg sm:text-[13px]">
          {stale ? <AlertTriangle size={14} className="shrink-0 text-danger" aria-hidden /> : <CheckCircle2 size={14} className="shrink-0 text-success" aria-hidden />}
          <strong className={stale ? 'text-danger' : 'text-success'}>{stale ? '가격 갱신 지연' : '실데이터'}</strong>
          <span>
            Steam 한국 스토어 가격 · 마지막 수집 {collectedAt ? ago(collectedAt) : '기록 없음'}
            {stale && ' — 표시된 가격이 최신이 아닐 수 있습니다'}
          </span>
          <span className="hidden text-muted md:inline">· 다른 판매처는 이용 허가 전이라 &lsquo;데이터 미확보&rsquo;</span>
          <Link href="/about" className="ml-auto font-medium underline-offset-2 hover:underline">
            데이터 출처
          </Link>
        </div>
      </div>
    );
  }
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
