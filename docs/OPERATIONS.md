# GAME FIT 운영 가이드 (실데이터 모드)

이 문서는 데모 사이트를 **실데이터 모드**로 전환하고 운영하는 절차입니다. 모든 서비스는 무료 요금제로 시작할 수 있습니다.

## 1. 필요한 외부 계정

| 서비스 | 용도 | 무료로 시작 | 발급·설정 |
|---|---|---|---|
| Supabase | PostgreSQL 데이터베이스 | Free (DB 500 MB, 7일 미사용 시 일시정지) | https://supabase.com 가입 → New project (Region: Northeast Asia (Seoul) 권장) |
| Vercel | 웹 호스팅·크론 | Hobby (비상업용, 크론 하루 1회) | 이미 사용 중인 프로젝트 |
| GitHub | 3시간 주기 수집 실행 (Actions) | 공개 저장소 무료 / 비공개 월 2,000분 | 저장소 Settings → Secrets |

필요 없는 것: Steam API 키(현재 기능은 키 없이 동작), 유료 AI API(사용하지 않음).

## 2. 데이터베이스 만들기

1. Supabase 프로젝트 생성 → **Connect** 버튼 → 연결 문자열 두 개를 복사합니다.
   - Transaction pooler (포트 6543): Vercel 용 `DATABASE_URL`
   - Session pooler (포트 5432): 마이그레이션·백업용
2. 내 컴퓨터에서 스키마를 만듭니다 (Node.js 20 필요):

```bash
DATABASE_URL="<Session pooler 연결 문자열>" npm run db:migrate
```

   SQL Editor 를 쓰려면 `supabase/migrations/0001~0003*.sql` 을 순서대로 실행해도 됩니다.
3. 모든 테이블에 RLS 가 켜지고 공개(anon) 정책이 없으므로, Supabase 공개 API 키로는 데이터에 접근할 수 없습니다. 사이트는 서버에서만 DB에 접속합니다. **Supabase 의 anon/service_role 키는 이 프로젝트에 넣지 마세요.**

## 3. Vercel 환경변수

Vercel → Project → Settings → Environment Variables (Production):

| 이름 | 값 |
|---|---|
| `DATA_MODE` | `live` |
| `DATABASE_URL` | Transaction pooler 연결 문자열 |
| `CRON_SECRET` | `openssl rand -hex 32` 결과 |
| `ADMIN_PASSWORD` | 12자 이상 비밀번호 |
| `ADMIN_SESSION_SECRET` | `openssl rand -hex 32` 결과 |
| `STEAM_SESSION_SECRET` (선택) | `openssl rand -hex 32` 결과 — Steam 로그인 쿠키 서명용. 없으면 `ADMIN_SESSION_SECRET` 사용 |
| `STEAM_API_KEY` (선택) | 보유 게임 불러오기용. https://steamcommunity.com/dev/apikey 에서 발급 |

저장 후 **Redeploy**. `vercel.json` 의 크론(매일 03:00 KST)이 자동 등록됩니다.

## 4. 첫 수집과 3시간 주기 수집

1. `https://<도메인>/admin` → 로그인 → **주기 작업 전체 실행**. (또는 메타데이터 → 가격 → 에디션 가격 순서로 버튼 실행)
2. 3시간 주기: GitHub 저장소 → Settings → Secrets and variables → Actions 에 등록
   - `GAMEFIT_BASE_URL` = `https://<도메인>`
   - `CRON_SECRET` = Vercel 과 같은 값
   - `.github/workflows/collect.yml` 이 매 3시간(17분)마다 `/api/cron/collect` 를 호출합니다. Actions 탭에서 수동 실행(Run workflow)도 가능합니다.
3. 주기 변경: 관리자 페이지 **운영 설정**의 수집 주기(갱신 지연 판정 기준)와 워크플로의 `cron` 값을 함께 바꿉니다. Vercel Pro 로 전환하면 `vercel.json` 의 크론을 `0 */3 * * *` 로 바꿔 GitHub Actions 없이 운영할 수 있습니다.

수집 작업과 주기

| 작업 | 내용 | 주기 | 외부 호출 |
|---|---|---|---|
| prices | Steam 한국 현재가 (25개씩 묶음) | 매 실행 | 게임 46개 기준 2회 |
| metadata | 소개·출시일·장르·한국어·에디션 목록 | 게임별 7일 | 실행당 최대 12회 |
| editions | 에디션·번들 가격과 구성 | 20시간 | 실행당 최대 30회 |
| reviews | 평가 비율·등급 + 할인 종료 시각 (Steam 공식 Web API `IStoreBrowseService/GetItems`) | 매 실행 (prices 다음) | 게임 50개당 1회 |
| players | 동시 접속자 | 20시간 | 게임 수만큼 |
| fx | 환율 (해외 판매처 연결 시 사용) | 20시간 | 1회 |
| predictions | 예측 저장 (이력 충분한 게임만, 모델 A~D) | 20시간 | 없음 |
| resolve | 기간 끝난 예측의 실제 결과 기록 | 20시간 | 없음 |

