/**
 * GAME FIT 핵심 기능 E2E 점검 (Playwright)
 * 사용법: 개발/운영 서버 실행 후 `node scripts/e2e.cjs [baseUrl]`
 * playwright 가 없다면: npm i -D playwright && npx playwright install chromium
 */
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:3000';
let failed = 0;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failed++; };
const num = (s) => Number(String(s).replace(/[^0-9]/g, ''));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. 메인 → 위시리스트 추가 → 새로고침 후 유지
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  check(await page.getByText('최적의 구매 시점').first().isVisible(), '메인 배너 슬로건 표시');
  check(await page.getByText('데모 모드').first().isVisible(), '데모 모드 안내 표시');
  const firstWish = page.getByRole('button', { name: /위시리스트에 추가/ }).first();
  await firstWish.click();
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  const wishLink = page.getByRole('link', { name: /위시리스트 \(1\)/ });
  check(await wishLink.count() > 0, '위시리스트 추가 후 새로고침해도 개수 유지 (1)');

  // 2. 위시리스트 페이지 표시 및 삭제
  await page.goto(BASE + '/wishlist', { waitUntil: 'networkidle' });
  check(await page.locator('table tbody tr').count() === 1, '위시리스트 페이지에 1개 표시');
  await page.getByRole('button', { name: /삭제/ }).first().click();
  check(await page.getByText('위시리스트가 비어 있습니다').isVisible(), '위시리스트 삭제 동작');

  // 3. 게임 상세: 대기 기간 변경 → 예상 최저가·절약 금액 변경
  await page.goto(BASE + '/game/baldurs-gate-3', { waitUntil: 'networkidle' });
  const metric = async (label) => page.locator(`p:text-is("${label}") + p`).first().innerText();
  await page.getByRole('radio', { name: '즉시 구매' }).click();
  const instant = await metric('예상 절약 금액');
  await page.getByRole('radio', { name: '60일' }).click();
  const after60 = await metric('예상 절약 금액');
  check(num(instant) === 0 && num(after60) > 0, `대기 기간 변경 시 예상 절약 금액 변경 (즉시 ${instant} → 60일 ${after60})`);
  // 희망 가격 입력
  await page.getByRole('textbox', { name: '희망 구매 가격' }).fill('30000');
  check(await page.getByText(/도달 가능성이 50%를 넘는 예상 시점|50%를 넘지 않을 것으로/).isVisible(), '희망 가격 도달 가능성·예상 기간 표시');
  // 차트 기간 선택
  await page.getByRole('radio', { name: '전체 기록' }).click();
  check(await page.locator('.recharts-surface').first().isVisible(), '가격 그래프 렌더링');
  check(await page.getByText('공식 가격 변경 공지').isVisible(), '예측 근거 10개 요인 표시');
  check(await page.getByText('유사 게임 데이터가 최종 예측에 미친 영향').isVisible(), '유사 게임 가격 분석 표시');

  // 4. 게임 탐색: 검색·필터·정렬·결과 없음
  await page.goto(BASE + '/explore?q=' + encodeURIComponent('ㅎㄷㅅ'), { waitUntil: 'networkidle' });
  check(await page.getByText('하데스', { exact: true }).first().isVisible(), '초성 검색 (ㅎㄷㅅ → 하데스)');
  await page.goto(BASE + '/explore?sort=price', { waitUntil: 'networkidle' });
  const prices = await page.locator('li.card').evaluateAll((els) => els.slice(0, 5).map((e) => e.innerText));
  check(prices.length === 5, '탐색 결과 정렬 목록 표시');
  await page.goto(BASE + '/explore?q=zzzzzz', { waitUntil: 'networkidle' });
  check(await page.getByText('검색 결과가 없습니다').isVisible(), '검색 결과 없음 상태 표시');

  // 5. 구매 최적화: 예산 변경 → 계획 변경
  await page.goto(BASE + '/optimize', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '예시 게임 6개로 체험' }).click();
  const budgetInput = page.getByRole('textbox', { name: '전체 구매 예산 (원)' });
  await budgetInput.fill('300000');
  await page.waitForTimeout(200);
  const planTile = page.locator('.card', { hasText: '추천 계획 예상 총비용' }).locator('div.num');
  const planHigh = await planTile.innerText();
  const skippedHigh = await page.getByText(/예산 초과로 보류/).count();
  await budgetInput.fill('40000');
  await page.waitForTimeout(200);
  const planLow = await planTile.innerText();
  check(num(planLow) < num(planHigh), `예산 변경 시 추천 조합·예상 총비용 변경 (${planHigh} → ${planLow})`);
  check(skippedHigh === 0, '예산이 충분하면 보류 게임 없음');
  check(await page.getByText(/예산 초과로 보류/).first().isVisible(), '예산 부족 시 보류 목록 표시');
  check(await page.getByText('월별 구매 계획', { exact: true }).isVisible(), '월별 구매 계획 타임라인 표시');

  // 6. 테마 전환 유지
  await page.getByRole('button', { name: '라이트 모드로 전환' }).click();
  await page.reload({ waitUntil: 'networkidle' });
  check(await page.evaluate(() => document.documentElement.classList.contains('light')), '라이트 모드 설정이 새로고침 후 유지');
  await page.getByRole('button', { name: '다크 모드로 전환' }).click();

  // 7. 할인 캘린더 월 이동
  await page.goto(BASE + '/calendar', { waitUntil: 'networkidle' });
  const title1 = await page.locator('h2[aria-live]').innerText();
  await page.getByRole('button', { name: '다음 달' }).click();
  const title2 = await page.locator('h2[aria-live]').innerText();
  check(title1 !== title2, `캘린더 월 이동 (${title1} → ${title2})`);

  // 8. 커뮤니티 글 작성
  await page.goto(BASE + '/community', { waitUntil: 'networkidle' });
  await page.getByLabel('제목').fill('테스트 할인 정보');
  await page.getByLabel('내용').fill('E2E 테스트로 작성한 글입니다.');
  await page.getByRole('button', { name: '등록' }).click();
  check(await page.getByText('테스트 할인 정보').isVisible(), '커뮤니티 글 작성');

  // 9. 마이페이지 구매 기록 → 확정 절약액
  await page.goto(BASE + '/mypage', { waitUntil: 'networkidle' });
  await page.getByLabel('게임', { exact: true }).selectOption('hades');
  await page.getByRole('textbox', { name: '결제 금액' }).fill('13000');
  await page.getByRole('button', { name: '추가' }).first().click();
  await page.getByText(/저장했습니다/).waitFor({ timeout: 10000 });
  check(await page.getByText(/확정 ₩/).count() > 0, '구매 기록 추가 시 비교 기준 확인 후 확정 절약액 표시');

  // 10. API
  const api = await page.request.get(BASE + '/api/games?rec=wait&limit=1');
  check(api.ok() && (await api.json()).dataMode === 'demo', 'API 응답에 데모 모드 표시');
  const nf = await page.request.get(BASE + '/game/not-a-game');
  check(nf.status() === 404, '존재하지 않는 게임 404');

  check(errors.length === 0, `런타임 오류 없음 ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
  await browser.close();
  console.log(failed ? `\n${failed}개 실패` : '\n모든 E2E 점검 통과');
  process.exit(failed ? 1 : 0);
})();
