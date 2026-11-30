/**
 * 수동 수집 실행 (운영자·개발용)
 *   npm run collect                          실행 시점에 '갱신 주기가 된' 작업만 실행
 *   npm run collect -- --jobs=prices,metadata --force
 *   npm run collect -- --games=elden-ring,hades --jobs=prices
 */
import { closeDb } from '@/server/db/client';
import { runCollection, type Job } from '@/server/collect/pipeline';
import { predictionHooks } from '@/server/live/predictions';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

async function main() {
  const jobs = arg('jobs')?.split(',') as Job[] | undefined;
  const gameIds = arg('games')?.split(',');
  const report = await runCollection({ trigger: 'cli', jobs, gameIds, force: process.argv.includes('--force'), predictionHooks });
  console.log(JSON.stringify(report, null, 2));
  await closeDb();
}
main().catch(async (e) => {
  console.error(e);
  await closeDb();
  process.exit(1);
});
