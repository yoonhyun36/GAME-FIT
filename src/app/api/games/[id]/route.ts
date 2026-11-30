import { getGameDetail } from '@/server/repository';
import { fail, ok } from '../../_util';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getGameDetail(id);
  if (!d) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  return ok(d);
}
