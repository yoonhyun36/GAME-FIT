import type { Metadata } from 'next';
import { User } from 'lucide-react';
import { getSummaries, getToday } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { MyPageClient } from '@/components/mypage/MyPageClient';
import { ComingSoon } from '@/components/ui/states';

export const metadata: Metadata = { title: '마이페이지' };

export default async function MyPage() {
  const games = await getSummaries();
  const today = await getToday();
  const genres = [...new Set(games.flatMap((g) => g.genres))].sort((a, b) => a.localeCompare(b, 'ko'));
  return (
    <>
      <PageHeader icon={<User className="text-primary" />} title="마이페이지" description="구매 예산, 구매 기록, 보유 게임, 선호 설정을 관리합니다. 데모 버전에서는 로그인 없이 이 브라우저에 저장됩니다." />
      <ComingSoon className="mb-6" title="회원 계정 · 기기 간 동기화" description="Supabase Auth 기반 로그인과 서버 저장은 준비 중입니다. 현재 데이터는 이 브라우저(localStorage)에만 저장됩니다." />
      <MyPageClient games={games} today={today.iso} genres={genres} />
    </>
  );
}
