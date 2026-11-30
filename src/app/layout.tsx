import type { Metadata, Viewport } from 'next';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import { AppStoreProvider } from '@/components/providers/AppStore';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { Footer } from '@/components/layout/Footer';
import { DemoBanner } from '@/components/layout/DemoBanner';
import { getAlertSources, getGameIndex, getStatus } from '@/server/repository';
import { ModeProvider } from '@/components/providers/ModeProvider';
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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const status = await getStatus();
  const iso = status.today;
  const w = await getWorld();
  const [index, alertSources] = await Promise.all([getGameIndex(), getAlertSources()]);
  return (
    <html lang="ko" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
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
