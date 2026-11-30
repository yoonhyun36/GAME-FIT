/** 날짜 유틸: 내부 계산은 1970-01-01(UTC) 기준 일수(DayNum)로 처리한다. */
export type DayNum = number;
const MS = 86400000;

export function toDay(iso: string): DayNum {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS);
}

export function fromDay(day: DayNum): string {
  const dt = new Date(day * MS);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ymd(y: number, m: number, d: number): DayNum {
  return Math.floor(Date.UTC(y, m - 1, d) / MS);
}

/** 0=일 ... 6=토 */
export function weekday(day: DayNum): number {
  return new Date(day * MS).getUTCDay();
}

export function yearOf(day: DayNum): number {
  return new Date(day * MS).getUTCFullYear();
}

export function monthOf(day: DayNum): number {
  return new Date(day * MS).getUTCMonth() + 1;
}

export function addDays(iso: string, n: number): string {
  return fromDay(toDay(iso) + n);
}

export function diffDays(a: string, b: string): number {
  return toDay(a) - toDay(b);
}

/** 해당 월에서 [from, to] 일자 사이의 첫 번째 특정 요일 */
export function weekdayBetween(y: number, m: number, from: number, to: number, wd: number): DayNum {
  for (let d = from; d <= to; d++) {
    const day = ymd(y, m, d);
    if (weekday(day) === wd) return day;
  }
  return ymd(y, m, from);
}

/** 해당 월의 n번째 특정 요일 */
export function nthWeekday(y: number, m: number, n: number, wd: number): DayNum {
  const first = ymd(y, m, 1);
  const offset = (wd - weekday(first) + 7) % 7;
  return first + offset + (n - 1) * 7;
}

export function lastWeekdayOfMonth(y: number, m: number, wd: number): DayNum {
  const nextFirst = m === 12 ? ymd(y + 1, 1, 1) : ymd(y, m + 1, 1);
  let d = nextFirst - 1;
  while (weekday(d) !== wd) d--;
  return d;
}

export function formatKDate(iso: string, opts: { year?: boolean; weekday?: boolean } = {}): string {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = ['일', '월', '화', '수', '목', '금', '토'][weekday(toDay(iso))];
  const base = opts.year === false ? `${m}월 ${d}일` : `${y}. ${m}. ${d}.`;
  return opts.weekday ? `${base} (${wd})` : base;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}/${d}`;
}

export function formatRange(start: string, end: string): string {
  const [ys, ms, ds] = start.split('-').map(Number);
  const [ye, me, de] = end.split('-').map(Number);
  if (ys === ye) return `${ms}/${ds} ~ ${me}/${de}`;
  return `${ys}.${ms}.${ds} ~ ${ye}.${me}.${de}`;
}

/** 서버 기준 '오늘' (Asia/Seoul). DEMO_TODAY 환경변수로 고정 가능 */
export function todayIso(): string {
  const fixed = typeof process !== 'undefined' ? process.env.DEMO_TODAY : undefined;
  if (fixed && /^\d{4}-\d{2}-\d{2}$/.test(fixed)) return fixed;
  const now = new Date(Date.now() + 9 * 3600000);
  return now.toISOString().slice(0, 10);
}
