import { NextResponse, type NextRequest } from 'next/server';
import { hasDatabase } from '@/server/db/client';
import { isCronAuthorized } from '@/server/security';
import { runCollection, ALL_JOBS, type Job } from '@/server/collect/pipeline';
import { predictionHooks } from '@/server/live/predictions';
import { invalidateWorld } from '@/server/world';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * 주기 수집 엔드포인트 (Vercel Cron · GitHub Actions 가 호출)
 * GET /api/cron/collect            갱신 주기가 된 작업만 실행
 * GET /api/cron/collect?jobs=prices
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!hasDatabase()) return NextResponse.json({ error: 'DATABASE_URL 미설정 — 실데이터 수집 불가' }, { status: 503 });
  const jobsParam = req.nextUrl.searchParams.get('jobs');
  const jobs = jobsParam ? (jobsParam.split(',').filter((j) => (ALL_JOBS as string[]).includes(j)) as Job[]) : undefined;
  const report = await runCollection({ trigger: 'cron', jobs, predictionHooks });
  invalidateWorld();
  const failed = report.jobs.filter((j) => j.status === 'failed').length;
  return NextResponse.json(report, { status: failed && failed === report.jobs.length ? 500 : 200 });
}
