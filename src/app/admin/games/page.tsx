import { adminGames } from '@/server/admin';
import { registerSteamGameAction, runJobsAction, updateGameAction } from '../actions';
import { Tbl, fmtTime } from '../ui';

export const maxDuration = 300;

export default async function AdminGames() {
  const games = await adminGames();
  return (
    <div className="space-y-6">
      <form action={registerSteamGameAction} className="card grid gap-3 p-5 md:grid-cols-[1fr_1fr_1fr_1fr_auto] md:items-end">
        <p className="font-semibold md:col-span-5">새 게임 등록 (Steam 앱 ID 기준)</p>
        <label className="text-sm">
          <span className="label">내부 ID (영문 소문자·하이픈)</span>
          <input name="id" required pattern="[a-z0-9][a-z0-9-]{1,60}" placeholder="예: hollow-knight" className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3" />
        </label>
        <label className="text-sm">
          <span className="label">Steam 앱 ID</span>
          <input name="appid" required pattern="\d{1,10}" placeholder="예: 367520" className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3" />
        </label>
        <label className="text-sm">
          <span className="label">한국어 게임명</span>
          <input name="title_ko" required className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3" />
        </label>
        <label className="text-sm">
          <span className="label">시리즈 (선택)</span>
          <input name="series" className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3" />
        </label>
        <button className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-white">등록 후 수집</button>
        <p className="text-xs text-muted md:col-span-5">등록하면 Steam에서 메타데이터와 한국 가격을 즉시 가져옵니다. 같은 앱 ID가 이미 있으면 중복 등록되지 않습니다.</p>
      </form>
      <Tbl head={['게임', 'Steam', '현재가', '이력', '메타데이터', '수정']} min={1000}>
        {games.map((g) => (
          <tr key={g.id}>
            <td>
              <p className="font-medium">{g.title_ko}</p>
              <p className="text-xs text-subtle">{g.id} · 한국어 {g.korean_support}</p>
            </td>
            <td className="num text-xs">{g.steam_appid ?? '—'}</td>
            <td className="num">{g.final_price === null || g.final_price === undefined ? <span className="text-warning">미확보</span> : `₩${g.final_price.toLocaleString()} (-${g.discount_pct}%)`}<p className="text-[11px] text-subtle">{fmtTime(g.fetched_at)}</p></td>
            <td className="num text-xs">{g.history_rows}행<p className="text-subtle">{g.first_observed ? `${new Date(g.first_observed).toISOString().slice(0, 10)}~` : '—'}</p></td>
            <td className="text-xs">{fmtTime(g.metadata_updated_at)}</td>
            <td>
              <form action={updateGameAction} className="flex flex-wrap items-center gap-1.5 text-xs">
                <input type="hidden" name="id" value={g.id} />
                <input name="title_ko" defaultValue={g.title_ko} className="h-8 w-36 rounded-md border border-border bg-bg px-2" aria-label="한국어 게임명" />
                <input name="title_en" defaultValue={g.title_en ?? ''} className="h-8 w-36 rounded-md border border-border bg-bg px-2" aria-label="영문명" />
                <input name="series" defaultValue={g.series ?? ''} className="h-8 w-28 rounded-md border border-border bg-bg px-2" aria-label="시리즈" />
                <label className="flex items-center gap-1"><input type="checkbox" name="active" defaultChecked={g.active} /> 활성</label>
                <button className="h-8 rounded-md border border-border px-2 hover:bg-elevated">저장</button>
              </form>
              <form action={runJobsAction} className="mt-1">
                <input type="hidden" name="games" value={g.id} />
                <input type="hidden" name="jobs" value="prices,metadata,editions" />
                <input type="hidden" name="force" value="on" />
                <button className="text-[11px] text-primary hover:underline">이 게임 지금 갱신</button>
              </form>
            </td>
          </tr>
        ))}
      </Tbl>
    </div>
  );
}
