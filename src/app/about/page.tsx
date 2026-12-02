import type { Metadata } from 'next';
import Link from 'next/link';
import { Database, FileCheck2, KeyRound, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { getStatus } from '@/server/repository';
import { getWorld } from '@/server/world';
import { CATALOG } from '@/server/data/catalog';
import { PageHeader, SectionHeader } from '@/components/ui/section';

export const metadata: Metadata = { title: '데이터 출처 및 정책' };

const LIVE_ROWS: [string, string, string][] = [
  ['게임명·한국어 표기·시리즈', '운영자 입력 (공식 표기 기준)', '수집기가 바꾸지 않음'],
  ['출시일·개발사·배급사·장르·카테고리·소개·대표 이미지', '실데이터 — Steam 한국 스토어', '주 1회 갱신'],
  ['한국어 지원 여부', '실데이터 — Steam 지원 언어 표기', '* 표시 = 음성 지원'],
  ['정상가·현재가·할인율 (Steam)', '실데이터 — Steam 한국 스토어(KRW)', '3시간 주기 수집 (설정 변경 가능)'],
  ['에디션·번들 가격과 구성', '실데이터 — Steam 패키지 정보', '일 1회 갱신'],
  ['가격 변동 이력·수집 기간 최저가', '실데이터 — GAME FIT 자체 수집분', '수집 시작 이전 이력은 없음 (허가된 이력 제공처 연동 전)'],
  ['할인 시작일', '실데이터 — 수집 중 감지한 시각', '수집 주기만큼 오차 가능'],
  ['할인 종료일·시각', '실데이터 — Steam 공식 Web API (IStoreBrowseService)', 'Steam이 알려준 종료 예정 시각 · 매 수집마다 확인'],
  ['이용자 평가 비율·리뷰 수·평가 등급', '실데이터 — Steam 공식 Web API 평가 요약', '매 수집마다 갱신 (전체 언어 기준)'],
  ['동시 접속자 수', '실데이터 — Steam Web API', '일 1회'],
  ['Epic·STOVE·GOG 등 다른 판매처 가격', '다루지 않음', 'GAME FIT은 현재 Steam 전용 서비스 (허가된 데이터 경로 확보 전)'],
  ['Steam 계정 연동 (찜 목록)', 'Steam 공식 로그인(OpenID) + 공식 Web API', '이용자가 직접 로그인한 경우만 · 공개 찜 목록만 · 서버에 저장하지 않음'],
  ['플레이 시간·구독 포함 여부·무료 배포', '데이터 미확보', '허가된 데이터 출처 없음'],
  ['공식 할인 행사 일정', '운영자 입력 (공식 공지 URL 필수)', '등록된 일정만 표시·예측에 사용'],
  ['가격 예측·확률·신뢰도', '실데이터 기반 규칙 예측', '이력이 기준 일수 이상인 게임만, 실데이터 검증 전'],
  ['커뮤니티 글·투표·이용자 예측', '이 브라우저에 저장된 본인 기록만', '서버 저장·다른 이용자 공유는 준비 중'],
];

export default async function AboutPage() {
  const st = await getStatus();
  const w = await getWorld();
  const live = st.mode === 'live';
  const demoRows: [string, string, string][] = [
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
  const rows = live ? LIVE_ROWS : demoRows;
  return (
    <div className="space-y-10">
      <PageHeader icon={<Database className="text-primary" />} title="데이터 출처 및 정책" description="GAME FIT이 어떤 데이터를 쓰는지, 무엇이 실제이고 무엇이 데모인지 투명하게 공개합니다." />

      <section className="card border-warning/50 p-5">
        <p className="font-semibold">
          현재 데이터 모드: {live ? <span className="text-success">실데이터</span> : <span className="text-warning">데모</span>}
        </p>
        <p className="mt-1 text-sm text-muted">{st.message}</p>
        <p className="mt-2 text-xs text-subtle">
          기준일 {st.today} · DB {st.providers.database.configured ? '연결됨' : '미설정'}
          {live && ` · 가격 확보 ${st.pricedGames}/${st.totalGames}개 게임 · 마지막 수집 ${st.collectedAt ?? '없음'}`} · 상태 API: <a className="text-primary hover:underline" href="/api/status">/api/status</a>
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

      {live && w.live && (
        <section>
          <SectionHeader title="데이터 제공처별 이용 조건" description="운영자가 확인한 이용 조건입니다. 허가되지 않은 출처에서는 수집하지 않습니다." />
          <div className="card overflow-x-auto">
            <table className="table-base min-w-[760px]">
              <thead><tr><th>제공처</th><th>상태</th><th>수집</th><th>조건·비고</th></tr></thead>
              <tbody>
                {w.live.sources.filter((x) => x.id !== 'demo').map((x) => (
                  <tr key={x.id}>
                    <td className="font-medium">{x.name}</td>
                    <td className={x.permission.startsWith('allowed') ? 'text-success' : 'text-warning'}>
                      {{ allowed: '허용', allowed_with_conditions: '조건부 허용', needs_permission: '허가 필요', prohibited: '자동 수집 금지', unverified: '조건 미확인' }[x.permission] ?? x.permission}
                    </td>
                    <td>{x.enabled ? '수집 중' : '수집 안 함'}</td>
                    <td className="text-xs text-muted">{x.conditions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section id="api" className="scroll-mt-28">
        <SectionHeader title="실제 데이터 연동 계획 (3단계)" />
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { icon: Database, t: 'Steam 공식 API (연동 완료)', d: '한국 스토어 가격·할인 종료 시각·평가 요약·동시 접속자, Steam 로그인 기반 찜 목록 불러오기.' },
            { icon: Database, t: '다른 판매처 (허가 확보 후)', d: 'Epic·STOVE·GOG 등은 공식 데이터 제공·제휴 경로가 확보되면 추가합니다. 그 전까지 GAME FIT은 Steam 전용입니다.' },
            { icon: Database, t: '가격 이력 제공처 (허가 확보 후)', d: '수집 시작 이전의 과거 가격 이력은 이용 허가를 받은 제공처가 있을 때만 사용합니다.' },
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
