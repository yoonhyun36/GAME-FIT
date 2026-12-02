import type { Metadata, Viewport } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import { AppStoreProvider } from '@/components/providers/AppStore';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { Footer } from '@/components/layout/Footer';
import { DemoBanner } from '@/components/layout/DemoBanner';
import { getAlertSources, getGameIndex, getStatus } from '@/server/repository';
import { ModeProvider } from '@/components/providers/ModeProvider';
import { ChunkReload } from '@/components/providers/ChunkReload';
import { getWorld } from '@/server/world';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'GAME FIT — 최저가를 넘어, 최적의 구매 시점을 찾다', template: '%s · GAME FIT' },
  description: '게임의 현재 가격부터 미래 할인 가격까지 분석하고 합리적인 구매 시점을 찾아보세요.',
};

export const viewport: Viewport = {
  themeColor: '#0F1117',
  width: 'device-width',
  initialScale: 1,
};

const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem('gamefit:v1')||'{}');var t=(s.settings&&s.settings.theme)==='light'?'light':'dark';var e=document.documentElement;e.classList.remove('dark','light');e.classList.add(t);}catch(e){}})();`;

function dbHint(msg: string) {
  if (/password authentication failed/i.test(msg)) return 'DATABASE_URL 의 비밀번호가 Supabase 데이터베이스 비밀번호와 다릅니다. [YOUR-PASSWORD] 자리를 실제 비밀번호로 바꿨는지, 비밀번호를 재설정했다면 새 값으로 바꿨는지 확인하세요.';
  if (/Tenant or user not found/i.test(msg)) return 'DATABASE_URL 의 사용자 이름이 올바르지 않습니다. Supabase Connect 화면의 Transaction pooler 주소를 그대로 복사하세요 (사용자 이름이 postgres.프로젝트ID 형식).';
  if (/does not exist/i.test(msg)) return '데이터베이스 테이블이 없습니다. supabase/migrations 의 SQL 3개를 순서대로 실행했는지 확인하세요.';
  if (/시간 초과/.test(msg)) return `데이터베이스가 제때 응답하지 않았습니다 (${msg}). 잠시 후 새로고침해 주세요. 계속되면 Supabase 프로젝트가 일시정지(Paused) 상태인지 확인하세요.`;
  if (/ENOTFOUND|getaddrinfo|ECONNREFUSED|timeout/i.test(msg)) return '데이터베이스 주소에 접속할 수 없습니다. 연결 주소(호스트·포트 6543)를 확인하세요.';
  return '데이터베이스 연결 설정(DATABASE_URL)을 확인하세요.';
}

/** 실데이터 DB 접속 실패 시: 데모 데이터로 바꿔치기하지 않고 점검 안내만 표시 */
function DbErrorPage({ message }: { message: string }) {
  return (
    <html lang="ko" className="dark">
      <body className="min-h-screen bg-bg font-sans text-fg antialiased">
        <main className="mx-auto max-w-xl px-4 py-20">
          <p className="text-2xl font-black">
            GAME<span className="text-primary"> FIT</span>
          </p>
          <h1 className="mt-6 text-xl font-bold">가격 데이터베이스에 연결하지 못했습니다</h1>
          <p className="mt-2 text-muted">잠시 후 다시 시도해 주세요. 운영자라면 아래 안내를 확인하세요.</p>
          <p className="mt-6 rounded-lg border border-danger/40 bg-danger-soft/50 p-4 text-sm">{dbHint(message)}</p>
          <p className="mt-3 text-xs text-subtle">상세 상태: /api/health</p>
        </main>
      </body>
    </html>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let status: Awaited<ReturnType<typeof getStatus>>;
  let w: Awaited<ReturnType<typeof getWorld>>;
  let index: Awaited<ReturnType<typeof getGameIndex>>;
  let alertSources: Awaited<ReturnType<typeof getAlertSources>>;
  try {
    status = await getStatus();
    w = await getWorld();
    [index, alertSources] = await Promise.all([getGameIndex(), getAlertSources()]);
  } catch (e) {
    console.error('[layout] 데이터 로드 실패', e);
    return <DbErrorPage message={(e as Error).message ?? ''} />;
  }
  const iso = status.today;
  return (
    <html lang="ko" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <ChunkReload />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-white">
          본문으로 건너뛰기
        </a>
        <ModeProvider value={{ mode: status.mode, collectedAt: status.collectedAt, stale: status.stale, minHistoryDays: w.live?.minHistoryDays ?? 0 }}>
          <AppStoreProvider today={iso}>
            <DemoBanner mode={status.mode} message={status.message} collectedAt={status.collectedAt} stale={status.stale} />
            <SiteHeader index={index} alertSources={alertSources} today={iso} />
            <main id="main" className="container py-6 sm:py-8">
              {children}
            </main>
            <Footer />
          </AppStoreProvider>
        </ModeProvider>
      </body>
    </html>
  );
}
