import { getDb } from '@/server/db/client';
import { pendingConnectors } from '@/server/collectors/gated';
import { updateSourceAction, updateStoreAction } from '../actions';
import { fmtTime } from '../ui';

const FLAGS: [string, string][] = [
  ['enabled', '수집 실행'],
  ['allow_collect', '자동 수집 허용'],
  ['allow_store', '저장 허용'],
  ['allow_republish', '재공개 허용'],
  ['allow_ml_training', '모델 학습 허용'],
  ['allow_commercial', '상업적 이용 허용'],
];

export default async function AdminSources() {
  const sql = getDb();
  const [sources, stores] = await Promise.all([sql`select * from data_sources order by enabled desc, id`, sql`select * from stores order by sort_order`]);
  return (
    <div className="space-y-8">
      <section>
        <p className="mb-1 font-semibold">데이터 출처 이용 권한</p>
        <p className="mb-3 text-xs text-muted">수집은 &lsquo;수집 실행 + 자동 수집 허용 + 저장 허용&rsquo;이 모두 켜지고 상태가 허용/조건부 허용일 때만 실행됩니다. 이용 조건을 바꿀 때는 약관 확인 결과를 메모에 남기세요.</p>
        <div className="space-y-3">
          {sources.map((s) => (
            <form key={s.id} action={updateSourceAction} className="card grid gap-3 p-4 lg:grid-cols-[260px_1fr]">
              <input type="hidden" name="id" value={s.id} />
              <div>
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-subtle">{s.id} · {s.kind}{s.requires_key ? ` · 키 ${s.key_env}` : ''}</p>
                <div className="mt-1 flex gap-2 text-xs">
                  {s.terms_url && <a className="text-primary hover:underline" href={s.terms_url} target="_blank" rel="noreferrer">약관</a>}
                  {s.docs_url && <a className="text-primary hover:underline" href={s.docs_url} target="_blank" rel="noreferrer">문서</a>}
                </div>
                <p className="mt-1 text-[11px] text-subtle">검토 {fmtTime(s.reviewed_at)}</p>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <select name="permission_status" defaultValue={s.permission_status} className="h-8 rounded-md border border-border bg-bg px-2 text-xs">
                    <option value="allowed">허용</option>
                    <option value="allowed_with_conditions">조건부 허용</option>
                    <option value="needs_permission">허가 필요</option>
                    <option value="prohibited">금지</option>
                    <option value="unverified">미확인</option>
                  </select>
                  {FLAGS.map(([k, l]) => (
                    <label key={k} className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name={k} defaultChecked={s[k]} /> {l}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted">{s.conditions}</p>
                {pendingConnectors[s.id] && <p className="text-xs text-warning">연동 방법: {pendingConnectors[s.id].integration}</p>}
                <div className="flex gap-2">
                  <input name="notes" defaultValue={s.notes ?? ''} placeholder="메모 (허가 일자·계약 조건 등)" className="h-8 flex-1 rounded-md border border-border bg-bg px-2 text-xs" />
                  <button className="h-8 rounded-md border border-border px-3 text-xs hover:bg-elevated">저장</button>
                </div>
              </div>
            </form>
          ))}
        </div>
      </section>
      <section>
        <p className="mb-3 font-semibold">판매처</p>
        <div className="grid gap-2 md:grid-cols-3">
          {stores.map((s) => (
            <form key={s.id} action={updateStoreAction} className="card flex items-center justify-between gap-2 p-3 text-sm">
              <input type="hidden" name="id" value={s.id} />
              <span>
                <b>{s.name}</b>
                <span className="block text-xs text-subtle">{s.type} · {s.is_kr_storefront ? '한국 판매가' : `해외 (${s.currency})`} · 출처 {s.data_source_id}</span>
              </span>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="enabled" defaultChecked={s.enabled} /> 표시</label>
              <button className="rounded-md border border-border px-2 py-1 text-xs hover:bg-elevated">저장</button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
