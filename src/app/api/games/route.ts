import type { NextRequest } from 'next/server';
import { getSummaries } from '@/server/repository';
import { applyFilters, filtersFromParams } from '@/lib/filters';
import { ok } from '../_util';

/** GET /api/games?q=&sort=&rec=&sale=1&... (게임 탐색 필터와 동일한 쿼리) */
export async function GET(req: NextRequest) {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const horizon = Number(params.horizon ?? 30);
  const limit = Math.min(100, Math.max(1, Number(params.limit ?? 100)));
  const list = applyFilters(await getSummaries(), filtersFromParams(params), [7, 30, 60, 90].includes(horizon) ? horizon : 30);
  return ok({ total: list.length, items: list.slice(0, limit) });
}
