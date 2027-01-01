// What to follow in the news, suggested from the company profile. A name alone ("Raptor", "Apollo") brings everything that shares the word, so a
// one-word name is searched together with what the company sells. Pure: no network.

export interface Topic { search: string; label: string; why: string }

const SMALL = new Set(['and', 'the', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'their', 'into', 'services', 'solutions', 'products', 'industry', 'company', 'platform', 'based', 'other']);
const text = (v: unknown): string => (Array.isArray(v) ? text(v[0]) : typeof v === 'string' ? v.trim() : '');
const wordsOf = (v: string): string[] => v.replace(/\([^)]*\)/g, ' ').split(/[^\p{L}\p{N}&-]+/u).filter((w) => w.length > 2 && !SMALL.has(w.toLowerCase()));
const nameOf = (v: any): string => text(v && typeof v === 'object' && !Array.isArray(v) ? v.name : v).split(/[:(]| - /)[0].replace(/"/g, '').trim();

export function newsTopics(dna: any, followed: string[] = []): Topic[] {
  const company = nameOf(dna?.company_name);
  if (!company || dna.is_template || company === 'Sentinel Systems') return [];
  const field = wordsOf(text(dna.industry).split(/[,;/]/)[0]).slice(0, 3).join(' ');
  const about = (name: string) => (/\s/.test(name) || !field ? `"${name}"` : `"${name}" ${field}`);
  const out: Topic[] = [{ search: about(company), label: company, why: 'your company' }];
  const rivals = Array.isArray(dna.competitors) ? dna.competitors : [];
  rivals.slice(0, 6).forEach((c: any) => { const name = nameOf(c); if (name.length > 2 && name.length <= 60) out.push({ search: about(name), label: name, why: 'a competitor' }); });
  if (field) out.push({ search: field, label: field, why: 'your industry' });
  const have = new Set(followed.map((f) => f.toLowerCase()));
  return out.filter((t, i) => !have.has(t.search.toLowerCase()) && t.search.length <= 120 && out.findIndex((o) => o.search.toLowerCase() === t.search.toLowerCase()) === i);
}
