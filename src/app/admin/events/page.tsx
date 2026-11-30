import { getDb } from '@/server/db/client';
import { addEventAction, deleteEventAction } from '../actions';
import { Tbl } from '../ui';

const STORES = ['steam', 'epic', 'stove', 'gog', 'ubisoft', 'ea', 'fanatical', 'humble', 'gmg'];

export default async function AdminEvents() {
  const sql = getDb();
  const events = await sql`select * from discount_events where kind in ('official_sale','publisher_sale') order by starts_at desc`;
  return (
    <div className="space-y-6">
      <form action={addEventAction} className="card grid gap-3 p-5 md:grid-cols-4">
        <p className="font-semibold md:col-span-4">공식 할인 행사 등록</p>
        <p className="text-xs text-muted md:col-span-4">
          판매처가 공식 발표한 일정만 공지 URL과 함께 등록하세요. &lsquo;공지일&rsquo;은 백테스트에서 그 날 이후에만 이 일정을 알았던 것으로 처리하는 데 쓰입니다. 같은 행사를 해마다 같은 시리즈 ID(예: steam-summer)로 등록하면 다음 해 일정을 과거 패턴으로 예측합니다.
        </p>
        <input name="name" required placeholder="행사명 (예: Steam 겨울 할인 2026)" className="h-9 rounded-lg border border-border bg-bg px-3 text-sm md:col-span-2" />
        <input name="series_id" placeholder="시리즈 ID (예: steam-winter)" className="h-9 rounded-lg border border-border bg-bg px-3 text-sm" />
        <select name="kind" className="h-9 rounded-lg border border-border bg-bg px-3 text-sm">
          <option value="official_sale">플랫폼 공식 행사</option>
          <option value="publisher_sale">퍼블리셔 행사</option>
        </select>
        <label className="text-xs">시작일<input type="date" name="starts_at" required className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3 text-sm" /></label>
        <label className="text-xs">종료일<input type="date" name="ends_at" required className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3 text-sm" /></label>
        <label className="text-xs">공지일<input type="date" name="announced_at" className="mt-1 h-9 w-full rounded-lg border border-border bg-bg px-3 text-sm" /></label>
        <input name="publisher" placeholder="퍼블리셔 (퍼블리셔 행사일 때)" className="h-9 self-end rounded-lg border border-border bg-bg px-3 text-sm" />
        <div className="flex flex-wrap gap-3 text-xs md:col-span-4">
          {STORES.map((s) => (
            <label key={s} className="flex items-center gap-1"><input type="checkbox" name="stores" value={s} defaultChecked={s === 'steam'} /> {s}</label>
          ))}
        </div>
        <input name="source_url" required type="url" placeholder="공식 공지 URL (https://...)" className="h-9 rounded-lg border border-border bg-bg px-3 text-sm md:col-span-3" />
        <button className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-white">등록</button>
      </form>
      <Tbl head={['행사', '기간', '공지일', '판매처', '출처', '']} min={900}>
        {events.length === 0 ? (
          <tr><td colSpan={6} className="text-muted">등록된 공식 행사가 없습니다.</td></tr>
        ) : (
          events.map((e) => (
            <tr key={e.id}>
              <td className="font-medium">{e.name}<p className="text-xs text-subtle">{e.series_id ?? '—'} · {e.kind}</p></td>
              <td className="num text-xs">{new Date(e.starts_at).toISOString().slice(0, 10)} ~ {e.ends_at ? new Date(e.ends_at).toISOString().slice(0, 10) : '—'}</td>
              <td className="num text-xs">{e.announced_at ? new Date(e.announced_at).toISOString().slice(0, 10) : '—'}</td>
              <td className="text-xs">{(e.store_ids ?? []).join(', ')}</td>
              <td className="text-xs">{e.source_url ? <a href={e.source_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">공지</a> : '—'}</td>
              <td>
                <form action={deleteEventAction}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className="text-xs text-danger hover:underline">삭제</button>
                </form>
              </td>
            </tr>
          ))
        )}
      </Tbl>
    </div>
  );
}
