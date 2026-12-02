# 데이터 제공처별 이용 조건 (2026-12 조사)

GAME FIT 은 아래 판단에 따라 **허용된 출처에서만** 자동 수집합니다. 같은 정보가 DB `data_sources` 테이블에 저장되어 있고, 관리자 페이지에서 상태·권한을 바꿀 수 있습니다. 조건은 바뀔 수 있으므로 상용화 전 각 원문을 다시 확인하세요.

| 제공처 | 공식 출처 | 확인한 조건 | 현재 처리 |
|---|---|---|---|
| Steam 스토어 API (appdetails, packagedetails) | Valve 공식 문서 없음. 일반 약관: https://store.steampowered.com/subscriber_agreement/ | 공개 문서·별도 약관이 없는 스토어 내부 엔드포인트. 커뮤니티 보고상 약 200회/5분 제한 | **수집 중** (조건부 허용으로 분류). 저빈도·묶음 호출, 캐시, 출처 표기. 상업적 이용은 법률 검토 필요 |
| Steam Web API | https://steamcommunity.com/dev/apiterms · https://partner.steamgames.com/doc/webapi_overview | 일 100,000회 제한, 최종 이용자의 개인적 이용 목적의 데이터 제공 | **수집 중** (동시 접속자, `IStoreBrowseService/GetItems` 평가 요약·할인 종료 시각 — 키 불필요). 이용자 Steam 연동: 공식 로그인(OpenID)·찜 목록(`IWishlistService`)·보유 게임(`IPlayerService`, 키 필요) — 이용자 본인이 로그인한 경우만, 서버 저장 없음 |
| IsThereAnyDeal API | https://docs.isthereanydeal.com/ | 공개 앱이면 상업적 이용 가능, 데이터·제휴 링크 변경 금지, **ITAD와 경쟁하는 앱 금지** | **수집 안 함** — 가격 비교 서비스라 사전 허가 필요 (api@isthereanydeal.com). 연결 모듈 구현됨 (`src/server/collectors/gated.ts`) |
| GG.deals API | https://gg.deals/api/ · https://gg.deals/terms/ | 무료는 비상업·취미·오픈소스 전용, 출처 표기·링크 필수, 상업적 이용은 별도 계약 | **수집 안 함** — 계약 필요 |
| CheapShark API | https://apidocs.cheapshark.com/ | 무료, CheapShark 링크 사용 의무, 자체 제휴 링크 사용 시 이용 불가, 캐시 구축용 자동 대량 수집은 차단 대상 | **수집 안 함** — 주기 수집 방식과 맞지 않음 |
| SteamDB | https://steamdb.info/ | 공개 API 없음, 자동 수집 비허용 | 사용 안 함 |
| GOG (api.gog.com) | 공개 개발자 약관 없음 | 이용 조건 미확인 | 수집 안 함 (구조만) |
| Epic Games Store, STOVE, Ubisoft Store, EA app | 공개 가격 API 없음 | 제휴·데이터 제공 협의 필요 | 수집 안 함 |
| Fanatical, Humble Store, Green Man Gaming | 제휴 프로그램 상품 피드 | 제휴 가입 후 피드 약관에 따름 | 수집 안 함 |
| Frankfurter (ECB 기준환율) | https://frankfurter.dev/ | 무료·키 불필요, 공개 데이터 | 수집 중 (해외가 원화 '단순 환산'용) |

## 별도 허가가 필요한 데이터
- 과거 가격 이력 (Steam 미제공 → ITAD·GG.deals 허가 필요)
- Steam 외 판매처의 한국 가격
- 평균 플레이 시간 (HowLongToBeat 등은 자동 수집 비허용)
- 구독 서비스 카탈로그·요금, 무료 배포 정보

## 연결 방법 (허가 후)
1. 환경변수에 키 설정 (예: `ITAD_API_KEY`)
2. 관리자 → 데이터 출처 → 상태를 '허용/조건부 허용'으로, 수집 실행·자동 수집·저장 허용 체크, 메모에 허가 일자·조건 기록
3. `src/server/collect/pipeline.ts` 에 해당 커넥터를 호출하는 작업을 추가 (ITAD 커넥터는 구현되어 있음). 해외 통화 가격은 `price_type='converted'` 로 저장되어 화면에 '해외 가격 단순 환산'으로 구분 표시되며 예측 계산에는 쓰이지 않습니다.
