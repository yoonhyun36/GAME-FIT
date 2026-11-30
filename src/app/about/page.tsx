import type { Metadata } from 'next';
import Link from 'next/link';
import { Database, FileCheck2, KeyRound, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { getStatus } from '@/server/repository';
import { CATALOG } from '@/server/data/catalog';
import { PageHeader, SectionHeader } from '@/components/ui/section';

export const metadata: Metadata = { title: '데이터 출처 및 정책' };

export default function AboutPage() {
  const st = getStatus();
  const rows: [string, string, string][] = [
    ['게임명', '실제 게임명', `${CATALOG.length}개 게임`],
    ['출시일·개발사·퍼블리셔·장르', '공개 정보 참고 (정확성 검증 필요)', '메타데이터 표시용'],
    ['정상가·현재가·판매처 구성', '가상 데모 데이터', '규칙 기반 생성기로 결정론적 생성'],
    ['가격 이력·할인 이력', '가상 데모 데이터', '플랫폼 행사·퍼블리셔 성향을 흉내 낸 가상 이력'],
    ['할인 행사 일정', '가상 데모 데이터', '실제 공지가 아닌 규칙 기반 일정 (확정/예측 구분은 시뮬레이션)'],
    ['이용자 평가·리뷰 수·판매 규모·플레이 시간', '가상 데모 데이터', '유사도 계산·가성비 분석 시연용'],
    ['한국어 지원·멀티플레이·구독 포함 여부', '가상 데모 데이터', '실제와 다를 수 있음'],
    ['가격 예측·확률·신뢰도', '데모 데이터로 계산한 시뮬레이션', '실제 성능 미검증'],
    ['커뮤니티 기존 글·투표·이용자 예측', '가상 데모 데이터', '실제 이용자 활동 아님'],
    ['대표 이미지', '플레이스홀더', '라이선스 확인 전까지 사용하지 않음'],
  ];
  return (
    <div className="space-y-10">
      <PageHeader icon={<Database className="text-primary" />} title="데이터 출처 및 정책" description="GAME FIT이 어떤 데이터를 쓰는지, 무엇이 실제이고 무엇이 데모인지 투명하게 공개합니다." />

      <section className="card border-warning/50 p-5">
        <p className="font-semibold">현재 데이터 모드: <span className="text-warning">데모</span></p>
        <p className="mt-1 text-sm text-muted">{st.message}</p>
        <p className="mt-2 text-xs text-subtle">
          기준일 {st.today} · IsThereAnyDeal 키 {st.providers.itad.configured ? '설정됨' : '미설정'} · Steam 키 {st.providers.steam.configured ? '설정됨' : '미설정'} · 상태 API: <a className="text-primary hover:underline" href="/api/status">/api/status</a>
        </p>
      </section>

      <section>
        <SectionHeader title="실제 데이터와 데모 데이터 구분" />
        <div className="card overflow-x-auto">
          <table className="table-base min-w-[640px]">
            <thead><tr><th>항목</th><th>출처</th><th>비고</th></tr></thead>
            <tbody>
              {rows.map(([a, b, c]) => (
                <tr key={a}><td className="font-medium">{a}</td><td className={b.includes('데모') || b.includes('시뮬레이션') || b.includes('플레이스홀더') ? 'text-warning' : 'text-success'}>{b}</td><td className="text-muted">{c}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="api" className="scroll-mt-28">
        <SectionHeader title="실제 데이터 연동 계획 (3단계)" />
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { icon: Database, t: 'IsThereAnyDeal API', d: '판매처별 현재가·가격 이력·역대 최저가. 공식/공인 판매처 허용 목록으로 필터링.' },
            { icon: Database, t: 'Steam 공식 API·허가된 인터페이스', d: '앱 메타데이터, 위시리스트·라이브러리(이용자 동의 기반) 연동.' },
            { icon: Database, t: '각 판매처 제공 API·공식 행사 공지', d: 'Epic·STOVE·GOG 등 제공 범위 내 가격과 공식 할인 행사 일정.' },
            { icon: Database, t: '허가된 메타데이터·이미지 서비스', d: '라이선스가 확인된 대표 이미지와 메타데이터만 사용.' },
          ].map((x) => (
            <div key={x.t} className="card p-4">
              <p className="flex items-center gap-2 font-semibold"><x.icon size={16} className="text-primary" /> {x.t}</p>
              <p className="mt-1 text-sm text-muted">{x.d}</p>
            </div>
          ))}
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex gap-2"><FileCheck2 size={16} className="mt-0.5 shrink-0 text-success" /> 연동 전 각 API 문서와 이용 약관에서 상업적 이용, 데이터 저장·가공·재배포 제한을 확인하고 준수합니다.</li>
          <li className="flex gap-2"><KeyRound size={16} className="mt-0.5 shrink-0 text-success" /> API 키는 서버 환경변수(ITAD_API_KEY, STEAM_API_KEY)로만 관리하며 프런트엔드 번들에 노출하지 않습니다.</li>
          <li className="flex gap-2"><Database size={16} className="mt-0.5 shrink-0 text-success" /> 실제 데이터와 데모 데이터를 한 화면에 섞지 않습니다. 실데이터 모드에서는 데모 생성기를 비활성화합니다.</li>
        </ul>
      </section>

      <section>
        <SectionHeader title="운영 원칙" />
        <div className="grid gap-3 md:grid-cols-3">
          <div className="card p-4"><p className="flex items-center gap-2 font-semibold"><Scale size={16} className="text-primary" /> 추천 독립성</p><p className="mt-1 text-sm text-muted">광고·제휴 관계는 예측·추천 계산의 입력값이 아닙니다. 판매처 정렬은 가격순이며 링크에 제휴 코드를 넣지 않습니다.</p></div>
          <div className="card p-4"><p className="flex items-center gap-2 font-semibold"><ShieldCheck size={16} className="text-primary" /> 공식 판매처만</p><p className="mt-1 text-sm text-muted">플랫폼·퍼블리셔 스토어와 퍼블리셔 공인 키 판매처만 비교하며, 비공식 키 재판매처는 제외합니다. 같은 에디션끼리만 비교합니다.</p></div>
          <div className="card p-4"><p className="flex items-center gap-2 font-semibold"><Sparkles size={16} className="text-primary" /> 정직한 예측</p><p className="mt-1 text-sm text-muted">검증 전 예측은 시뮬레이션으로 표시하고, 데이터가 없는 요인은 만들어 쓰지 않으며, 가격을 보장하는 표현을 쓰지 않습니다.</p></div>
        </div>
      </section>

      <section>
        <SectionHeader title="예측 모델과 확장 계획" />
        <div className="card space-y-2 p-5 text-sm text-muted">
          <p>현재 모델은 과거 가격 기록, 할인 주기·할인율, 마지막 할인 이후 경과 기간, 출시 이후 경과 기간, 퍼블리셔·개발사·시리즈·유사 게임 패턴, 플랫폼 행사 일정을 결합하는 <b className="text-fg">규칙 기반 복합 모델</b>입니다.</p>
          <p>각 할인 기회의 &lsquo;참여 확률&rsquo;과 &lsquo;할인 폭&rsquo;을 추정하는 함수가 모듈로 분리되어 있어, 충분한 실데이터가 쌓이면 이 함수를 학습 모델(예: 그래디언트 부스팅, 생존 분석)로 교체하고 동일한 백테스트로 비교할 수 있습니다.</p>
          <p><Link href="/predict/accuracy" className="text-primary hover:underline">예측 정확도 평가 페이지</Link>는 MAE, 할인 발생 여부 정확도, 할인 시점 오차, 확률 보정, 단순 패턴 모델 대비 성능을 같은 기준으로 공개합니다.</p>
        </div>
      </section>
    </div>
  );
}