## 5. 예측이 나타나는 시점

- 가격 이력은 **수집을 시작한 날부터** 쌓입니다. Steam 은 과거 가격 이력을 제공하지 않습니다.
- 게임별 이력이 `min_history_days_for_prediction`(기본 90일) 이상이 되면 예측·구매 시점 추천이 표시됩니다. 그 전에는 '예측 보류'.
- 실데이터 백테스트(성능 검증 페이지)는 예측 가능 게임이 생기고 그 뒤 30일이 지나 표본 60건 이상이 모이면 수치를 표시합니다.
- 과거 이력을 즉시 확보하려면 IsThereAnyDeal 등 이력 제공처의 **이용 허가**가 필요합니다 (docs/DATA_SOURCES.md).

## 6. 공식 할인 행사 등록

관리자 → 공식 행사 일정 에서 판매처가 **공식 발표한** 일정만 공지 URL 과 함께 등록합니다. 공지일을 정확히 입력해야 백테스트에서 미래 정보가 섞이지 않습니다. 같은 행사를 해마다 같은 시리즈 ID(예: `steam-summer`)로 등록하면 다음 해 일정을 과거 패턴으로 예측합니다.

## 7. 모니터링·장애 대응

- `/api/health`: 가격이 수집 주기 × 2 이상 갱신되지 않거나 DB 연결이 안 되면 503. UptimeRobot·Better Stack 등 무료 모니터에 등록하세요.
- 관리자 현황: 작업별 성공률, 오류 목록, 429(호출 제한) 횟수, 누락 데이터.
- 사이트 상단 배너가 '가격 갱신 지연'(빨간색)으로 바뀌면 GitHub Actions 실행 기록과 관리자 오류 목록을 확인합니다.
- Steam 이 일시 장애면 각 호출을 최대 2회 재시도(429 는 10초 이상 대기)하고 실패는 로그에 남깁니다. 다음 실행에서 자동으로 다시 시도합니다.
- 평가 비율은 Steam 공식 Web API 의 평가 요약을 사용합니다 (이전의 `appreviews` 리다이렉트 문제 해결).
- 할인 종료 시각은 수집한 가격과 **같은 구매 옵션**의 종료 시각만 사용합니다. 일치하는 옵션이 없으면 '판매처 미제공'으로 두고 추정하지 않습니다.

## 8. 백업

- Supabase Free 는 자동 백업이 없습니다(일시정지 위험 포함). 주 1회 이상 수동 백업을 권장합니다.

```bash
DATABASE_URL="<Session pooler 연결 문자열>" ./scripts/backup.sh backups
```

- 복원: `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" backups/<파일>.dump`
- 상용화 시 Supabase Pro(일일 백업 포함, 월 $25부터)를 권장합니다.

## 9. 보안 체크리스트

- [x] API 키·DB 문자열은 서버 환경변수만 사용 (클라이언트 번들 검사 완료)
- [x] 관리자 페이지: 비밀번호 + 서명된 HttpOnly·SameSite=Strict 쿠키, 미들웨어에서 차단, 검색엔진 비노출, 로그인 시도 분당 5회 제한
- [x] 크론 엔드포인트: `CRON_SECRET` Bearer 토큰 필수
- [x] Supabase RLS 활성화, 공개 정책 없음
- [x] 예측 원본 수정·삭제 차단 (DB 트리거)
- [ ] 관리자 2명 이상이면 Supabase Auth 등 계정별 로그인으로 전환 권장
- [ ] 공개 API(/api/*) 호출 제한은 Vercel Firewall(WAF) 규칙 추가 권장

## 10. 정식 상용화(광고 게재) 전 필요한 작업

1. **Vercel Hobby → Pro 전환**: Hobby 는 비상업용입니다. 광고를 붙이면 Pro(사용자당 월 $20)가 필요합니다.
2. **Steam 데이터 이용 검토**: 스토어 API 는 공식 문서·약관이 없는 엔드포인트입니다. 상업적 이용 전 법률 검토, Valve 보증으로 오인되지 않는 표기 유지.
3. **게임 이미지**: Steam 헤더 이미지는 각 퍼블리셔 저작물입니다. 상업적 이용 범위를 확인하거나 퍼블리셔 보도자료(프레스 키트) 이미지로 교체하세요. 관리자 → 데이터 출처 → Steam '재공개 허용'을 끄면 즉시 자리표시자로 바뀝니다.
4. **다른 판매처 가격**: IsThereAnyDeal(경쟁 서비스 조항 → 사전 허가 필요), GG.deals(상업 계약), 각 판매처 제휴 피드 계약.
5. 개인정보처리방침·이용약관·광고 표기, 커뮤니티 서버 저장 시 회원 인증과 신고·삭제 절차.
