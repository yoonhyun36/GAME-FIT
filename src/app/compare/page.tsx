import type { Metadata } from 'next';
import { Scale } from 'lucide-react';
import { getSummaries } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { CompareClient } from '@/components/compare/CompareClient';

export const metadata: Metadata = { title: '가격 비교' };

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const { game } = await searchParams;
  return (
    <>
      <PageHeader
        icon={<Scale className="text-primary" />}
        title="가격 비교"
        description="공식 플랫폼·퍼블리셔 스토어와 퍼블리셔 공인 키 판매처의 가격을 같은 에디션(일반판) 기준으로 비교합니다. 비공식 키 재판매 사이트는 포함하지 않습니다."
      />
      <CompareClient games={await getSummaries()} initialId={game} />
    </>
  );
}
