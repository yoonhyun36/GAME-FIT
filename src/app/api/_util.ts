import { NextResponse } from 'next/server';

export const DEMO_HEADER = { 'X-GameFit-Data-Mode': 'demo' };

export function ok<T>(data: T, init?: { cache?: string }) {
  return NextResponse.json(
    { dataMode: 'demo', notice: '모든 가격·이력·통계·예측은 가상 데모 데이터입니다.', data },
    { headers: { ...DEMO_HEADER, 'Cache-Control': init?.cache ?? 'no-store' } },
  );
}

export function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: DEMO_HEADER });
}

export const isIsoDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
