/** 기존 카탈로그(46개 게임)를 games / game_store_mapping 시드 SQL로 변환한다. 가격·통계는 포함하지 않는다(수집기로만 채움). */
import { writeFileSync } from 'node:fs';
import { CATALOG } from '@/server/data/catalog';

const q = (s: string | null | undefined) => (s === null || s === undefined ? 'null' : `'${s.replace(/'/g, "''")}'`);
const lines: string[] = [
  '-- 등록 게임 시드: 내부 ID, 운영자가 정한 한국어 표기·시리즈, Steam 앱 ID 매핑 (Steam API로 2026-12 확인)',
  '-- 메타데이터·가격은 수집기가 Steam에서 가져와 채운다.',
];
for (const g of CATALOG) {
  lines.push(`insert into games (id, title_ko, title_en, series) values (${q(g.id)}, ${q(g.title)}, ${q(g.titleEn)}, ${q(g.series ?? null)}) on conflict (id) do nothing;`);
  if (g.steamAppId) {
    lines.push(
      `insert into game_store_mapping (game_id, store_id, external_id, product_type, edition, product_name, url, region, verified) values (${q(g.id)}, 'steam', '${g.steamAppId}', 'base', 'standard', ${q(g.titleEn)}, 'https://store.steampowered.com/app/${g.steamAppId}/', 'KR', true) on conflict (store_id, external_id, region) do nothing;`,
    );
  }
}
writeFileSync('supabase/migrations/0003_seed_games.sql', lines.join('\n') + '\n');
console.log(`${CATALOG.length} games written`);
