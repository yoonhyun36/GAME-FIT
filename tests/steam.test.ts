import { describe, expect, it } from 'vitest';
import { matchDiscountEnd, parseStoreItem } from '@/server/collectors/steam';
import { createSteamSession, readSteamSession } from '@/lib/steamSession';
import { loginUrl, verifyAssertion } from '@/server/steam/openid';
import { formatSaleEnd, remainingText } from '@/lib/dateTime';

// IStoreBrowseService/GetItems 실제 응답 형태 (2026-12 확인, GTA V Enhanced 일부)
const RAW = {
  success: 1,
  visible: true,
  appid: 3240220,
  name: 'Grand Theft Auto V 인핸스드',
  reviews: { summary_filtered: { review_count: 241998, percent_positive: 84, review_score: 8, review_score_label: '매우 긍정적' } },
  assets: { asset_url_format: 'steam/apps/3240220/${FILENAME}?t=1', header: 'abc/header.jpg' },
  best_purchase_option: {
    packageid: 1251933, purchase_option_name: 'GTA V Enhanced & Shark Card', final_price_in_cents: '2420000', original_price_in_cents: '5500000', discount_pct: 56,
    active_discounts: [{ discount_amount: '3080000', discount_end_date: 1796666400 }],
  },
  purchase_options: [
    { packageid: 1251933, purchase_option_name: 'GTA V Enhanced & Shark Card', final_price_in_cents: '2420000', original_price_in_cents: '5500000', discount_pct: 56, active_discounts: [{ discount_end_date: 1796666400 }] },
    { packageid: 1148516, purchase_option_name: 'GTA V Enhanced', final_price_in_cents: '3679000' },
  ],
};

describe('Steam GetItems 파싱', () => {
  const it0 = parseStoreItem(RAW)!;
  it('평가 비율·등급·리뷰 수를 읽는다', () => {
    expect(it0.reviews).toEqual({ total: 241998, percentPositive: 84, label: '매우 긍정적' });
  });
  it('원 단위 가격과 할인 종료 시각(ISO)을 읽는다', () => {
    expect(it0.best).toMatchObject({ packageId: '1251933', final: 24200, original: 55000, discount: 56, discountEndsAt: '2026-12-07T18:00:00.000Z' });
    expect(it0.options[1]).toMatchObject({ packageId: '1148516', final: 36790, original: 36790, discount: 0, discountEndsAt: null });
    expect(it0.capsule).toBe('https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3240220/abc/header.jpg?t=1');
  });
  it('실패 응답은 무시한다', () => {
    expect(parseStoreItem({ success: 2, appid: 1 })).toBeNull();
  });
  it('수집한 가격과 같은 구매 옵션의 종료 시각만 사용한다', () => {
    expect(matchDiscountEnd(it0, { final: 24200, discount: 56 })).toBe('2026-12-07T18:00:00.000Z');
    expect(matchDiscountEnd(it0, { final: 30000, discount: 40 })).toBeNull(); // 가격 불일치 → 지어내지 않음
    expect(matchDiscountEnd(it0, { final: 24200, discount: 0 })).toBeNull(); // 할인 아님
    expect(matchDiscountEnd(it0, { packageId: '1251933', final: 24200, discount: 56 })).toBe('2026-12-07T18:00:00.000Z');
    expect(matchDiscountEnd(it0, { packageId: '1148516', final: 36790, discount: 10 })).toBeNull();
  });
});

describe('할인 종료 표시', () => {
  it('한국 시간으로 표시한다 (Steam 할인은 보통 오전 3시 종료)', () => {
    expect(formatSaleEnd('2026-12-07T18:00:00.000Z')).toBe('12월 8일 (화) 오전 3:00');
  });
  it('남은 시간', () => {
    const end = '2026-12-07T18:00:00.000Z';
    expect(remainingText(end, Date.parse(end) - (2 * 86400000 + 5 * 3600000))).toBe('2일 5시간 남음');
    expect(remainingText(end, Date.parse(end) - 90 * 60000)).toBe('1시간 30분 남음');
    expect(remainingText(end, Date.parse(end) + 1)).toBe('종료됨');
  });
});

describe('Steam 연동 세션 쿠키', () => {
  const secret = 'x'.repeat(40);
  it('서명한 SteamID 만 인정한다', async () => {
    const t = await createSteamSession(secret, '76561198000000001');
    expect(await readSteamSession(secret, t)).toBe('76561198000000001');
    expect(await readSteamSession('y'.repeat(40), t)).toBeNull();
    expect(await readSteamSession(secret, t.replace('76561198000000001', '76561198000000002'))).toBeNull();
    expect(await readSteamSession(secret, undefined)).toBeNull();
  });
  it('만료된 쿠키는 거부한다', async () => {
    expect(await readSteamSession(secret, await createSteamSession(secret, '76561198000000001', -10))).toBeNull();
  });
  it('SteamID 형식이 아니면 만들지 않는다', async () => {
    await expect(createSteamSession(secret, '123')).rejects.toThrow();
  });
});

describe('Steam OpenID 로그인 확인', () => {
  const origin = 'https://gamefit.example';
  const now = Date.parse('2026-12-02T10:00:00Z');
  const ok = () => {
    const p = new URLSearchParams({
      'openid.ns': 'http://specs.openid.net/auth/2.0',
      'openid.mode': 'id_res',
      'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
      'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198000000001',
      'openid.identity': 'https://steamcommunity.com/openid/id/76561198000000001',
      'openid.return_to': `${origin}/api/steam/callback`,
      'openid.response_nonce': '2026-12-02T09:59:30Zabc123',
      'openid.assoc_handle': '1234567890',
      'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
      'openid.sig': 'c2lnbmF0dXJl',
    });
    return p;
  };
  const steamSays = (valid: boolean) => {
    const calls: { url: string; body: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return new Response(`ns:http://specs.openid.net/auth/2.0\nis_valid:${valid}\n`, { status: 200 });
    }) as unknown as typeof fetch;
    return { f, calls };
  };

  it('로그인 주소는 Steam 공식 OpenID 로 돌아올 주소를 담는다', () => {
    const u = new URL(loginUrl(origin));
    expect(u.origin + u.pathname).toBe('https://steamcommunity.com/openid/login');
    expect(u.searchParams.get('openid.return_to')).toBe(`${origin}/api/steam/callback`);
  });
  it('Steam 서버가 인정하면 SteamID 를 돌려준다', async () => {
    const s = steamSays(true);
    const r = await verifyAssertion(ok(), origin, s.f, now);
    expect(r).toEqual({ ok: true, steamId: '76561198000000001' });
    expect(s.calls[0].url).toBe('https://steamcommunity.com/openid/login');
    expect(s.calls[0].body).toContain('openid.mode=check_authentication');
  });
  it('Steam 서버가 거부하면 실패', async () => {
    expect((await verifyAssertion(ok(), origin, steamSays(false).f, now)).ok).toBe(false);
  });
  it('위조된 제공자·다른 돌아올 주소·오래된 응답은 Steam 확인 전에 거부', async () => {
    const s = steamSays(true);
    const a = ok(); a.set('openid.op_endpoint', 'https://evil.example/openid');
    const b = ok(); b.set('openid.return_to', 'https://evil.example/api/steam/callback');
    const c = ok(); c.set('openid.response_nonce', '2026-12-01T09:00:00Zold');
    const d = ok(); d.set('openid.claimed_id', 'https://evil.example/openid/id/76561198000000001');
    for (const p of [a, b, c, d]) expect((await verifyAssertion(p, origin, s.f, now)).ok).toBe(false);
    expect(s.calls.length).toBe(0);
  });
});
