import type { NextRequest } from 'next/server';
import { getPriceOn } from '@/server/repository';
import { fail, isIsoDate, ok } from '../../../_util';

/** 특정 날짜의 정상가·공식 판매처 최저가 (구매 기록의 비교 기준 확인용) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const date = req.nextUrl.searchParams.get('date');
  if (!isIsoDate(date)) return fail(400, 'date 는 YYYY-MM-DD 형식이어야 합니다');
  const r = await getPriceOn(id, date);
  if (!r) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  return ok(r);
}
