import type { Metadata } from 'next';
import { Wallet } from 'lucide-react';
import { getPricedSummaries, getToday } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { OptimizeClient } from '@/components/optimize/OptimizeClient';

export const metadata: Metadata = { title: '구매 최적화' };

export default async function OptimizePage() {
  const [games, today] = await Promise.all([getPricedSummaries(), getToday()]);
  return (
    <>
      <PageHeader
        icon={<Wallet className="text-primary" />}
        title="구매 최적화"
        description="여러 게임을 살 계획이라면 예산·기간·우선순위·선호 판매처를 입력하세요. 지금 살 게임과 기다릴 게임, 월별 구매 계획을 계산합니다."
      />
      <OptimizeClient games={games} today={today.iso} />
    </>
  );
}
