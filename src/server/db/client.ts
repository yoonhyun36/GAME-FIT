import postgres from 'postgres';

/**
 * PostgreSQL(Supabase) 연결. 서버 전용.
 * Vercel 서버리스에서는 Supabase 'Transaction pooler'(포트 6543) 연결 문자열을 쓰고 prepare 를 끈다.
 */
let client: postgres.Sql | null = null;

export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL;
}

export function getDb(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL 이 설정되지 않았습니다');
  if (!client) {
    const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
    const sslMode = process.env.DATABASE_SSL ?? (local ? 'disable' : 'require');
    client = postgres(url, {
      prepare: false,
      max: Number(process.env.DATABASE_POOL_MAX ?? 1),
      idle_timeout: 20,
      max_lifetime: 60 * 5,
      connect_timeout: 10,
      ssl: sslMode === 'disable' ? false : 'require',
      onnotice: () => undefined,
    });
  }
  return client;
}

export async function closeDb() {
  if (client) {
    await client.end({ timeout: 5 });
    client = null;
  }
}
