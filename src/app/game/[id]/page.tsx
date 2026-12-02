import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarDays, Globe2, Monitor, Star, Users } from 'lucide-react';
import { getActiveModel, getGameDetail, getPricedSummaries, getSeedVotes, getStatus } from '@/server/repository';
import { InsufficientPanel } from '@/components/detail/InsufficientPanel';
import { atlLabel } from '@/lib/labels';
import { formatKDateTime } from '@/lib/dateTime';
import { horizonFor } from '@/lib/recommend';
import { compactNumber, krw, prob } from '@/lib/format';
import { formatKDate, toDay } from '@/lib/date';
import { STORES } from '@/lib/stores';
import { GameCover } from '@/components/game/GameCover';
import { DataTag } from '@/components/game/DataTag';
import { WishlistButton } from '@/components/game/WishlistButton';
import { RecBadge } from '@/components/game/RecBadge';
import { PredLabel } from '@/components/game/GameCard';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section';
import { DataNotice } from '@/components/ui/states';
import { PriceChart } from '@/components/detail/PriceChart';
import { PredictionTable } from '@/components/detail/PredictionTable';
import { RecommendationCard } from '@/components/detail/RecommendationCard';
import { WaitAnalysis } from '@/components/detail/WaitAnalysis';
import { FactorList, WeightBar } from '@/components/detail/FactorList';
import { SimilarAnalysisView } from '@/components/detail/SimilarAnalysis';
import { StoreComparison } from '@/components/detail/StoreComparison';
import { SaleCountdown } from '@/components/detail/SaleCountdown';
import { KOREAN_LABEL } from '@/lib/labels';
import { PurchaseTools } from '@/components/detail/PurchaseTools';
import { AlertButton, VoteWidget } from '@/components/detail/GameActions';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const d = await getGameDetail(id);
  return { title: d ? `${d.summary.title} 가격 예측` : '게임을 찾을 수 없음' };
}

const SECTIONS = [
  ['summary', '가격 요약'],
  ['chart', '가격 그래프'],
  ['timing', '구매 시점'],
  ['forecast', 'AI 가격 예측'],
  ['factors', '예측 근거'],
  ['similar', '유사 게임 분석'],
  ['stores', '가격·에디션'],
  ['tools', '구매 분석'],
  ['community', '커뮤니티'],
] as const;

