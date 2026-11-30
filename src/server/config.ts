import 'server-only';

/**
 * 서버 전용 설정. API 키는 이 파일·서버 모듈에서만 읽으며 클라이언트 번들에 포함되지 않는다.
 * 데이터 모드
 *  - demo: 가상 데이터 (개발·시연 전용)
 *  - live: Supabase(PostgreSQL)에 수집된 실데이터. DATA_MODE=live 이고 DATABASE_URL 이 있어야 한다.
 */
export function getServerConfig() {
  const requested = (process.env.DATA_MODE ?? 'demo').toLowerCase() === 'live' ? 'live' : 'demo';
  const hasDb = !!process.env.DATABASE_URL;
  const mode: 'demo' | 'live' = requested === 'live' && hasDb ? 'live' : 'demo';
  return {
    requestedMode: requested,
    mode,
    misconfigured: requested === 'live' && !hasDb,
    providers: {
      database: { configured: hasDb },
      steam: { configured: !!process.env.STEAM_API_KEY, required: false },
      itad: { configured: !!process.env.ITAD_API_KEY },
      ggdeals: { configured: !!process.env.GGDEALS_API_KEY },
      cron: { configured: !!process.env.CRON_SECRET },
      admin: { configured: !!process.env.ADMIN_PASSWORD && !!process.env.ADMIN_SESSION_SECRET },
    },
  };
}
