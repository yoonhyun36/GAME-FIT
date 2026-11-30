import type { Metadata } from 'next';
import { MessagesSquare } from 'lucide-react';
import { getResolvedComparisons, getSeedPosts, getSeedUserPredictions, getSeedVotes, getSummaries, getToday } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { CommunityClient } from '@/components/community/CommunityClient';

export const metadata: Metadata = { title: '커뮤니티' };

const TABS = ['deal', 'opinion', 'vote', 'predict', 'compare', 'report', 'review'] as const;

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ tab?: string; game?: string }> }) {
  const sp = await searchParams;
  const games = getSummaries();
  const top = [...games].sort((a, b) => b.popularity - a.popularity);
  const initialTab = (TABS as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as (typeof TABS)[number]) : sp.game ? 'vote' : 'deal';
  return (
    <>
      <PageHeader
        icon={<MessagesSquare className="text-primary" />}
        title="커뮤니티"
        description="할인 정보와 구매 의견을 나누고, AI 예측과 이용자 예측을 비교해 보세요."
      />
      <CommunityClient
        games={games}
        seedPosts={getSeedPosts()}
        seedVotes={Object.fromEntries(games.map((g) => [g.id, getSeedVotes(g.id)]))}
        seedPredictions={Object.fromEntries(games.map((g) => [g.id, getSeedUserPredictions(g.id)]))}
        resolved={getResolvedComparisons(top.slice(0, 10).map((g) => g.id))}
        today={getToday().iso}
        initialTab={initialTab}
        initialGame={sp.game}
      />
    </>
  );
}
