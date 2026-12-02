'use client';

import { useEffect } from 'react';

/**
 * 새 버전 배포 직후, 이미 열려 있던 페이지가 사라진 이전 버전 파일을 불러오다 실패하면
 * (ChunkLoadError) 화면이 멈추거나 오류가 난다. 이때 한 번만 자동으로 새로고침해 새 버전을 받는다.
 */
const KEY = 'gf_chunk_reload_at';
const PATTERN = /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

export function isChunkError(msg: string | undefined | null) {
  return !!msg && PATTERN.test(msg);
}

export function reloadOnceForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60000) return false; // 1분 안에 두 번은 하지 않음 (무한 새로고침 방지)
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* 저장소 사용 불가여도 한 번은 시도 */
  }
  window.location.reload();
  return true;
}

export function ChunkReload() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (isChunkError(e.message) || isChunkError((e.error as Error | undefined)?.name)) reloadOnceForNewVersion();
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as Error | undefined;
      if (isChunkError(r?.name) || isChunkError(r?.message ?? String(e.reason))) reloadOnceForNewVersion();
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
