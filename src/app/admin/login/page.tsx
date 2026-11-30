import type { Metadata } from 'next';
import { Lock } from 'lucide-react';

export const metadata: Metadata = { title: '관리자 로그인', robots: { index: false, follow: false } };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const configured = !!process.env.ADMIN_PASSWORD && !!process.env.ADMIN_SESSION_SECRET;
  return (
    <div className="mx-auto max-w-sm py-16">
      <form method="post" action="/api/admin/login" className="card space-y-4 p-6">
        <p className="flex items-center gap-2 text-lg font-bold">
          <Lock size={18} className="text-primary" /> 관리자 로그인
        </p>
        {!configured && <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning">ADMIN_PASSWORD·ADMIN_SESSION_SECRET 환경변수를 설정해야 로그인할 수 있습니다.</p>}
        {error && <p role="alert" className="text-sm text-danger">비밀번호가 올바르지 않습니다.</p>}
        <label className="block space-y-1.5">
          <span className="label">비밀번호</span>
          <input type="password" name="password" required autoComplete="current-password" className="focus-ring h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm" />
        </label>
        <button type="submit" className="focus-ring h-10 w-full rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary/90">
          로그인
        </button>
        <p className="text-xs text-subtle">관리자 페이지는 검색엔진에 노출되지 않으며, 세션은 12시간 유지됩니다.</p>
      </form>
    </div>
  );
}
