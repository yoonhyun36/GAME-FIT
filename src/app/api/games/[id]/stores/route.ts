import { getGameDetail } from '@/server/repository';
import { fail, ok } from '../../../_util';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getGameDetail(id);
  if (!d) return fail(404, `게임을 찾을 수 없습니다: ${id}`);
  const s = d.summary;
  return ok({
    id: s.id,
    title: s.title,
    titleEn: s.titleEn,
    steamAppId: s.steamAppId,
    koreanSupport: s.koreanSupport,
    basePrice: s.basePrice,
    currentPrice: s.currentPrice,
    atlPrice: s.atlPrice,
    min30: s.min30,
    min90: s.min90,
    storePrices: d.storePrices,
    otherEditions: d.otherEditions,
    unavailableStores: d.unavailableStores,
    historyDays: s.historyDays,
    dataMode: s.dataMode,
    priceStatus: s.priceStatus,
  });
}
