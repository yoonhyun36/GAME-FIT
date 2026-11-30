import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, CalendarRange, GitCompareArrows, Layers, LineChart, Scale, Timer } from 'lucide-react';
import { getBacktest, getPricedSummaries, getStatus } from '@/server/repository';
import { MODEL_CONFIGS } from '@/server/prediction/model';
import { krw } from '@/lib/format';
import { PageHeader, SectionHeader } from '@/components/ui/section';
import { DataTag } from '@/components/game/DataTag';
import { PredictionBoard } from '@/components/predict/PredictionBoard';

export const metadata: Metadata = { title: 'AI 가격 예측' };

const STEPS = [
  { icon: Layers, t: '데이터 수집', d: '판매처별 일별 가격 이력, 플랫폼·퍼블리셔 할인 행사 일정, DLC·후속작 일정을 모읍니다.' },
  { icon: GitCompareArrows, t: '유사 게임 선정', d: '퍼블리셔·개발사·시리즈·장르·출시가·경과 기간·판매 규모·리뷰 규모·플랫폼·할인 패턴으로 유사도를 계산합니다.' },
  { icon: CalendarRange, t: '출시일 기준 정규화', d: '같은 날짜가 아니라 출시 후 1·3·6·9·12·18·24·36개월 등 같은 수명주기 시점끼리 비교합니다.' },
  { icon: Timer, t: '할인 기회 추정', d: '각 행사의 참여 확률과 할인 폭, 마지막 할인 이후 경과 기간에 따른 일반 할인 발생 확률을 추정합니다.' },
  { icon: Scale, t: '출처별 가중 결합', d: '자체 기록 비중 = n / (n + k) × 규칙성 보정. 자체 기록이 적을수록 유사 게임·퍼블리셔 데이터 비중이 커집니다.' },
  { icon: LineChart, t: '누적 최저가 분포', d: '기간별 최대 할인율 분포로 예상 최저가·범위·확률을 계산하고, 규칙에 따라 구매 시점을 추천합니다.' },
];

export default async function PredictPage() {
  const games = await getPricedSummaries();
  const bt = await getBacktest();
  const status = await getStatus();
  const live = status.mode === 'live';
  const testSel = bt.test.find((m) => m.modelId === bt.selectedModel)!;
  const predictable = games.filter((g) => g.predictionAvailable).length;
  return (
    <div className="space-y-10">
      <PageHeader
        icon={<BrainCircuit className="text-primary" />}
        title={<>AI 가격 예측 <DataTag kind="sim" /></>}
        description="GAME FIT의 핵심은 지금 가장 싼 곳이 아니라 '언제 사야 하는가'입니다. 규칙 기반 복합 예측 모델이 게임별 미래 가격과 구매 시점을 계산합니다."
      />

      <section>
        <SectionHeader title="예측 방법" description="초기 버전은 설명 가능한 규칙 기반 모델이며, 데이터가 충분해지면 같은 구조에서 머신러닝 모델로 교체할 수 있도록 설계했습니다." />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.t} className="card p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <s.icon size={16} />
                </span>
                <span className="font-semibold">
                  {i + 1}. {s.t}
                </span>
              </div>
              <p className="mt-2 text-sm text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <SectionHeader title="비교 모델과 선정 결과" href="/predict/accuracy" hrefLabel="성능 검증 자세히" className="mb-3" />
          <ul className="space-y-2">
            {(['A', 'B', 'C', 'D'] as const).map((m) => {
              const t = bt.test.find((x) => x.modelId === m)!;
              return (
                <li key={m} className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 ${m === bt.selectedModel ? 'border-primary bg-primary-soft/40' : 'border-border'}`}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-elevated font-black">{m}</span>
                  <span className="min-w-0 flex-1 text-sm">{MODEL_CONFIGS[m].description}</span>
                  <span className="num text-sm text-muted">{bt.status === 'ok' ? `검증 MAE ${krw(t.mae)}` : '실데이터 검증 전'}</span>
                  {m === bt.selectedModel && <span className="rounded bg-primary px-1.5 py-0.5 text-[11px] font-bold text-white">현재 적용</span>}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-subtle">
            {bt.selectionReason} {live ? '' : '데모 데이터 기준 결과로 실제 시장 성능이 아닙니다.'}
          </p>
        </div>
        <div className="card flex flex-col p-5">
          <p className="font-semibold">정직한 예측 표시 원칙</p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>· 예측값은 ✦ 표시와 보라색으로 실제 관측값과 구분합니다.</li>
            <li>· 신뢰도는 &lsquo;데이터 충분도&rsquo;이며 정확도가 아닙니다.</li>
            <li>· 데이터가 없는 요인은 임의로 채우지 않고 &lsquo;데이터 없음&rsquo;으로 표시합니다.</li>
            <li>· 실제 데이터 검증 전에는 확률을 &lsquo;검증 전 예측&rsquo;으로 표시합니다.</li>
            <li>· 가격 이력이 부족한 게임은 예측하지 않고 &lsquo;예측 보류&rsquo;로 표시합니다.</li>
            <li>· 광고·제휴는 예측과 추천 계산에 사용되지 않습니다.</li>
          </ul>
          <Link href="/predict/accuracy" className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-primary hover:underline">
            {bt.status === 'ok' ? `검증 구간 MAE ${krw(testSel.mae)}` : '검증 현황'} · 자세히 <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      <section>
        <SectionHeader
          title={<>게임별 예측 현황 <DataTag kind="sim" /></>}
          description={live ? `가격 확보 ${games.length}개 중 예측 가능 ${predictable}개 (가격 이력 ${status.mode === 'live' ? '90' : ''}일 이상) — 나머지는 예측 보류` : `추적 중인 ${games.length}개 게임의 기간별 예측 요약`}
        />
        <PredictionBoard games={games} />
      </section>
    </div>
  );
}
