import { adminOverview, PLAN_LIMITS } from '@/server/admin';
import { getServerConfig } from '@/server/config';
import { runJobsAction, updateSettingAction } from './actions';
import { Stat, Tbl, fmtBytes, fmtTime } from './ui';

export const maxDuration = 300;

const STATUS_CLS: Record<string, string> = { success: 'text-success', partial: 'text-warning', failed: 'text-danger', skipped: 'text-muted', running: 'text-info' };

export default async function AdminHome() {
  const o = await adminOverview();
  if (!o) return null;
  const cfg = getServerConfig();
  const interval = Number(o.settings.find((s) => s.key === 'collection_interval_hours')?.value ?? 3);
  const lastFetchAgeH = o.p.last_fetch ? (Date.now() - new Date(o.p.last_fetch).getTime()) / 3600000 : null;
  const totalRuns = o.jobStats.reduce((a, j) => a + j.runs, 0);
  const goodRuns = o.jobStats.reduce((a, j) => a + j.success + j.partial, 0);
  const dbPct = (o.size / PLAN_LIMITS.supabaseFreeDbBytes) * 100;
  const histGrowthPerMonth = o.hist.first ? (o.hist.rows / Math.max(1, (Date.now() - new Date(o.hist.first).getTime()) / 86400000)) * 30 : 0;

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="등록 게임" value={o.g.games} sub={`활성 ${o.g.active}`} />
        <Stat label="가격 확보" value={o.p.priced} sub={`미확보 ${o.missingPrice.length} · 판매 중단 ${o.p.unavailable}`} tone={o.missingPrice.length ? 'warn' : 'ok'} />
        <Stat label="마지막 가격 갱신" value={lastFetchAgeH === null ? '없음' : `${lastFetchAgeH.toFixed(1)}시간 전`} sub={fmtTime(o.p.last_fetch)} tone={lastFetchAgeH === null || lastFetchAgeH > interval * 2 ? 'bad' : 'ok'} />
        <Stat label="갱신 지연 가격" value={o.p.stale} sub={`기준: ${interval * 2}시간 초과`} tone={o.p.stale ? 'warn' : 'ok'} />
        <Stat label="수집 성공률 (7일)" value={totalRuns ? `${Math.round((goodRuns / totalRuns) * 100)}%` : '—'} sub={`작업 ${totalRuns}회`} tone={totalRuns && goodRuns / totalRuns < 0.9 ? 'warn' : 'ok'} />
        <Stat label="저장 예측 / 결과" value={`${o.pred.predictions} / ${o.pred.results}`} sub={`최근 예측일 ${o.pred.last_as_of ? new Date(o.pred.last_as_of).toISOString().slice(0, 10) : '—'}`} />
      </section>

      <section className="card space-y-4 p-5">
        <p className="font-semibold">수동 실행</p>
        <div className="flex flex-wrap gap-2">
          {[
            ['prices', '가격 갱신'],
            ['metadata', '메타데이터'],
            ['editions', '에디션 가격'],
            ['reviews', '리뷰 요약'],
            ['players', '동시 접속자'],
            ['fx', '환율'],
            ['predictions', '예측 실행·저장'],
            ['resolve', '예측 결과 기록'],
          ].map(([job, label]) => (
            <form key={job} action={runJobsAction}>
              <input type="hidden" name="jobs" value={job} />
              <input type="hidden" name="force" value="on" />
              <button className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-elevated">{label}</button>
            </form>
          ))}
          <form action={runJobsAction}>
            <button className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">주기 작업 전체 실행</button>
          </form>
        </div>
        <form action={runJobsAction} className="flex flex-wrap items-center gap-2 text-sm">
          <input name="games" placeholder="특정 게임 ID (쉼표 구분)" className="h-9 w-72 rounded-lg border border-border bg-bg px-3" />
          <input name="jobs" defaultValue="prices,metadata" className="h-9 w-48 rounded-lg border border-border bg-bg px-3" />
          <input type="hidden" name="force" value="on" />
          <button className="h-9 rounded-lg border border-border px-3 hover:bg-elevated">선택 게임 갱신</button>
        </form>
        <p className="text-xs text-muted">실행은 외부 API 호출 제한을 지키며 순차 처리됩니다. 다른 수집 작업이 실행 중이면 건너뜁니다.</p>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div>
          <p className="mb-2 font-semibold">판매처별 수집 현황</p>
          <Tbl head={['판매처', '출처', '매핑', '가격 확보', '마지막 갱신']}>
            {o.perStore.map((s) => {
              const src = o.sources.find((x) => x.id === s.data_source_id);
              return (
                <tr key={s.id}>
                  <td className="font-medium">{s.name}{!s.enabled && <span className="ml-1 text-xs text-muted">(비활성)</span>}</td>
                  <td className={src?.enabled ? 'text-success' : 'text-muted'}>{src ? `${src.permission_status}${src.enabled ? '' : ' · 수집 안 함'}` : '—'}</td>
                  <td className="num">{s.mappings}</td>
                  <td className="num">{s.priced}</td>
                  <td className="text-xs">{fmtTime(s.last_fetch)}</td>
                </tr>
              );
            })}
          </Tbl>
        </div>
        <div>
          <p className="mb-2 font-semibold">API 연결 상태 · 호출량</p>
          <Tbl head={['출처', '24시간', '30일', '429 응답', '한도']}>
            {o.calls.map((c) => {
              const src = o.sources.find((x) => x.id === c.source);
              return (
                <tr key={c.source}>
                  <td className="font-medium">{src?.name ?? c.source}</td>
                  <td className="num">{c.day ?? 0}</td>
                  <td className="num">{c.month ?? 0}</td>
                  <td className={`num ${c.rate_limited ? 'text-danger' : ''}`}>{c.rate_limited ?? 0}</td>
                  <td className="text-xs text-muted">{src?.daily_call_limit ? `일 ${src.daily_call_limit.toLocaleString()}회` : '—'}</td>
                </tr>
              );
            })}
          </Tbl>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {Object.entries(cfg.providers).map(([k, v]) => (
              <li key={k} className="rounded-md border border-border px-2 py-1.5">
                {k}: <b className={v.configured ? 'text-success' : 'text-muted'}>{v.configured ? '설정됨' : '미설정'}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <p className="mb-2 font-semibold">작업별 성공률 (최근 7일)</p>
        <Tbl head={['작업', '실행', '성공', '부분 성공', '실패', '처리 성공/실패 항목', '마지막 실행']}>
          {o.jobStats.map((j) => (
            <tr key={j.job}>
              <td className="font-medium">{j.job}</td>
              <td className="num">{j.runs}</td>
              <td className="num text-success">{j.success}</td>
              <td className="num text-warning">{j.partial}</td>
              <td className="num text-danger">{j.failed}</td>
              <td className="num">{j.ok ?? 0} / {j.failed_items ?? 0}</td>
              <td className="text-xs">{fmtTime(j.last_run)}</td>
            </tr>
          ))}
        </Tbl>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div>
          <p className="mb-2 font-semibold">오류·건너뜀 (최근 7일)</p>
          <Tbl head={['시각', '작업', '상태', '내용']} min={560}>
            {o.errors.length === 0 ? (
              <tr><td colSpan={4} className="text-muted">오류 없음</td></tr>
            ) : (
              o.errors.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap text-xs">{fmtTime(e.started_at)}</td>
                  <td>{e.job}</td>
                  <td className={STATUS_CLS[e.status]}>{e.status}</td>
                  <td className="max-w-[420px] text-xs text-muted">{e.error_summary}</td>
                </tr>
              ))
            )}
          </Tbl>
        </div>
        <div>
          <p className="mb-2 font-semibold">누락 데이터</p>
          <ul className="card space-y-1.5 p-4 text-sm">
            <li>가격 미확보: {o.missingPrice.length ? o.missingPrice.map((m) => m.title_ko).join(', ') : '없음'}</li>
            <li>메타데이터 미수집: {o.g.no_meta}개</li>
            <li>리뷰 요약 미확보: {o.g.no_reviews}개 <span className="text-xs text-muted">(Steam 리뷰 API가 서버 지역에서 차단되면 추천 수로 대체)</span></li>
            <li>가격 갱신 지연: {o.p.stale}개</li>
          </ul>
          <p className="mb-2 mt-4 font-semibold">최근 실행</p>
          <Tbl head={['시각', '작업', '방식', '상태', '처리', '변경', 'API']} min={520}>
            {o.recent.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{fmtTime(r.started_at)}</td>
                <td>{r.job}</td>
                <td className="text-xs">{r.trigger}</td>
                <td className={STATUS_CLS[r.status]}>{r.status}</td>
                <td className="num">{r.items_ok}/{r.items_total}</td>
                <td className="num">{r.items_changed}</td>
                <td className="num">{r.api_calls}</td>
              </tr>
            ))}
          </Tbl>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="card p-5">
          <p className="font-semibold">운영 설정</p>
          <div className="mt-3 space-y-2">
            {o.settings.map((s) => (
              <form key={s.key} action={updateSettingAction} className="flex items-center gap-2 text-sm">
                <input type="hidden" name="key" value={s.key} />
                <span className="w-64 text-muted">
                  {{ collection_interval_hours: '가격 수집 주기 (시간)', min_history_days_for_prediction: '예측 최소 가격 이력 (일)', metadata_refresh_days: '메타데이터 갱신 주기 (일)' }[s.key as string] ?? s.key}
                </span>
                <input name="value" defaultValue={String(s.value)} className="h-8 w-20 rounded-md border border-border bg-bg px-2 text-right" />
                <button className="h-8 rounded-md border border-border px-2 hover:bg-elevated">저장</button>
              </form>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">수집 주기는 GitHub Actions 일정(기본 3시간)과 함께 조정하세요. 이 값은 &lsquo;갱신 지연&rsquo; 판정 기준에도 쓰입니다.</p>
        </div>
        <div className="card p-5">
          <p className="font-semibold">예상 서버 운영 비용</p>
          <div className="mt-3 space-y-1.5 text-sm">
            <p>DB 사용량 <b className="num">{fmtBytes(o.size)}</b> / Supabase Free 500 MB ({dbPct.toFixed(1)}%)</p>
            <p>가격 이력 {o.hist.rows.toLocaleString()}행 · 월 증가 약 {Math.round(histGrowthPerMonth).toLocaleString()}행 (변경 시점만 저장)</p>
            <ul className="mt-2 space-y-1 text-xs text-muted">
              <li>· 현재 규모(게임 수십~수백 개): Vercel Hobby + Supabase Free + GitHub Actions 무료 범위 → <b className="text-fg">월 ₩0</b></li>
              <li>· 상용화(광고 게재) 시: Vercel Hobby 는 비상업용 → <b className="text-fg">Vercel Pro 사용자당 월 $20</b>, 자동 백업이 필요하면 <b className="text-fg">Supabase Pro 월 $25부터</b></li>
              <li>· 요금은 2026-12 기준 공개 가격이며 변경될 수 있으니 각 서비스 요금 페이지에서 확인하세요.</li>
            </ul>
          </div>
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer text-muted">테이블별 용량</summary>
            <ul className="mt-2 space-y-0.5">
              {o.tables.map((t) => (
                <li key={t.name} className="num">{t.name}: {t.rows.toLocaleString()}행 · {fmtBytes(Number(t.bytes))}</li>
              ))}
            </ul>
          </details>
        </div>
      </section>
    </div>
  );
}
