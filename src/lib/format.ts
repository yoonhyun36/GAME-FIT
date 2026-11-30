export function krw(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  if (n === 0) return '무료';
  return `₩${Math.round(n).toLocaleString('ko-KR')}`;
}

export function krwPlain(n: number): string {
  return `₩${Math.round(n).toLocaleString('ko-KR')}`;
}

export function pct(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  return `${n.toFixed(digits)}%`;
}

export function prob(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(p)) return '-';
  const v = Math.round(p * 100);
  if (v <= 0 && p > 0) return '<1%';
  if (v >= 100 && p < 1) return '>99%';
  return `${v}%`;
}

export function compactNumber(n: number): string {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}억`;
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 1000000 ? 0 : 1)}만`;
  return n.toLocaleString('ko-KR');
}

export function roundPrice(n: number): number {
  return Math.round(n / 10) * 10;
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/** 차트 축 원화 축약 (0 / 5천 / 1.2만) */
export function axisWon(v: number): string {
  if (v === 0) return '0';
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}만`;
  return `${Math.round(v / 1000)}천`;
}
