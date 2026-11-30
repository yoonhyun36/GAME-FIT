import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, createAdminToken } from '@/lib/adminToken';
import { safeEqual } from '@/server/security';

export const runtime = 'nodejs';

// 간단한 로그인 시도 제한 (인스턴스 메모리 기준, 분당 5회)
const attempts = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  const now = Date.now();
  const list = (attempts.get(ip) ?? []).filter((t) => now - t < 60000);
  if (list.length >= 5) return NextResponse.json({ error: '로그인 시도가 너무 많습니다. 1분 후 다시 시도하세요.' }, { status: 429 });
  list.push(now);
  attempts.set(ip, list);

  const pw = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!pw || pw.length < 12 || !secret || secret.length < 32) {
    return NextResponse.json({ error: '관리자 계정이 설정되지 않았습니다 (ADMIN_PASSWORD 12자 이상, ADMIN_SESSION_SECRET 32자 이상 필요).' }, { status: 503 });
  }
  const form = await req.formData().catch(() => null);
  const input = String(form?.get('password') ?? '');
  if (!safeEqual(input, pw)) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.redirect(new URL('/admin/login?error=1', req.url), 303);
  }
  attempts.delete(ip);
  const res = NextResponse.redirect(new URL('/admin', req.url), 303);
  res.cookies.set(ADMIN_COOKIE, await createAdminToken(secret), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 12 * 3600,
  });
  return res;
}
