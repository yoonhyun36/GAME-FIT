'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Recommendation, StoreId } from '@/lib/types';

/**
 * 클라이언트 로컬 저장소 (데모: 별도 DB·인증 없이 localStorage 에 저장)
 * 추후 Supabase 등으로 교체할 때는 load/persist 함수만 바꾸면 된다.
 */

export interface AlertPrefs {
  priceDrop: boolean;
  targetReached: boolean;
  newAtl: boolean;
  saleEnding: boolean;
  morePredicted: boolean;
  predictionChanged: boolean;
}

export const DEFAULT_ALERTS: AlertPrefs = {
  priceDrop: true,
  targetReached: true,
  newAtl: true,
  saleEnding: true,
  morePredicted: false,
  predictionChanged: false,
};

export interface WishItem {
  id: string;
  addedAt: string;
  addedPrice: number;
  targetPrice?: number;
  alerts: AlertPrefs;
  source?: 'manual' | 'steam-demo' | 'steam';
}

export interface Settings {
  theme: 'dark' | 'light';
  maxWait: number;
  monthlyBudget: number;
  preferredGenres: string[];
  preferredStores: StoreId[];
  channels: { web: boolean; email: boolean; push: boolean };
}

export interface Purchase {
  id: string;
  gameId: string;
  date: string;
  store: StoreId;
  price: number;
  /** 구매일의 정상가 (가격 이력으로 확인된 경우에만) */
  referencePrice: number | null;
  bestPriceOnDate: number | null;
}

export interface CommunityPost {
  id: string;
  type: 'deal' | 'opinion' | 'review';
  gameId?: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface UserPrediction {
  id: string;
  gameId: string;
  price: number;
  byDate: string;
  createdAt: string;
}

export interface PriceReport {
  id: string;
  gameId: string;
  store: StoreId;
  shownPrice: number;
  actualPrice: number;
  note: string;
  createdAt: string;
}

export interface Friend {
  id: string;
  name: string;
  launcher: 'Steam' | 'Epic' | '기타';
  owned: string[];
}

export interface OptimizerState {
  selected: string[];
  priorities: Record<string, number>;
  budget: number;
  horizon: number;
  stores: StoreId[];
  conservative: boolean;
}

export interface AppState {
  v: 1;
  wishlist: WishItem[];
  settings: Settings;
  owned: string[];
  purchases: Purchase[];
  readNotifications: string[];
  snapshots: Record<string, { rec: Recommendation; min30: number; at: string }>;
  posts: CommunityPost[];
  votes: Record<string, 'buy' | 'wait'>;
  userPredictions: UserPrediction[];
  reports: PriceReport[];
  friends: Friend[];
  friendGame: string;
  optimizer: OptimizerState;
}

export const DEFAULT_STATE: AppState = {
  v: 1,
  wishlist: [],
  settings: {
    theme: 'dark',
    maxWait: 30,
    monthlyBudget: 100000,
    preferredGenres: [],
    preferredStores: [],
    channels: { web: true, email: false, push: false },
  },
  owned: [],
  purchases: [],
  readNotifications: [],
  snapshots: {},
  posts: [],
  votes: {},
  userPredictions: [],
  reports: [],
  friends: [
    { id: 'f1', name: '나', launcher: 'Steam', owned: [] },
    { id: 'f2', name: '친구 A', launcher: 'Steam', owned: ['deep-rock-galactic'] },
    { id: 'f3', name: '친구 B', launcher: 'Epic', owned: [] },
  ],
  friendGame: 'it-takes-two',
  optimizer: { selected: [], priorities: {}, budget: 150000, horizon: 60, stores: [], conservative: false },
};

export const STORAGE_KEY = 'gamefit:v1';

function load(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings ?? {}) },
      optimizer: { ...DEFAULT_STATE.optimizer, ...(parsed.optimizer ?? {}) },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function applyTheme(theme: 'dark' | 'light') {
  const el = document.documentElement;
  el.classList.remove('dark', 'light');
  el.classList.add(theme);
}

interface Ctx {
  state: AppState;
  hydrated: boolean;
  storageError: boolean;
  update: (fn: (s: AppState) => AppState) => void;
  isWished: (id: string) => boolean;
  toggleWish: (id: string, price: number) => void;
  patchWish: (id: string, patch: Partial<WishItem>) => void;
  setSettings: (patch: Partial<Settings>) => void;
  reset: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppStoreProvider({ children, today }: { children: React.ReactNode; today: string }) {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    const s = load();
    setState(s);
    applyTheme(s.settings.theme);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [state, hydrated]);

  const update = useCallback((fn: (s: AppState) => AppState) => setState((s) => fn(s)), []);

  const value = useMemo<Ctx>(
    () => ({
      state,
      hydrated,
      storageError,
      update,
      isWished: (id) => state.wishlist.some((w) => w.id === id),
      toggleWish: (id, price) =>
        setState((s) =>
          s.wishlist.some((w) => w.id === id)
            ? { ...s, wishlist: s.wishlist.filter((w) => w.id !== id) }
            : { ...s, wishlist: [...s.wishlist, { id, addedAt: today, addedPrice: price, alerts: { ...DEFAULT_ALERTS }, source: 'manual' }] },
        ),
      patchWish: (id, patch) => setState((s) => ({ ...s, wishlist: s.wishlist.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
      setSettings: (patch) =>
        setState((s) => {
          const settings = { ...s.settings, ...patch };
          if (patch.theme) applyTheme(patch.theme);
          return { ...s, settings };
        }),
      reset: () => {
        setState(DEFAULT_STATE);
        applyTheme(DEFAULT_STATE.settings.theme);
      },
    }),
    [state, hydrated, storageError, update, today],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('AppStoreProvider 가 필요합니다');
  return ctx;
}

export function useTheme() {
  return useApp().state.settings.theme;
}
