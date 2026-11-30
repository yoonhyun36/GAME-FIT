import type { Metadata } from 'next';
import { Bell } from 'lucide-react';
import { getAlertSources, getToday } from '@/server/repository';
import { PageHeader } from '@/components/ui/section';
import { AlertsClient } from '@/components/wishlist/AlertsClient';

export const metadata: Metadata = { title: '알림' };

export default async function AlertsPage() {
  const [sources, today] = await Promise.all([getAlertSources(), getToday()]);
  return (
    <>
      <PageHeader
        icon={<Bell className="text-primary" />}
        title="알림"
        description="위시리스트 게임의 가격 변화(실제 관측)와 예측 변화(시뮬레이션)를 구분해 알려드립니다."
      />
      <AlertsClient sources={sources} today={today.iso} />
    </>
  );
}
