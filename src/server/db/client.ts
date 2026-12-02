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
      max: Number(process.env.DATABASE_POOL_MAX ?? 3),
      // Supabase 트랜잭션 풀러(Supavisor)는 한 연결에 겹쳐 보낸 쿼리(파이프라이닝)에서 멈출 수 있어 끈다
      ...({ max_pipeline: 1 } as object), // 런타임 지원 옵션 (타입 정의에는 없음)
      idle_timeout: 20,
      max_lifetime: 60 * 5,
      connect_timeout: 10,
      ssl: sslMode === 'disable' ? false : 'require',
      onnotice: () => undefined,
    });
  }
  return client;
}

/** 응답 없는 연결을 버리고 다음 요청에서 새로 연결 */
export function resetDb() {
  const c = client;
  client = null;
  c?.end({ timeout: 0 }).catch(() => undefined);
}

export async function closeDb() {
  if (client) {
    await client.end({ timeout: 5 });
    client = null;
  }
}
