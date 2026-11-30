/**
 * DB 관리 CLI
 *   npm run db:migrate   supabase/migrations/*.sql 을 순서대로 적용 (적용 이력은 schema_migrations)
 *   npm run db:status    적용 상태 확인
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { closeDb, getDb } from '@/server/db/client';

const dir = path.join(process.cwd(), 'supabase/migrations');

async function main() {
  const cmd = process.argv[2] ?? 'status';
  const sql = getDb();
  await sql`create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())`;
  const applied = new Set((await sql`select version from schema_migrations`).map((r) => r.version as string));
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  if (cmd === 'status') {
    for (const f of files) console.log(`${applied.has(f) ? '✓' : '·'} ${f}`);
  } else if (cmd === 'migrate') {
    for (const f of files) {
      if (applied.has(f)) continue;
      const body = readFileSync(path.join(dir, f), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into schema_migrations (version) values (${f})`;
      });
      console.log(`applied ${f}`);
    }
    console.log('migrations up to date');
  } else {
    console.error(`unknown command: ${cmd}`);
    process.exitCode = 1;
  }
  await closeDb();
}

main().catch(async (e) => {
  console.error(e);
  await closeDb();
  process.exit(1);
});
