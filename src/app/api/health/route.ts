import { NextResponse } from 'next/server';
import { getServerConfig } from '@/server/config';
import { getDb, hasDatabase } from '@/server/db/client';
import { getWorld, worldStats } from '@/server/world';

export const dynamic = 'force-dynamic';

/**
 * 상태 점검 (무료 업타임 모니터링 서비스로 주기 호출 권장)
 * 200: 정상 · 503: DB 연결 실패 또는 가격 갱신 지연 (수집 주기 × 2 초과)
 */
export async function GET(req: Request) {
  const cfg = getServerConfig();
  if (cfg.mode !== 'live' || !hasDatabase()) return NextResponse.json({ ok: true, mode: cfg.mode, misconfigured: cfg.misconfigured });
  try {
    const sql = getDb();
    const [r] = await sql`
      select max(fetched_at) as last, (select (value)::int from app_settings where key = 'collection_interval_hours') as interval_h,
        (select count(*)::int from collection_logs where status = 'failed' and started_at > now() - interval '24 hours') as failed_24h
      from current_prices`;
    const ageH = r.last ? (Date.now() - new Date(r.last).getTime()) / 3600000 : null;
    const stale = ageH === null || ageH > (r.interval_h ?? 3) * 2;
    // ?world=1 : 화면용 데이터 로드까지 점검 (소요 시간 진단)
    let world: Record<string, unknown> | undefined;
    if (new URL(req.url).searchParams.get('world') === '1') {
      const t0 = Date.now();
      try {
        await getWorld();
        world = { ok: true, ms: Date.now() - t0, ...worldStats() };
      } catch {
        world = { ok: false, ms: Date.now() - t0, ...worldStats(), lastError: 'load failed' };
      }
    }
    return NextResponse.json(
      { ok: !stale, mode: 'live', lastPriceAt: r.last, ageHours: ageH === null ? null : Math.round(ageH * 10) / 10, failedJobs24h: r.failed_24h, ...(world ? { world } : {}) },
      { status: stale ? 503 : 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return NextResponse.json({ ok: false, mode: 'live', error: 'database unavailable', detail: (e as Error).message.slice(0, 120) }, { status: 503 });
  }
}