export default async function GameDetailPage({ params }: Props) {
  const { id } = await params;
  const d = await getGameDetail(id);
  if (!d) notFound();
  const status = await getStatus();
  const iso = status.today;
  const live = status.mode === 'live';
  const g = d.summary;
  const p = d.prediction;
  const h30 = horizonFor(g.horizons, 30);
  const model = await getActiveModel();
  const need = d.live?.minHistoryDays ?? 0;
  const priced = g.priceStatus === 'ok';
  const seedVotes = await getSeedVotes(g.id);
  const recInput = { currentPrice: g.currentPrice, basePrice: g.basePrice, atlPrice: g.atlPrice, currentDiscount: g.currentDiscount, saleEndsAt: g.saleEndsAt, today: iso };
  const cph = (await getPricedSummaries())
    .filter((s) => s.playtimeMain)
    .map((s) => s.currentPrice / Math.max(1, s.playtimeMain!))
    .sort((a, b) => a - b);
  const medianCph = cph.length ? cph[Math.floor(cph.length / 2)] : null;
  const launchers = [...new Set(d.storePrices.map((s) => s.drm.split(' + ')[0]))];
  const ageMonths = (toDay(iso) - toDay(g.releaseDate)) / 30.44;

  return (
    <div className="space-y-8">
      {/* A. 기본 정보 */}
      <section className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <GameCover title={g.title} titleEn={g.titleEn} hue={g.coverHue} imageUrl={g.imageUrl} size="lg" className="rounded-xl" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {g.genres.map((x) => (
              <Badge key={x}>{x}</Badge>
            ))}
            {g.earlyAccess && <Badge tone="warning">얼리 액세스</Badge>}
            <DataTag kind="public" label="메타데이터: 공개 정보 참고" liveLabel="메타데이터: Steam 스토어" />
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">{g.title}</h1>
          <p className="text-muted">{g.titleEn}</p>
          {g.description && <p className="mt-3 max-w-3xl text-sm text-muted">{g.description}</p>}
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <Meta icon={<CalendarDays size={14} />} label="출시일" value={formatKDate(g.releaseDate)} />
            <Meta label="개발사" value={g.developer} />
            <Meta label="퍼블리셔" value={g.publisher} />
            <Meta
              icon={<Star size={14} />}
              label={live ? '이용자 평가 (Steam)' : '이용자 평가 (데모)'}
              value={
                g.rating !== null && g.reviewCount
                  ? `긍정 ${g.rating}% · 리뷰 ${compactNumber(g.reviewCount)}개${d.live?.reviewDesc ? ` · ${d.live.reviewDesc}` : ''}`
                  : g.recommendationsTotal
                    ? `평가 비율 미확보 · 추천 ${compactNumber(g.recommendationsTotal)}건`
                    : '데이터 미확보'
              }
            />
            <Meta icon={<Globe2 size={14} />} label={live ? '한국어 지원 (Steam)' : '한국어 지원 (데모)'} value={KOREAN_LABEL[g.koreanSupport]} />
            <Meta icon={<Monitor size={14} />} label="이용 가능 플랫폼" value={`PC (Windows) · ${launchers.join(', ')}`} />
            <Meta icon={<Users size={14} />} label="멀티플레이" value={g.multiplayer.coop || g.multiplayer.pvp ? `최대 ${g.multiplayer.maxPlayers}인${g.multiplayer.crossplay ? ' · 크로스플레이' : ''}` : '싱글 플레이'} />
            <Meta label="판매처" value={g.stores.map((s) => STORES[s].name).join(', ')} />
            <Meta label={live ? '가격 수집 시작' : '가격 추적 시작'} value={priced ? formatKDate(g.trackingSince) : '수집 전'} />
            {live && <Meta label="동시 접속자 (Steam)" value={g.currentPlayers !== null && g.currentPlayers !== undefined ? `${g.currentPlayers.toLocaleString('ko-KR')}명` : '데이터 미확보'} />}
            {live && d.live?.metacritic ? <Meta label="Metacritic" value={`${d.live.metacritic}점`} /> : null}
            {live && <Meta label="메타데이터 갱신" value={d.live?.metadataUpdatedAt ? formatKDateTime(d.live.metadataUpdatedAt) : '미수집'} />}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <WishlistButton id={g.id} price={g.currentPrice} title={g.title} variant="full" />
            <AlertButton id={g.id} price={g.currentPrice} />
          </div>
        </div>
      </section>

      {/* 섹션 내비게이션 */}
      <nav aria-label="페이지 내 이동" className="sticky top-[97px] z-20 -mx-4 border-y border-border bg-bg/95 px-4 backdrop-blur xl:top-14">
        <div className="flex gap-1 overflow-x-auto py-2 scrollbar-none">
          {SECTIONS.map(([k, l]) => (
            <a key={k} href={`#${k}`} className="focus-ring shrink-0 rounded-md px-2.5 py-1 text-sm text-muted hover:bg-elevated hover:text-fg">
              {l}
            </a>
          ))}
        </div>
      </nav>

      {/* B. 가격 요약 */}
      <section>
        <SectionHeader
          id="summary"
          title={<>가격 요약 <DataTag kind="demo" /> {p && <DataTag kind="sim" />}</>}
          description={
            live
              ? `Steam 한국 스토어 실제 판매가 · 수집 ${g.priceUpdatedAt ? formatKDateTime(g.priceUpdatedAt) : '-'}${g.priceStale ? ' (갱신 지연)' : ''} · 적용 모델 ${model}`
              : `${iso} 기준 · 공식 판매처 최저가 · 적용 모델 ${model}`
          }
        />
        {!priced ? (
          <InsufficientPanel title={g.priceStatus === 'unavailable' ? 'Steam 단독 판매가 확인 불가' : '가격 확인 불가'} days={0} need={need || 1}>
            <p className="mt-2 text-sm text-muted">{g.priceStatus === 'unavailable' ? 'Steam 한국 스토어에서 이 상품의 단독 가격이 제공되지 않습니다 (판매 중단 또는 번들·다른 에디션으로만 판매).' : '아직 가격이 수집되지 않았습니다. 다음 수집 주기에 갱신됩니다.'}</p>
          </InsufficientPanel>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Tile label="정상 가격" value={krw(g.basePrice)} sub={live ? 'Steam 표시 정상가' : '일반판 기준'} />
            <Tile label="현재 최저가" value={krw(g.currentPrice)} sub={`${STORES[g.currentStore].name}${g.currentDiscount ? ` · -${g.currentDiscount}%` : ''}`} tone={g.currentDiscount ? 'success' : undefined} />
            <Tile label={atlLabel(g.dataMode)} value={krw(g.atlPrice)} sub={live ? `${g.trackingSince} 이후 · ${formatKDate(g.atlDate)}` : `${formatKDate(g.atlDate)} 기록`} />
            {p ? (
              <>
                <Tile label={<PredLabel>향후 30일 예상 최저가</PredLabel>} value={krw(h30.expectedMin)} sub={h30.rangeLow === h30.rangeHigh ? '변동 예상 적음' : `${krw(h30.rangeLow)} ~ ${krw(h30.rangeHigh)}`} tone="primary" />
                <Tile label={<PredLabel>예상 절약 금액</PredLabel>} value={krw(h30.expectedSavings).replace('무료', '₩0')} sub={`더 저렴해질 확률 ${prob(h30.probCheaper)}`} tone="success" />
              </>
            ) : (
              <>
                <Tile label={<PredLabel>향후 30일 예상 최저가</PredLabel>} value="예측 보류" sub={`가격 이력 ${g.historyDays}/${need}일`} />
                <Tile label={<PredLabel>예상 절약 금액</PredLabel>} value="예측 보류" sub="이력이 충분해지면 계산" />
              </>
            )}
            <div className="card flex flex-col justify-between p-4">
              <span className="label">AI 구매 시점 추천</span>
              <RecBadge status={g.recommendation.status} size="md" className="mt-2 self-start" />
              <span className="mt-1 text-xs text-muted">30일 기준</span>
            </div>
          </div>
        )}
        {priced && g.currentDiscount > 0 && g.saleEndsAtIso && <SaleCountdown iso={g.saleEndsAtIso} discount={g.currentDiscount} className="mt-3" />}
        {priced && live && g.currentDiscount > 0 && !g.saleEndsAtIso && (
          <p className="mt-3 text-xs text-muted">할인 종료 시각: Steam이 아직 알려주지 않았습니다 (다음 수집 때 다시 확인).</p>
        )}
        {p && <DataNotice status={p.dataSufficiency.status} message={p.dataSufficiency.message} className="mt-3" />}
        {live && d.live && d.live.baseChanges.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            정상가 변동 감지: {d.live.baseChanges.map((c) => `${c.date} ${krw(c.from)}→${krw(c.to)}`).join(', ')}
          </p>
        )}
      </section>

      {/* C. 그래프 */}
      <Card className="p-5">
        <SectionHeader
          id="chart"
          title={<>가격 변동 및 미래 가격 예측 <DataTag kind="demo" /> {p && <DataTag kind="sim" />}</>}
          description={
            live
              ? `수집한 실제 가격 이력(${g.trackingSince}~)${p ? '과 향후 90일 예측' : ''}을 보여줍니다. 수집 이전 가격은 표시하지 않습니다.`
              : '과거 실제 가격(데모)과 향후 90일 예측을 하나의 차트에서 보여줍니다. 마우스를 올리면 날짜·가격·할인율을 확인할 수 있습니다.'
          }
        />
        {d.history.length ? (
          <PriceChart history={d.history} saleWindows={d.saleWindows} curve={p?.curve ?? []} opportunities={p?.opportunities ?? []} today={iso} basePrice={g.basePrice} atlPrice={g.atlPrice} currentPrice={g.currentPrice} />
        ) : (
          <InsufficientPanel title="가격 이력 수집 중" days={0} need={need || 1} />
        )}
        {live && p === null && d.history.length > 0 && <p className="mt-2 text-xs text-muted">미래 가격 예측은 가격 이력이 {need}일 이상 쌓이면 이 차트에 점선으로 표시됩니다 (현재 {g.historyDays}일).</p>}
      </Card>

      {/* F + 7. 구매 시점 */}
      <section>
        <SectionHeader id="timing" title={<>구매 시점 추천 · 맞춤형 분석 <DataTag kind="sim" /></>} description="얼마나 기다릴 수 있는지에 따라 예상 가격과 절약 금액이 달라집니다." />
        {p ? (
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-1">
              <RecommendationCard input={recInput} horizons={p.horizons} />
            </div>
            <Card className="p-5 xl:col-span-2">
              <WaitAnalysis id={g.id} title={g.title} prediction={p} input={recInput} />
            </Card>
          </div>
        ) : (
          <InsufficientPanel title="구매 시점 추천·대기 기간별 분석·희망 가격 분석" days={g.historyDays} need={need}>
            <p className="mt-2 text-sm text-muted">{g.recommendation.headline}</p>
          </InsufficientPanel>
        )}
      </section>

      {/* D. AI 가격 예측 */}
      <Card className="p-5">
        <SectionHeader
          id="forecast"
          title={<>AI 가격 예측 <DataTag kind="sim" /></>}
          description="기간별 예상 최저가는 오늘부터 해당 기간 끝까지의 누적 최저가이며, 긴 기간의 값이 짧은 기간보다 높아지지 않습니다."
        />
        {!p && <InsufficientPanel title="기간별 예상 최저가" days={g.historyDays} need={need} />}
        {p && <PredictionTable horizons={p.horizons} currentPrice={g.currentPrice} />}
        {p && p.opportunities.length > 0 && (
          <div className="mt-5">
            <p className="label mb-2">예측에 반영된 할인 기회 (향후 90일)</p>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {p.opportunities.map((o) => (
                <li key={o.label + o.start} className={`rounded-lg border p-3 text-sm ${o.status === 'confirmed' ? 'border-border' : 'border-dashed border-primary/50'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{o.label}</span>
                    <Badge tone={o.status === 'confirmed' ? 'neutral' : 'primary'}>{o.status === 'confirmed' ? '확정 일정' : '예측'}</Badge>
                  </div>
                  <p className="num mt-1 text-xs text-muted">
                    {o.start.slice(5).replace('-', '/')} ~ {o.end.slice(5).replace('-', '/')} · {o.kind === 'regular' ? '90일 내 발생 확률' : '참여 확률'} {prob(o.prob)} · 할인 시 약 {o.expectedDiscount}%
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-4 text-xs text-subtle">
          {live ? '실제 가격 이력으로 계산한 규칙 기반 예측이며, 실데이터 성능 검증이 끝나기 전입니다.' : '확률·신뢰도는 가상 데이터로 계산한 시뮬레이션이며 검증된 AI 성능이 아닙니다.'} 신뢰도는 데이터 충분도(추적 기간, 할인 기록 수, 유사 게임 근거)를 뜻합니다.{' '}
          <Link href="/predict/accuracy" className="text-primary hover:underline">모델 성능 검증 보기</Link>
        </p>
      </Card>

      {/* E. 예측 근거 */}
      <Card className="p-5">
        <SectionHeader id="factors" title="AI 가격 예측 근거" description="예측에 영향을 준 요인입니다. 데이터가 없는 요인은 임의로 만들지 않고 '데이터 없음'으로 표시합니다." />
        {p ? (
          <>
            <div className="mb-5 rounded-lg border border-border p-4">
              <p className="label mb-2">데이터 출처별 반영 비중 — 자체 기록이 적을수록 유사 게임 비중이 커집니다</p>
              <WeightBar weights={p.weights} />
            </div>
            <FactorList factors={p.factors} />
          </>
        ) : (
          <InsufficientPanel title="예측 근거 분석" days={g.historyDays} need={need} />
        )}
      </Card>

      {/* 유사 게임 분석 */}
      <Card className="p-5">
        <SectionHeader id="similar" title={<>유사 게임 가격 분석 <DataTag kind="demo" /></>} description="출시일을 기준으로 정규화해, 같은 수명주기 시점의 가격 변화를 비교합니다." />
        {d.similar ? <SimilarAnalysisView data={d.similar} title={g.title} currentAgeMonths={ageMonths} /> : <InsufficientPanel title="유사 게임 가격 분석" days={g.historyDays} need={need} />}
      </Card>

      {/* 5. 판매처 비교 */}
      <Card className="p-5">
        <SectionHeader
          id="stores"
          title={<>{live ? 'Steam 가격·에디션' : '판매처별 가격 비교'} <DataTag kind="demo" /></>}
          description={
            priced
              ? `최근 30일 최저가 ${g.historyDays >= 30 ? krw(g.min30) : `수집 ${g.historyDays}일 (확인 불가)`} · 최근 90일 최저가 ${g.historyDays >= 90 ? krw(g.min90) : '확인 불가 (이력 부족)'} · ${atlLabel(g.dataMode)} ${krw(g.atlPrice)}`
              : '가격 확인 불가'
          }
        />
        <StoreComparison prices={d.storePrices} otherEditions={d.otherEditions} title={g.titleEn} steamAppId={g.steamAppId} korean={g.koreanSupport} unavailable={d.unavailableStores} />
      </Card>

      {/* 12. 추가 구매 분석 */}
      <Card className="p-5">
        <SectionHeader id="tools" title="추가 구매 분석" description="에디션·DLC 조합, 구독과의 비용 비교, 시간당 비용을 계산합니다." />
        <PurchaseTools
          editions={d.editions}
          subscriptions={d.subscriptions}
          currentPrice={g.currentPrice}
          expectedMin30={p ? h30.expectedMin : null}
          playtimeMain={g.playtimeMain}
          playtimeComplete={g.playtimeComplete}
          rating={g.rating}
          contentVolume={d.stats.contentVolume}
          medianCostPerHour={medianCph}
        />
      </Card>

      {/* 커뮤니티 */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <SectionHeader id="community" title="지금 구매 vs 대기 투표" href={`/community?game=${g.id}`} hrefLabel="커뮤니티" />
          <VoteWidget id={g.id} seed={seedVotes} />
        </Card>
        <Card className="p-5">
          <SectionHeader title="AI 예측 vs 이용자 예측" />
          <p className="text-sm text-muted">
            이용자들이 등록한 예상 할인 가격과 AI 예측을 비교하고, 실제 가격이 확정되면 누가 더 정확했는지 확인할 수 있습니다.
          </p>
          <Link href={`/community?tab=predict&game=${g.id}`} className="mt-3 inline-flex rounded-lg border border-border px-3 py-2 text-sm hover:bg-elevated">
            내 예상 가격 등록하기
          </Link>
        </Card>
      </div>
    </div>
  );
}

function Meta({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function Tile({ label, value, sub, tone }: { label: React.ReactNode; value: string; sub?: string; tone?: 'success' | 'primary' }) {
  return (
    <div className="card p-4">
      <span className="label">{label}</span>
      <p className={`num mt-2 text-xl font-bold sm:text-2xl ${tone === 'success' ? 'text-success' : tone === 'primary' ? 'text-primary' : ''}`}>{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-muted">{sub}</p>}
    </div>
  );
}
