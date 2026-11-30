import 'server-only';
import { timingSafeEqual } from 'node:crypto';

/** 상수 시간 비교 */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** 크론 호출 인증: Authorization: Bearer <CRON_SECRET> (Vercel Cron 은 자동으로 이 헤더를 보낸다) */
export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const h = req.headers.get('authorization') ?? '';
  return safeEqual(h, `Bearer ${secret}`);
}
