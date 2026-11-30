import { NextResponse } from 'next/server';
import { getServerConfig } from '@/server/config';

const NOTICE = {
  demo: '모든 가격·이력·통계·예측은 가상 데모 데이터입니다.',
  live: '가격·메타데이터는 Steam 한국 스토어에서 수집한 실데이터입니다(출처·수집 시각 포함). 예측은 실데이터 성능 검증 전입니다.',
};

export function ok<T>(data: T, init?: { cache?: string }) {
  const mode = getServerConfig().mode;
  return NextResponse.json(
    { dataMode: mode, notice: NOTICE[mode], data },
    { headers: { 'X-GameFit-Data-Mode': mode, 'Cache-Control': init?.cache ?? 'no-store' } },
  );
}

export function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { 'X-GameFit-Data-Mode': getServerConfig().mode } });
}

export const isIsoDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
