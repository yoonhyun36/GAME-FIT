import Link from 'next/link';
import { ArrowRight, BadgePercent, Database, Gift, LineChart, Search, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { getBacktest, getEvents, getGameIndex, getMarketStats, getPricedSummaries, getStatus } from '@/server/repository';
import { ComingSoon } from '@/components/ui/states';
import { horizonFor } from '@/lib/recommend';
import { addDays } from '@/lib/date';
import { krw } from '@/lib/format';
import { SearchBox } from '@/components/layout/SearchBox';
import { SectionHeader, StatTile } from '@/components/ui/section';
import { AtlCard, BuyCard, SaleCard, WaitCard } from '@/components/game/GameCard';
import { DataTag } from '@/components/game/DataTag';
import { EventList } from '@/components/home/EventList';
import { GameCover } from '@/components/game/GameCover';
import { EmptyState } from '@/components/ui/states';

export default async function HomePage() {
  const status = await getStatus();
  const iso = status.today;
  const live = status.mode === 'live';
  const all = await getPricedSummaries();
  const stats = await getMarketStats();
  const bt = await getBacktest();
  const selected = bt.test.find((m) => m.modelId === bt.selectedModel)!;
  const index = await getGameIndex();
  const minDays = all[0] ? Math.max(...all.map((g) => g.historyDays)) : 0;
  const byPop = [...all].sort((a, b) => b.popularity - a.popularity);
  const buy = byPop.filter((g) => g.recommendation.status === 'buy_now' && g.currentDiscount > 0).slice(0, 8);
  const wait = [...all]
    .filter((g) => g.recommendation.status === 'wait')
    .sort((a, b) => horizonFor(b.horizons, 30).expectedSavings - horizonFor(a.horizons, 30).expectedSavings)
    .slice(0, 8);
  const sale = byPop.filter((g) => g.currentDiscount > 0).slice(0, 10);
  const atl = byPop.filter((g) => g.isAtl && g.currentDiscount > 0 && (!live || g.historyDays >= 30)).slice(0, 8);
  const events = (await getEvents(iso, addDays(iso, 100))).filter((e) => e.kind !== 'publisher' && e.kind !== 'detected' && e.status !== 'ended').slice(0, 8);
  const freebies = ['celeste', 'hades', 'disco-elysium'].map((id) => all.find((g) => g.id === id)).filter((g): g is NonNullable<typeof g> => !!g);

  return (
    <div className="space-y-12">
      {/* A. 메인 배너 */}
      <section className="card relative overflow-hidden px-5 py-10 sm:px-10 sm:py-14">
        <div className="relative max-w-3xl">
          <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles size={13} /> AI 가격 예측 · 구매 시점 추천
          </p>
          <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">
            최저가를 넘어,
            <br />
            <span className="text-primary">최적의 구매 시점</span>을 찾다.
          </h1>
          <p className="mt-4 text-base text-muted sm:text-lg">게임의 현재 가격부터 미래 할인 가격까지 분석하고 합리적인 구매 시점을 찾아보세요.</p>
          <div className="mt-6 max-w-2xl">
            <SearchBox index={index} size="lg" placeholder="게임 이름 검색 (예: 엘든 링, ㅂㄷㄱ)" />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            <span className="py-1 text-subtle">인기 검색</span>
            {byPop.slice(0, 6).map((g) => (
              <Link key={g.id} href={`/game/${g.id}`} className="focus-ring rounded-full border border-border px-2.5 py-1 text-muted hover:border-primary/60 hover:text-fg">
                {g.title}
              </Link>
            ))}
          </div>
        </div>
        <ol className="relative mt-8 grid gap-3 text-sm sm:grid-cols-3">
          {[
            { icon: Search, t: '판매처 가격 비교', d: '공식·공인 판매처만, 같은 에디션끼리 비교' },
            { icon: LineChart, t: '미래 가격 예측', d: '자체 이력 + 유사 게임 수명주기 패턴 분석' },
            { icon: ShieldCheck, t: '구매 시점 추천', d: '지금 구매 / 모두 합리적 / 할인 대기' },
          ].map((s, i) => (
            <li key={s.t} className="flex items-start gap-3 rounded-lg border border-border bg-bg/50 p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-primary">
                <s.icon size={16} />
              </span>
              <span>
                <span className="font-semibold">
                  {i + 1}. {s.t}
                </span>
                <span className="block text-xs text-muted">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* B. 시장 현황 */}
      <section aria-labelledby="market">
        <SectionHeader
          id="market"
          title={<>시장 현황 <DataTag kind="demo" /></>}
          description={live ? `${iso} 기준 · Steam 한국 스토어 실제 판매가 · 마지막 수집 ${status.collectedAt ? status.collectedAt.slice(0, 16).replace('T', ' ') + ' UTC' : '없음'}` : `${iso} 기준 · 공식 판매처 최저가 기준`}
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="추적 중인 게임" value={`${stats.tracked}개`} icon={<Database size={16} />} sub={live ? `가격 확보 ${stats.priced}개` : '데모 카탈로그 (실제 게임명)'} />
          <StatTile label="현재 할인 중" value={`${stats.onSale}개`} tone="success" icon={<BadgePercent size={16} />} sub={`가격 확보 게임의 ${Math.round((stats.onSale / Math.max(1, stats.priced)) * 100)}%`} />
          <StatTile
            label={live ? '수집 기간 최저가 기록 중' : '역대 최저가 기록 중'}
            value={live && minDays < 30 ? '수집 중' : `${stats.atl}개`}
            tone="success"
            icon={<Trophy size={16} />}
            sub={live ? (minDays < 30 ? `가격 이력 ${minDays}일 — 30일 이후 집계` : '수집 시작 이후 최저가와 같거나 낮음') : '추적 기간 최저가와 같거나 낮음'}
          />
          <StatTile
            label={<span className="inline-flex items-center gap-1 text-primary"><Sparkles size={12} />30일 내 추가 할인 예상</span>}
            value={stats.predictable ? `${stats.moreDiscount30}개` : '예측 보류'}
            tone="primary"
            icon={<LineChart size={16} />}
            sub={stats.predictable ? `예측 가능 ${stats.predictable}개 중 확률 50% 이상` : '가격 이력이 충분해지면 제공'}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs text-muted">
          <Sparkles size={13} className="text-primary" />
          {bt.status === 'ok' ? (
            <>
              <span>
                현재 적용 모델 <b className="text-fg">{bt.selectedModel}</b> — {live ? '실데이터' : '데모'} 백테스트 검증 구간 30일 예상 최저가 평균 오차 <b className="num text-fg">{krw(selected.mae)}</b>
              </span>
              {!live && <span className="text-subtle">· 가상 데이터 기준이며 실제 성능이 아닙니다</span>}
            </>
          ) : (
            <span>
              실데이터 성능 검증 전 — 가격 이력 최대 {minDays}일 수집. 예측은 이력이 충분한 게임에만 제공합니다 (기본 모델 D, 검증된 선택 아님)
            </span>
          )}
          <Link href="/predict/accuracy" className="ml-auto font-medium text-primary hover:underline">
            성능 검증 보기
          </Link>
        </div>
      </section>

      {/* C. AI 추천 구매 */}
      <section>
        <SectionHeader
          title={<>AI 추천 구매 게임 <DataTag kind="sim" /></>}
          description="현재 가격이 충분히 낮고, 추가 할인을 기다릴 경제적 이점이 적을 것으로 예상되는 게임"
          href="/explore?rec=buy_now"
        />
        {buy.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{buy.map((g) => <BuyCard key={g.id} g={g} />)}</div>
        ) : stats.predictable === 0 ? (
          <EmptyState title="가격 이력 수집 중 — 예측 보류" description="실제 가격 이력이 충분히 쌓인 게임부터 구매 시점 추천을 제공합니다. 근거 없는 추천은 표시하지 않습니다." />
        ) : (
          <EmptyState title="현재 '지금 구매 추천' 게임이 없습니다" description="할인 행사 기간에 다시 확인해 보세요." />
        )}
      </section>

      {/* D. 구매 대기 추천 */}
      <section>
        <SectionHeader
          title={<>구매 대기 추천 게임 <DataTag kind="sim" /></>}
          description="가까운 시일 내 현재보다 저렴한 가격이 예상되는 게임 — 예상 절약 금액 순"
          href="/explore?rec=wait&sort=savings"
        />
        {wait.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{wait.map((g) => <WaitCard key={g.id} g={g} />)}</div>
        ) : stats.predictable === 0 ? (
          <EmptyState title="가격 이력 수집 중 — 예측 보류" description="예상 할인 시점과 절약 금액은 이력이 충분한 게임에만 계산합니다." />
        ) : (
          <EmptyState title="현재 대기를 추천하는 게임이 없습니다" />
        )}
      </section>

      {/* E. 인기 할인 */}
      <section>
        <SectionHeader title={<>현재 인기 할인 게임 <DataTag kind="demo" /></>} description="할인 중인 게임을 인기순으로" href="/explore?sale=1&sort=popular" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">{sale.map((g) => <SaleCard key={g.id} g={g} />)}</div>
      </section>

      {/* F. 역대 최저가 */}
      <section>
        <SectionHeader
          title={<>{live ? '수집 기간 최저가 게임' : '역대 최저가 게임'} <DataTag kind="demo" /></>}
          description={live ? '가격 수집을 시작한 이후 최저가와 같거나 낮은 가격으로 판매 중 (수집 30일 이상 게임만)' : '추적 기간 역대 최저가를 기록하거나 동일한 가격으로 판매 중'}
          href="/explore?atl=1"
        />
        {atl.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{atl.map((g) => <AtlCard key={g.id} g={g} />)}</div>
        ) : live && minDays < 30 ? (
          <EmptyState title="가격 이력 수집 중" description={`현재 ${minDays}일치 이력만 있어 '최저가'라고 부르기 이릅니다. 30일 이상 수집 후 표시합니다.`} />
        ) : (
          <EmptyState title="현재 최저가를 기록 중인 게임이 없습니다" />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* G. 다가오는 할인 행사 */}
        <section className="card p-5 lg:col-span-3">
          <SectionHeader
            title={<>다가오는 할인 행사 <DataTag kind="demo" /></>}
            description="실선: 확정 일정 · 점선: 과거 패턴 기반 예측 일정"
            href="/calendar"
            hrefLabel="할인 캘린더"
            className="mb-1"
          />
          <p className="mb-2 text-xs text-subtle">
            {live
              ? '공식 공지 URL과 함께 운영자가 등록한 일정만 표시합니다. 미확인 일정을 임의로 만들지 않습니다.'
              : '데모 모드의 \u2018확정\u2019 일정도 가상 시나리오입니다. 실제 일정은 각 플랫폼 공지를 확인하세요.'}
          </p>
          {events.length ? (
            <EventList events={events} today={iso} />
          ) : (
            <EmptyState title={live ? '등록된 공식 행사 일정이 없습니다' : '예정된 행사가 없습니다'} description={live ? '관리자 페이지에서 공식 공지 링크와 함께 행사를 등록하면 표시되고 예측에도 반영됩니다.' : undefined} />
          )}
        </section>

        {/* H. 무료 배포 */}
        <section className="card p-5 lg:col-span-2">
          <SectionHeader title={<>무료 배포 게임 <DataTag kind="demo" label="가상 예시" liveLabel="데이터 미확보" /></>} description="공식 판매처 무료 배포 정보" className="mb-3" />
          {live ? (
            <ComingSoon title="무료 배포 정보 연동 준비 중" description="공식 판매처의 무료 배포 정보를 제공하는 허가된 데이터 출처가 아직 없습니다. 가상 예시는 실데이터 모드에서 표시하지 않습니다." />
          ) : (
          <>
          <div className="mb-3 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
            <Gift size={13} className="mr-1 inline text-warning" />
            실제 무료 배포 정보는 판매처 API 연동 후 제공됩니다(준비 중). 아래는 화면 구성을 보여주는 <b>가상 예시</b>이며 실제 배포 중인 게임이 아닙니다.
          </div>
          <ul className="space-y-2">
            {freebies.map((g, i) => (
              <li key={g.id} className="flex items-center gap-3 rounded-lg border border-border p-2 opacity-80">
                <div className="w-20 shrink-0">
                  <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} size="sm" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{g.title}</p>
                  <p className="text-xs text-muted">
                    예시 · {['Epic Games Store', 'STOVE', 'GOG'][i]} · <span className="line-through">{krw(g.basePrice)}</span> → 무료
                  </p>
                </div>
                <span className="rounded border border-dashed border-warning/60 px-1.5 py-0.5 text-[10px] font-semibold text-warning">예시</span>
              </li>
            ))}
          </ul>
          </>
          )}
          <Link href="/about#api" className="mt-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
            데이터 연동 계획 보기 <ArrowRight size={12} />
          </Link>
        </section>
      </div>
    </div>
  );
}
