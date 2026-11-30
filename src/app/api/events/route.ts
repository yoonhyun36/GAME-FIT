import type { NextRequest } from 'next/server';
import { addDays } from '@/lib/date';
import { getEvents, getToday } from '@/server/repository';
import { fail, isIsoDate, ok } from '../_util';

export async function GET(req: NextRequest) {
  const { iso } = await getToday();
  const from = req.nextUrl.searchParams.get('from') ?? iso;
  const to = req.nextUrl.searchParams.get('to') ?? addDays(iso, 90);
  if (!isIsoDate(from) || !isIsoDate(to)) return fail(400, 'from/to 는 YYYY-MM-DD 형식이어야 합니다');
  if (to < from) return fail(400, 'to 는 from 이후여야 합니다');
  return ok(await getEvents(from, to));
}
