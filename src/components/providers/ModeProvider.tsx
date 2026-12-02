'use client';

import { createContext, useContext } from 'react';
import type { DataMode, StoreId } from '@/lib/types';
import { STORE_ORDER } from '@/lib/stores';

export interface ModeInfo {
  mode: DataMode;
  collectedAt: string | null;
  stale: boolean;
  minHistoryDays: number;
}

const Ctx = createContext<ModeInfo>({ mode: 'demo', collectedAt: null, stale: false, minHistoryDays: 0 });

export function ModeProvider({ value, children }: { value: ModeInfo; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDataMode() {
  return useContext(Ctx);
}

/** 화면에 노출할 판매처 목록 — 실데이터 모드는 Steam 전용 */
export function useStoreOrder() {
  const { mode } = useContext(Ctx);
  return mode === 'live' ? STEAM_ONLY : STORE_ORDER;
}
const STEAM_ONLY: StoreId[] = ['steam'];
