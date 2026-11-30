import type { NextRequest } from 'next/server';
import type { ModelId } from '@/lib/types';
import { gameExists, getActiveModel, getPrediction, getMode } from '@/server/repository';
import { fail, ok } from '../../../_util';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = (req.nextUrl.searchParams.get('model') ?? (await getActiveModel())).toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(m)) return fail(400, 'model 은 A, B, C, D 중 하나여야 합니다');
  if (!(await gameExists(id))) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  const p = await getPrediction(id, m as ModelId);
  if (!p) return ok({ gameId: id, available: false, reason: '가격 이력이 부족해 예측하지 않습니다 (데이터 부족)' });
  const { survival: _s, curve: _c, ...rest } = p;
  return ok({ ...rest, available: true, note: (await getMode()) === 'live' ? '실제 가격 이력 기반 규칙 예측 (실데이터 성능 검증 전)' : '규칙 기반 예측 시뮬레이션 (가상 데이터, 미검증)' });
}
