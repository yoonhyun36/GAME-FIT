import type { Metadata } from 'next';
import { AlertTriangle, CheckCircle2, Database, FlaskConical } from 'lucide-react';
import { getBacktest, getDemoReferenceBacktest, getLivePredictionStats, getStatus } from '@/server/repository';
import { PageHeader, SectionHeader } from '@/components/ui/section';
import { AccuracyCharts } from '@/components/predict/AccuracyCharts';
import { DataTag } from '@/components/game/DataTag';
import { krw, pct } from '@/lib/format';
import type { BacktestReport } from '@/lib/types';

export const metadata: Metadata = { title: '예측 모델 성능 검증' };

function Summary({ r }: { r: BacktestReport }) {
  const n = r.test.find((m) => m.modelId === r.selectedModel)?.n ?? 0;
  return (
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ['예측 대상', `향후 ${r.horizon}일 누적 최저가`],
        ['선정 구간', `${r.selectionPeriod.from} ~ ${r.selectionPeriod.to} · 기준일 ${r.selectionPeriod.cutoffs}개`],
        ['검증 구간', `${r.testPeriod.from} ~ ${r.testPeriod.to} · 기준일 ${r.testPeriod.cutoffs}개`],
        ['검증 예측 수', `모델당 ${n.toLocaleString()}건 (14일 간격)`],
      ].map(([l, v]) => (
        <div key={l} className="card p-4">
          <p className="label">{l}</p>
          <p className="num mt-1.5 font-semibold">{v}</p>
        </div>
      ))}
    </section>
  );
}

