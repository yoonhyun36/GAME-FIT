import type { Metadata } from 'next';
import { AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';
import { getBacktest } from '@/server/repository';
import { PageHeader, SectionHeader } from '@/components/ui/section';
import { AccuracyCharts } from '@/components/predict/AccuracyCharts';
import { DataTag } from '@/components/game/DataTag';

export const metadata: Metadata = { title: '예측 모델 성능 검증' };

export default function AccuracyPage() {
  const r = getBacktest();
  const n = r.test.find((m) => m.modelId === r.selectedModel)!.n;
  return (
    <div className="space-y-8">
      <PageHeader
        icon={<FlaskConical className="text-primary" />}
        title={<>예측 모델 성능 검증 <DataTag kind="demo" /></>}
        description="시간 순서를 지킨 백테스트(walk-forward)로 네 가지 모델을 같은 검증 데이터에서 비교하고, 정확도가 가장 높은 모델을 서비스에 적용합니다."
      />
      <div role="alert" className="flex gap-3 rounded-xl border border-warning/50 bg-warning-soft/60 p-4 text-sm">
        <AlertTriangle className="mt-0.5 shrink-0 text-warning" size={18} />
        <div>
          <p className="font-semibold">이 결과는 실제 예측 성능이 아닙니다</p>
          <p className="mt-1 text-muted">
            실제 가격 API가 연결되지 않아, 가상 데모 가격 이력으로 검증 파이프라인을 실행한 결과입니다. 데모 데이터는 퍼블리셔 성향·수명주기 패턴을 포함하도록 생성되었기 때문에
            실제 시장보다 예측이 쉬울 수 있습니다. 실제 데이터를 연동하면 같은 파이프라인으로 다시 검증해 공개합니다.
          </p>
        </div>
      </div>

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

      <div className="card border-primary/50 p-5">
        <p className="label">선정 모델</p>
        <p className="mt-1 text-xl font-bold">모델 {r.selectedModel}</p>
        <p className="mt-1 text-sm text-muted">{r.selectionReason}</p>
      </div>

      <AccuracyCharts report={r} />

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
            <div><dt className="font-medium">기준선 모델</dt><dd className="text-muted">현재가 유지(아무 변화 없음), 작년 동기 패턴 반복(단순 과거 할인 패턴)</dd></div>
          </dl>
        </div>
      </section>
    </div>
  );
}
