import { NextResponse } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/adminToken';

export async function POST(req: Request) {
  const res = NextResponse.redirect(new URL('/', req.url), 303);
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
