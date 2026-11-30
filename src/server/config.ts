import 'server-only';

/**
 * 서버 전용 설정. API 키는 이 파일을 통해서만 읽으며 클라이언트 번들에 포함되지 않는다.
 */
export function getServerConfig() {
  const requested = (process.env.DATA_MODE ?? 'demo').toLowerCase();
  const itadKey = process.env.ITAD_API_KEY ?? '';
  const steamKey = process.env.STEAM_API_KEY ?? '';
  const liveReady = requested === 'live' && itadKey.length > 0;
  return {
    requestedMode: requested === 'live' ? 'live' : 'demo',
    // 실시간 연동은 3단계 기능 — 현재 버전에서는 키가 있어도 데모 데이터로 동작하며 상태만 보고한다.
    mode: 'demo' as const,
    liveReady,
    providers: {
      itad: { configured: itadKey.length > 0 },
      steam: { configured: steamKey.length > 0 },
    },
  };
}
