/** ISO 시각 → 한국 시간 'YYYY. M. D. HH:mm' */
export function formatKDateTime(iso: string): string {
  const t = new Date(Date.parse(iso) + 9 * 3600000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}. ${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${p(t.getUTCHours())}:${p(t.getUTCMinutes())} KST`;
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** 할인 종료 시각 → '12월 8일 (화) 오전 3:00' (한국 시간) */
export function formatSaleEnd(iso: string): string {
  const t = new Date(Date.parse(iso) + 9 * 3600000);
  const h = t.getUTCHours();
  const m = String(t.getUTCMinutes()).padStart(2, '0');
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${WEEK[t.getUTCDay()]}) ${ampm} ${h12}:${m}`;
}

/** 남은 시간 → '3일 5시간 남음' / '2시간 10분 남음' / '종료됨' */
export function remainingText(iso: string, now = Date.now()): string {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return '종료됨';
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  if (d > 0) return `${d}일 ${h}시간 남음`;
  if (h > 0) return `${h}시간 ${min % 60}분 남음`;
  return `${min}분 남음`;
}
