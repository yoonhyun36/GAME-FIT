'use client';

import { createContext, useContext } from 'react';
import type { DataMode } from '@/lib/types';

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
