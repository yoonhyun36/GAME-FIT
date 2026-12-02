'use client';

import { ErrorState } from '@/components/ui/states';
import { useEffect } from 'react';
import { Button, LinkButton } from '@/components/ui/button';
import { isChunkError, reloadOnceForNewVersion } from '@/components/providers/ChunkReload';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // 새 버전 배포 직후 이전 파일을 못 불러온 경우: 자동 새로고침
  useEffect(() => {
    if (isChunkError(error.name) || isChunkError(error.message)) reloadOnceForNewVersion();
  }, [error]);
  return (
    <div className="mx-auto max-w-xl py-16">
      <ErrorState
        title="페이지를 표시하는 중 오류가 발생했습니다"
        description={
          <>
            일시적인 문제일 수 있습니다. 다시 시도해 주세요.
            {error.digest && <span className="mt-2 block font-mono text-xs text-subtle">오류 코드: {error.digest}</span>}
          </>
        }
        action={
          <div className="flex gap-2">
            <Button onClick={() => { reset(); window.location.reload(); }}>다시 시도</Button>
            <LinkButton href="/" variant="secondary">홈으로</LinkButton>
          </div>
        }
      />
    </div>
  );
}
