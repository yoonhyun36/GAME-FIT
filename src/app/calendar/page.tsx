import type { Metadata } from 'next';
import { CalendarDays } from 'lucide-react';
import { getEvents, getPricedSummaries, getReleaseSchedule, getToday } from '@/server/repository';
import { addDays } from '@/lib/date';
import { PageHeader } from '@/components/ui/section';
import { DataTag } from '@/components/game/DataTag';
import { CalendarClient } from '@/components/calendar/CalendarClient';

export const metadata: Metadata = { title: '할인 캘린더' };

export default async function CalendarPage() {
  const { iso } = await getToday();
  const [events, games, releases] = await Promise.all([getEvents(addDays(iso, -400), addDays(iso, 400)), getPricedSummaries(), getReleaseSchedule()]);
  return (
    <>
      <PageHeader
        icon={<CalendarDays className="text-primary" />}
        title={<>할인 캘린더 <DataTag kind="demo" /></>}
        description="플랫폼·퍼블리셔 할인 행사와 게임별 예상 할인 시점, 출시 기념일, 출시·DLC 일정을 한눈에 봅니다. 확정 일정은 실선, 예측 일정은 점선입니다."
      />
      <CalendarClient events={events} games={games} releases={releases} today={iso} />
    </>
  );
}
