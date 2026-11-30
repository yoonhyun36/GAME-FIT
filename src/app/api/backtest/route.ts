import { getBacktest } from '@/server/repository';
import { ok } from '../_util';

export async function GET() {
  return ok(await getBacktest());
}
