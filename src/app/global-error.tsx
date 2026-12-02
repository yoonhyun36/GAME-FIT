'use client';

import { useEffect } from 'react';
import { isChunkError, reloadOnceForNewVersion } from '@/components/providers/ChunkReload';

/** 최상위 레이아웃까지 실패했을 때의 마지막 안전망 (빈 'Application error' 화면 대신 표시) */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (isChunkError(error.name) || isChunkError(error.message)) reloadOnceForNewVersion();
  }, [error]);
  return (
    <html lang="ko">
      <body style={{ margin: 0, minHeight: '100vh', background: '#0f1115', color: '#e5e7eb', fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center' }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <p style={{ fontWeight: 800, fontSize: 22 }}>GAME FIT</p>
          <p style={{ fontWeight: 700, marginTop: 16 }}>페이지를 불러오지 못했습니다</p>
          <p style={{ color: '#9ca3af', fontSize: 14 }}>일시적인 문제일 수 있습니다. 새로고침해 주세요.</p>
          {error.digest && <p style={{ color: '#6b7280', fontSize: 12, fontFamily: 'monospace' }}>오류 코드: {error.digest}</p>}
          <button onClick={() => window.location.reload()} style={{ marginTop: 12, padding: '10px 18px', borderRadius: 8, border: 0, background: '#6366f1', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
            새로고침
          </button>
        </div>
      </body>
    </html>
  );
}
