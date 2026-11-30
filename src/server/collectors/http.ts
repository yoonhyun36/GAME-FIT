/**
 * 외부 API 호출 공통 유틸: 출처별 최소 호출 간격(레이트 리밋), 제한적 재시도, 호출량 집계.
 */
export interface CallStats {
  apiCalls: number;
  retries: number;
  http429: number;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const lastCall = new Map<string, number>();

async function throttle(key: string, minIntervalMs: number) {
  const prev = lastCall.get(key) ?? 0;
  const wait = prev + minIntervalMs - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(key, Date.now());
}

export interface FetchOpts {
  source: string;
  minIntervalMs: number;
  stats: CallStats;
  maxRetries?: number; // 일시 장애 재시도 횟수 (기본 2)
  timeoutMs?: number;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: string;
}

export async function fetchJson<T = unknown>(url: string, o: FetchOpts): Promise<T> {
  const maxRetries = o.maxRetries ?? 2;
  let attempt = 0;
  for (;;) {
    await throttle(o.source, o.minIntervalMs);
    o.stats.apiCalls++;
    let status = 0;
    try {
      const res = await fetch(url, {
        method: o.method ?? 'GET',
        body: o.body,
        headers: { 'User-Agent': 'GameFitPriceCollector/1.0', Accept: 'application/json', ...(o.headers ?? {}) },
        redirect: 'manual',
        signal: AbortSignal.timeout(o.timeoutMs ?? 15000),
        cache: 'no-store',
      });
      status = res.status;
      if (res.status === 429) o.stats.http429++;
      if (res.status >= 300 && res.status < 400) throw new HttpError(res.status, `리다이렉트 응답 (${res.status}) — 해당 지역/IP에서 제공되지 않음`);
      if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}`);
      const text = await res.text();
      if (!text || text === 'null') throw new HttpError(204, '빈 응답');
      return JSON.parse(text) as T;
    } catch (e) {
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || attempt >= maxRetries) throw e;
      attempt++;
      o.stats.retries++;
      const backoff = status === 429 ? 10000 * attempt : 1500 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
}
