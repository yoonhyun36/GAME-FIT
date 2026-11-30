import { getBacktest } from '@/server/repository';
import { ok } from '../_util';

export function GET() {
  return ok(getBacktest());
}
