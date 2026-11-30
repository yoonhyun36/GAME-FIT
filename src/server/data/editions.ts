import type { ContentItem, EditionProduct } from '@/lib/types';
import { roundPrice } from '@/lib/format';
import type { CatalogGame } from './catalog';

/**
 * 에디션·DLC 상품 구성 (데모 데이터)
 * 동일 콘텐츠를 얻는 여러 상품 조합을 비교하기 위한 구조다. 실제 상품 구성과 다를 수 있다.
 */
export function editionsFor(game: CatalogGame, currentPct: number): { contents: ContentItem[]; products: EditionProduct[] } {
  const contents: ContentItem[] = [{ id: 'base', name: '본편' }];
  const products: EditionProduct[] = [];
  const disc = (base: number, pct: number) => ({ basePrice: base, price: roundPrice(base * (1 - pct / 100)), discount: pct });
  const dlcPct = Math.round((currentPct * 0.8) / 5) * 5;
  products.push({ id: 'standard', name: '일반판', type: 'base', contents: ['base'], ...disc(game.basePrice, currentPct) });
  for (const d of game.dlcs) {
    contents.push({ id: d.id, name: `DLC: ${d.name}` });
    products.push({ id: `dlc-${d.id}`, name: `DLC 개별 구매 — ${d.name}`, type: 'dlc', contents: [d.id], ...disc(d.price, dlcPct) });
  }
  const aaa = game.basePrice >= 59000;
  if (aaa) {
    contents.push({ id: 'deluxe-pack', name: '디럭스 특전 (아트북·사운드트랙·의상)' });
    products.push({ id: 'deluxe', name: '디럭스판', type: 'deluxe', contents: ['base', 'deluxe-pack'], ...disc(roundPrice(game.basePrice * 1.25), currentPct) });
    products.push({ id: 'deluxe-upgrade', name: '디럭스 업그레이드 (DLC)', type: 'dlc', contents: ['deluxe-pack'], ...disc(roundPrice(game.basePrice * 0.3), dlcPct) });
  }
  if (game.dlcs.length) {
    const sumDlc = game.dlcs.reduce((a, d) => a + d.price, 0);
    const ids = game.dlcs.map((d) => d.id);
    products.push({ id: 'complete', name: game.dlcs.length > 1 ? '완전판 (본편 + 모든 DLC)' : `본편 + ${game.dlcs[0].name} 번들`, type: game.dlcs.length > 1 ? 'complete' : 'bundle', contents: ['base', ...ids], ...disc(roundPrice((game.basePrice + sumDlc) * 0.82), currentPct) });
    if (aaa) {
      products.push({ id: 'ultimate', name: '얼티밋판 (본편 + 모든 DLC + 디럭스 특전)', type: 'ultimate', contents: ['base', ...ids, 'deluxe-pack'], ...disc(roundPrice((game.basePrice + sumDlc) * 0.95), currentPct) });
    }
  }
  return { contents, products };
}