export default async function AccuracyPage() {
  const status = await getStatus();
  const live = status.mode === 'live';
  const r = await getBacktest();
  const stats = live ? await getLivePredictionStats() : null;
  const demoRef = live ? await getDemoReferenceBacktest() : null;
  return (
    <div className="space-y-8">
      <PageHeader
        icon={<FlaskConical className="text-primary" />}
        title={<>예측 모델 성능 검증 <DataTag kind="demo" /></>}
        description="시간 순서를 지킨 백테스트(walk-forward)로 네 가지 모델을 같은 검증 데이터에서 비교하고, 정확도가 가장 높은 모델을 서비스에 적용합니다."
      />

      {live ? (
        <div role="note" className="flex gap-3 rounded-xl border border-success/40 bg-success-soft/50 p-4 text-sm">
          <Database className="mt-0.5 shrink-0 text-success" size={18} />
          <div>
            <p className="font-semibold">실데이터 기반 검증</p>
            <p className="mt-1 text-muted">
              아래 1·2번은 실제로 수집한 Steam 한국 스토어 가격만 사용합니다. 3번의 가상 데이터 결과는 파이프라인 시연용 참고 자료이며 실제 성능과 섞어 해석하지 마세요.
            </p>
          </div>
        </div>
      ) : (
        <div role="alert" className="flex gap-3 rounded-xl border border-warning/50 bg-warning-soft/60 p-4 text-sm">
          <AlertTriangle className="mt-0.5 shrink-0 text-warning" size={18} />
          <div>
            <p className="font-semibold">이 결과는 실제 예측 성능이 아닙니다</p>
            <p className="mt-1 text-muted">
              데모 모드에서는 가상 가격 이력으로 검증 파이프라인을 실행합니다. 데모 데이터는 퍼블리셔 성향·수명주기 패턴을 포함하도록 생성되었기 때문에 실제 시장보다 예측이 쉬울 수 있습니다.
            </p>
          </div>
        </div>
      )}

      <section className="space-y-4">
        <SectionHeader title={live ? '1. 실데이터 백테스트 (과거 시점 재현)' : '가상 데이터 백테스트'} description="기준일까지의 데이터만으로 예측하고, 이후 실제 최저가와 비교합니다." />
        {r.status === 'ok' ? (
          <>
            <Summary r={r} />
            <div className="card border-primary/50 p-5">
              <p className="label">선정 모델</p>
              <p className="mt-1 text-xl font-bold">모델 {r.selectedModel}</p>
              <p className="mt-1 text-sm text-muted">{r.selectionReason}</p>
            </div>
            <AccuracyCharts report={r} />
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-5 text-sm">
            <p className="font-semibold">검증 데이터 부족 — 성능 수치를 표시하지 않습니다</p>
            <p className="mt-1 text-muted">
              백테스트에 쓸 수 있는 예측이 모델당 {r.rowsAvailable}건으로 최소 {r.minRowsRequired}건에 못 미칩니다. 게임별 가격 이력이 최소 {status.mode === 'live' ? '90' : '14'}일 이상 쌓이고 그 뒤 30일이 지나야 첫 검증이 가능합니다.
            </p>
            <p className="mt-2 text-muted">{r.selectionReason}</p>
          </div>
        )}
      </section>

      {live && (
        <section className="space-y-4">
          <SectionHeader title="2. 서비스에서 생성한 원본 예측 vs 실제 결과" description="매일 저장한 예측(수정·삭제 불가)을 예측 기간이 끝난 뒤 실제 가격과 비교합니다." />
          {!stats || stats.resolved.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted">
              저장된 예측 {stats?.predictions ?? 0}건{stats?.first ? ` (${stats.first} ~ ${stats.last})` : ''} · 결과가 확정된 예측이 아직 없습니다. 예측은 가격 이력이 충분한 게임부터 매일 저장되며, 각 예측 기간(7·30·90일)이 지난 뒤 결과가 기록됩니다.
            </div>
          ) : (
            <div className="card overflow-x-auto">
              <table className="table-base min-w-[860px]">
                <thead>
                  <tr>
                    <th>기간</th>
                    <th>모델</th>
                    <th className="text-right">결과 확정 예측</th>
                    <th className="text-right">평균 절대 오차</th>
                    <th className="text-right">할인 발생 정확도</th>
                    <th className="text-right">Brier</th>
                    <th className="text-right">할인 시점 오차</th>
                    <th className="text-right">추천 따를 때 평균 절약</th>
                    <th className="text-right">수집 커버리지</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.resolved.map((x) => (
                    <tr key={`${x.horizon}-${x.model}`}>
                      <td>{x.horizon}일</td>
                      <td className="font-medium">모델 {x.model}</td>
                      <td className="num text-right">{x.n.toLocaleString()}</td>
                      <td className="num text-right">{krw(x.mae)}</td>
                      <td className="num text-right">{pct(x.direction * 100, 1)}</td>
                      <td className="num text-right">{x.brier.toFixed(3)}</td>
                      <td className="num text-right">{x.timing === null ? '—' : `${x.timing.toFixed(1)}일`}</td>
                      <td className="num text-right">{krw(x.savings).replace('무료', '₩0')}</td>
                      <td className="num text-right">{pct(x.coverage * 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {live && demoRef && (
        <details className="card p-5">
          <summary className="cursor-pointer font-semibold">
            3. 참고용 · 가상 데이터 시뮬레이션 결과 <span className="ml-1 rounded border border-warning/50 px-1.5 py-0.5 text-[11px] text-warning">실제 성능 아님</span>
          </summary>
          <p className="mt-2 text-sm text-muted">데모 생성기로 만든 가상 가격 이력에서 같은 파이프라인을 실행한 결과입니다. 모델 구조 시연용이며 실제 서비스 성능으로 인용하면 안 됩니다.</p>
          <div className="mt-4 space-y-4">
            <Summary r={demoRef} />
            <AccuracyCharts report={demoRef} />
          </div>
        </details>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <SectionHeader title="미래 정보 누출 방지" className="mb-3" />
          <ul className="space-y-2 text-sm">
            {r.leakageChecks.map((c) => (
              <li key={c} className="flex gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" />
                {c}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-subtle">자동 테스트(tests/leakage.test.ts)가 &lsquo;기준일 이후 데이터를 제거한 데이터셋&rsquo;과 &lsquo;전체 데이터셋&rsquo;의 예측 결과가 동일함을 확인합니다.</p>
        </div>
        <div className="card p-5">
          <SectionHeader title="지표 설명" className="mb-3" />
          <dl className="space-y-2 text-sm">
            <div><dt className="font-medium">평균 절대 오차 (MAE)</dt><dd className="text-muted">예상 최저가와 실제 최저가 차이의 평균 (원)</dd></div>
            <div><dt className="font-medium">할인 발생 정확도</dt><dd className="text-muted">&lsquo;현재가보다 저렴해질 확률 ≥ 50%&rsquo; 예측이 실제 하락 여부와 일치한 비율</dd></div>
            <div><dt className="font-medium">Brier 점수</dt><dd className="text-muted">확률 예측의 오차 제곱 평균. 0에 가까울수록 좋음</dd></div>
            <div><dt className="font-medium">할인 시점 오차</dt><dd className="text-muted">예측한 첫 하락일과 실제 첫 하락일의 차이 (둘 다 있는 경우)</dd></div>
            <div><dt className="font-medium">추천 따를 때 절약</dt><dd className="text-muted">&lsquo;대기&rsquo; 추천이면 예상 최저가 이하로 떨어진 첫날(없으면 기간 마지막 날) 구매, 아니면 즉시 구매했다고 가정한 절약액 (음수 = 손해)</dd></div>
            <div><dt className="font-medium">기준선 모델</dt><dd className="text-muted">현재가 유지(아무 변화 없음), 작년 동기 패턴 반복(단순 과거 할인 패턴)</dd></div>
          </dl>
        </div>
      </section>
    </div>
  );
}
