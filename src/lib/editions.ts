import type { ContentItem, EditionProduct } from './types';

export interface EditionOption {
  products: EditionProduct[];
  cost: number;
  duplicateCost: number;
  covers: string[];
}

/**
 * 원하는 콘텐츠를 모두 확보하는 상품 조합 중 비용이 낮은 순으로 반환.
 * 이미 보유한 콘텐츠가 포함된 상품은 해당 콘텐츠 몫을 '중복 구매 비용'으로 계산한다.
 * (콘텐츠 몫 = 상품 가격 × 해당 콘텐츠 단품 가치 / 상품 구성 콘텐츠 단품 가치 합)
 */
export function optimizeEditions(contents: ContentItem[], products: EditionProduct[], owned: string[], wanted: string[]): EditionOption[] {
  const need = wanted.filter((c) => !owned.includes(c));
  if (need.length === 0) return [{ products: [], cost: 0, duplicateCost: 0, covers: [] }];
  const unitValue = new Map<string, number>();
  for (const c of contents) {
    const single = products.find((p) => p.contents.length === 1 && p.contents[0] === c.id);
    unitValue.set(c.id, single ? single.basePrice : 1);
  }
  const candidates = products.filter((p) => p.contents.some((c) => need.includes(c)));
  const out: EditionOption[] = [];
  const n = candidates.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const chosen = candidates.filter((_, i) => mask & (1 << i));
    const covered = new Set(chosen.flatMap((p) => p.contents));
    if (!need.every((c) => covered.has(c))) continue;
    // 불필요한 상품이 포함된 조합 제외 (하나 빼도 충족되면 비효율)
    const minimal = chosen.every((p) => {
      const rest = new Set(chosen.filter((q) => q !== p).flatMap((q) => q.contents));
      return !need.every((c) => rest.has(c));
    });
    if (!minimal) continue;
    let dup = 0;
    const seen = new Set<string>(owned);
    for (const p of chosen) {
      const total = p.contents.reduce((a, c) => a + (unitValue.get(c) ?? 1), 0);
      for (const c of p.contents) {
        if (seen.has(c)) dup += (p.price * (unitValue.get(c) ?? 1)) / total;
        seen.add(c);
      }
    }
    out.push({ products: chosen, cost: chosen.reduce((a, p) => a + p.price, 0), duplicateCost: Math.round(dup), covers: [...covered] });
  }
  return out.sort((a, b) => a.cost - b.cost || a.duplicateCost - b.duplicateCost);
}
