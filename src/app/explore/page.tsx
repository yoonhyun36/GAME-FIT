import type { Metadata } from 'next';
import { Compass } from 'lucide-react';
import { getSummaries } from '@/server/repository';
import { filtersFromParams } from '@/lib/filters';
import { PageHeader } from '@/components/ui/section';
import { ExploreClient } from '@/components/explore/ExploreClient';

export const metadata: Metadata = { title: '게임 탐색' };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        icon={<Compass className="text-primary" />}
        title="게임 탐색"
        description="가격·할인율뿐 아니라 추가 할인 가능성, 예상 절약 금액, 구매 시점 추천으로 게임을 찾아보세요."
      />
      <ExploreClient games={await getSummaries()} initial={filtersFromParams(sp)} />
    </>
  );
}
