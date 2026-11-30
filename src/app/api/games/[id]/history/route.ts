import type { NextRequest } from 'next/server';
import { getHistory } from '@/server/repository';
import { fail, isIsoDate, ok } from '../../../_util';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const from = req.nextUrl.searchParams.get('from');
  const to = req.nextUrl.searchParams.get('to');
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) return fail(400, 'from/to 는 YYYY-MM-DD 형식이어야 합니다');
  const h = await getHistory(id, from ?? undefined, to ?? undefined);
  if (!h) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  return ok(h);
}
