// lib/companySuggest.ts
// Which saved companies to offer while a company name is being typed: names that start with it first, then names that contain it, then names that
// are spelled nearly the same ("Nyabi" offers "Nyati"), so one company does not become two. Pure: the asking is done by CompanyPicker.

export interface CompanyOption { id: string; name: string; city?: string | null; website_url?: string | null }

const plain = (s: string) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();

/** How many letters differ (insert, leave out, change). */
function distance(a: string, b: string): number {
  let before = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) row[j] = Math.min(before[j] + 1, row[j - 1] + 1, before[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    before = row;
  }
  return before[b.length];
}

/** 0 = not alike; higher = offer it earlier. */
export function likeness(typed: string, name: string): number {
  const t = plain(typed), n = plain(name);
  if (!t || !n) return 0;
  if (n === t) return 5;
  if (n.startsWith(t)) return 4;
  if (n.split(' ').some((w) => w.startsWith(t))) return 3;
  if (t.length >= 2 && n.includes(t)) return 2;
  if (t.length < 4) return 0;
  // compared with as much of the name as was typed, and with the whole name
  const off = Math.min(distance(t, n), distance(t, n.slice(0, t.length)));
  const allowed = t.length < 8 ? 1 : 2;
  return off <= allowed ? 2 - off / (allowed + 1) : 0;
}

export function suggest(typed: string, companies: CompanyOption[], most = 8): CompanyOption[] {
  return companies.map((c) => ({ c, s: likeness(typed, c.name) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.c.name.length - b.c.name.length || a.c.name.localeCompare(b.c.name)).slice(0, most).map((x) => x.c);
}

/** Text for a database "like" search: the signs that mean "anything" there are meant as themselves. */
export const likeText = (s: string): string => s.replace(/[\\%_]/g, (x) => `\\${x}`);

export const isSaved = (typed: string, companies: CompanyOption[]): boolean => companies.some((c) => c.name.trim().toLowerCase() === typed.trim().toLowerCase());
