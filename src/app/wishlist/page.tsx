import type { Metadata } from 'next';
import { Heart } from 'lucide-react';
import { getSummaries, getToday } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { WishlistClient } from '@/components/wishlist/WishlistClient';

export const metadata: Metadata = { title: '위시리스트' };

export default async function WishlistPage() {
  const [games, today] = await Promise.all([getSummaries(), getToday()]);
  return (
    <>
      <PageHeader icon={<Heart className="text-primary" />} title="위시리스트" description="관심 게임의 현재 최저가, 역대 최저가, 향후 예상 최저가와 구매 시점 추천을 한눈에 관리합니다." />
      <WishlistClient games={games} today={today.iso} />
    </>
  );
}
