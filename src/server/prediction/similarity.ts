import type { Dataset, GameView } from './dataset';

/**
 * 게임 간 유사도
 * 10개 요소를 가중 합산한다. 데이터가 없는 요소(예: 할인 이력이 없는 게임의 할인 패턴)는
 * 임의 값으로 채우지 않고 가중치에서 제외한 뒤 나머지로 정규화한다.
 */
export interface SimilarityComponent {
  key: string;
  label: string;
  score: number;
  weight: number;
}

export interface SimilarEntry {
  id: string;
  score: number;
  components: SimilarityComponent[];
  reasons: string[];
}

const W = {
  publisher: 0.15,
  developer: 0.1,
  series: 0.15,
  genre: 0.15,
  price: 0.08,
  age: 0.07,
  scale: 0.06,
  reviews: 0.04,
  platform: 0.05,
  pattern: 0.15,
};

function jaccard(a: string[], b: string[]) {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const uni = A.size + B.size - inter;
  return uni === 0 ? 0 : inter / uni;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function computeSimilarity(t: GameView, o: GameView): SimilarEntry {
  const tg = t.game;
  const og = o.game;
  const comps: SimilarityComponent[] = [];
  const push = (key: keyof typeof W, label: string, score: number | null) => {
    if (score === null) return;
    comps.push({ key, label, score: clamp01(score), weight: W[key] });
  };
  push('publisher', '동일 퍼블리셔', tg.publisher === og.publisher ? 1 : 0);
  push('developer', '동일 개발사', tg.developer === og.developer ? 1 : 0);
  push('series', '동일 시리즈', tg.series && tg.series === og.series ? 1 : 0);
  const shared = [...tg.genres, ...tg.tags].filter((x) => [...og.genres, ...og.tags].includes(x));
  push('genre', shared.length ? `장르·태그 유사 (${shared.slice(0, 2).join(', ')})` : '장르·태그 유사', jaccard([...tg.genres, ...tg.tags], [...og.genres, ...og.tags]));
  push('price', '출시 정상가 유사', 1 - Math.abs(Math.log(tg.basePrice / og.basePrice)) / Math.log(2.5));
  push('age', '출시 후 경과 기간 유사', 1 - Math.abs(Math.log((t.ageDays + 60) / (o.ageDays + 60))) / Math.log(6));
  // 해당 시점의 통계를 모르면(실데이터 과거 시점 등) 임의로 채우지 않고 제외
  push('scale', '판매 규모 유사', t.owners && o.owners ? 1 - Math.abs(Math.log10(t.owners / o.owners)) / 1.5 : null);
  push('reviews', '리뷰 수 규모 유사', t.reviews && o.reviews ? 1 - Math.abs(Math.log10(t.reviews / o.reviews)) / 1.5 : null);
  push('platform', '판매 플랫폼 유사', jaccard(tg.stores, og.stores));
  if (t.runs.length >= 2 && o.runs.length >= 2 && t.avgDepth !== null && o.avgDepth !== null) {
    const dist =
      Math.abs(t.avgDepth - o.avgDepth) / 35 + Math.abs(t.freqPerYear - o.freqPerYear) / 5 + Math.abs(t.saleDayRatio - o.saleDayRatio) / 0.25;
    push('pattern', '과거 할인 패턴 유사', 1 - dist / 2);
  }
  const wsum = comps.reduce((a, c) => a + c.weight, 0);
  const score = comps.reduce((a, c) => a + c.weight * c.score, 0) / wsum;
  const reasons = comps
    .filter((c) => c.score >= 0.7 && c.weight >= 0.05)
    .sort((a, b) => b.weight * b.score - a.weight * a.score)
    .slice(0, 3)
    .map((c) => c.label);
  return { id: o.id, score, components: comps.map((c) => ({ ...c, weight: c.weight / wsum })), reasons };
}

/** 유사 게임 상위 K개 (cutoff 시점 데이터 기준, 데이터셋 단위 캐시) */
export function similarGames(ds: Dataset, targetId: string, k = 6, minScore = 0.3): SimilarEntry[] {
  const key = `sim:${targetId}:${k}`;
  const hit = ds.cache.get(key) as SimilarEntry[] | undefined;
  if (hit) return hit;
  const t = ds.games.get(targetId);
  if (!t) return [];
  const res = ds.list
    .filter((o) => o.id !== targetId && o.trackDays >= 90)
    .map((o) => computeSimilarity(t, o))
    .filter((e) => e.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
  ds.cache.set(key, res);
  return res;
}
