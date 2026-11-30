import type { NextRequest } from 'next/server';
import type { ModelId } from '@/lib/types';
import { getActiveModel, getPrediction } from '@/server/repository';
import { fail, ok } from '../../../_util';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = (req.nextUrl.searchParams.get('model') ?? getActiveModel()).toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(m)) return fail(400, 'model 은 A, B, C, D 중 하나여야 합니다');
  const p = getPrediction(id, m as ModelId);
  if (!p) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  const { survival: _s, curve: _c, ...rest } = p;
  return ok({ ...rest, note: '규칙 기반 예측 시뮬레이션 (가상 데이터, 미검증)' });
}
