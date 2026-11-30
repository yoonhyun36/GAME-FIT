import { getPricedSummaries, getToday } from '@/server/repository';
import { optimizePlan } from '@/lib/optimizer';
import { fail, ok } from '../_util';

/**
 * POST /api/optimize
 * { "games": [{ "id": "elden-ring", "priority": 5 }], "budget": 100000, "horizon": 60, "conservative": false }
 */
export async function POST(req: Request) {
  let body: { games?: { id: string; priority?: number }[]; budget?: number; horizon?: number; conservative?: boolean };
  try {
    body = await req.json();
  } catch {
    return fail(400, 'JSON 본문이 필요합니다');
  }
  if (!Array.isArray(body.games) || body.games.length === 0) return fail(400, 'games 배열이 필요합니다');
  if (typeof body.budget !== 'number' || body.budget < 0) return fail(400, 'budget(원)이 필요합니다');
  const all = new Map((await getPricedSummaries()).map((s) => [s.id, s]));
  const unknown = body.games.filter((g) => !all.has(g.id)).map((g) => g.id);
  if (unknown.length) return fail(404, `알 수 없거나 가격을 확인할 수 없는 게임: ${unknown.join(', ')}`);
  const plan = optimizePlan({
    games: body.games.map((g) => {
      const s = all.get(g.id)!;
      return { id: s.id, title: s.title, currentPrice: s.currentPrice, priority: Math.min(5, Math.max(1, g.priority ?? 3)), horizons: s.horizons, predictionAvailable: s.predictionAvailable };
    }),
    budget: body.budget,
    horizonDays: [7, 30, 60, 90].includes(body.horizon ?? 0) ? body.horizon! : 60,
    conservative: !!body.conservative,
    today: (await getToday()).iso,
  });
  return ok(plan);
}
