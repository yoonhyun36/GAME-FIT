/** ISO 시각 → 한국 시간 'YYYY. M. D. HH:mm' */
export function formatKDateTime(iso: string): string {
  const t = new Date(Date.parse(iso) + 9 * 3600000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}. ${t.getUTCMonth() + 1}. ${t.getUTCDate()}. ${p(t.getUTCHours())}:${p(t.getUTCMinutes())} KST`;
}
