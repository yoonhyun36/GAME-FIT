import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { hasDatabase } from '@/server/db/client';
import { isAdmin } from '@/server/admin';

export const metadata: Metadata = { title: '관리자', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const TABS = [
  ['/admin', '현황'],
  ['/admin/games', '게임 관리'],
  ['/admin/sources', '데이터 출처·판매처'],
  ['/admin/events', '공식 행사 일정'],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const authed = await isAdmin();
  if (!authed) return <>{children}</>; // 로그인 페이지 (미들웨어가 나머지를 차단)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ShieldCheck className="text-primary" /> 운영자 관리
        </h1>
        <nav className="flex flex-wrap gap-1">
          {TABS.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-elevated hover:text-fg">
              {label}
            </Link>
          ))}
        </nav>
        <form method="post" action="/api/admin/logout" className="ml-auto">
          <button className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-elevated">로그아웃</button>
        </form>
      </div>
      {!hasDatabase() ? (
        <div className="card p-5 text-sm">
          <p className="font-semibold">데이터베이스가 연결되지 않았습니다</p>
          <p className="mt-1 text-muted">DATABASE_URL 을 설정하고 `npm run db:migrate` 를 실행한 뒤 DATA_MODE=live 로 배포하세요. 자세한 절차는 docs/OPERATIONS.md 를 참고하세요.</p>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
