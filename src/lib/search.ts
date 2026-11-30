const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

/** 한글 초성 추출 (예: '엘든 링' → 'ㅇㄷㄹ') */
export function chosung(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) out += CHO[Math.floor((c - 0xac00) / 588)];
    else if (/[ㄱ-ㅎ]/.test(ch)) out += ch;
  }
  return out;
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s:·'’\-_.,!?()]/g, '');
}

const isChosungOnly = (s: string) => /^[ㄱ-ㅎ]+$/.test(s);

/** 0 = 불일치, 값이 클수록 관련도 높음 */
export function matchScore(query: string, fields: { title: string; titleEn: string; extra?: string[] }): number {
  const q = normalize(query);
  if (!q) return 1;
  const t = normalize(fields.title);
  const e = normalize(fields.titleEn);
  if (t === q || e === q) return 100;
  if (t.startsWith(q) || e.startsWith(q)) return 80;
  if (t.includes(q) || e.includes(q)) return 60;
  if (isChosungOnly(q) && chosung(fields.title).includes(q)) return 50;
  if (fields.extra?.some((x) => normalize(x).includes(q))) return 20;
  return 0;
}
