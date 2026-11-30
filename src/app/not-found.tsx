import { EmptyState } from '@/components/ui/states';
import { LinkButton } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <EmptyState
        title="페이지 또는 게임을 찾을 수 없습니다"
        description="주소가 올바른지 확인하거나 게임 탐색에서 다시 검색해 주세요."
        action={
          <div className="flex gap-2">
            <LinkButton href="/explore">게임 탐색</LinkButton>
            <LinkButton href="/" variant="secondary">홈으로</LinkButton>
          </div>
        }
      />
    </div>
  );
}
