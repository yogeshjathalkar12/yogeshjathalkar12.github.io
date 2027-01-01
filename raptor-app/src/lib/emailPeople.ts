// lib/emailPeople.ts
// One list of everybody you can email: the CRM and the people who are only on the email list, each person once. Pure: no network.
// The groups are the gaps ("never emailed", "no reply"...) a campaign can be started from. People may be in several groups.

export interface History { sent?: string | null; replied?: string | null; blocked?: string | null }
export interface EmailOnlyRow { email: string; first_name?: string | null; last_name?: string | null; company?: string | null; city?: string | null; tags?: string[] | null }
export interface Person {
  key: string; email: string; name: string; first_name: string; last_name: string; company: string; city: string; tags: string[];
  inCrm: boolean; contactId: string | null; category_id: string | null; owner: string | null; stages: string[]; next: string | null;
  sent: string | null; replied: string | null; blocked: '' | 'stopped' | 'bounced' | 'address' | 'waiting';
}

export const cleanEmail = (value?: string | null) => String(value || '').trim().toLowerCase();
export const goodEmail = (value: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(value) && value.length <= 254;
export const BLOCKED_WORDS: Record<string, string> = {
  stopped: 'Asked not to be emailed', bounced: 'The address does not work', address: 'Not a valid address', waiting: 'Asked to be contacted later',
};
const later = (a?: string | null, b?: string | null) => (!a ? b || null : !b ? a : Date.parse(a) >= Date.parse(b) ? a : b);

/** Two sources of what was sent (the cloud, and on the PC app its own list) as one: the latest date wins, and a stop anywhere is a stop. */
export function joinHistory(...sources: Record<string, History>[]): Record<string, History> {
  const out: Record<string, History> = {};
  for (const source of sources) {
    for (const [email, h] of Object.entries(source)) {
      const now = out[email] || {};
      const blocked = [now.blocked, h.blocked].includes('stopped') ? 'stopped' : now.blocked || h.blocked || null;
      out[email] = { sent: later(now.sent, h.sent), replied: later(now.replied, h.replied), blocked };
    }
  }
  return out;
}

/** `today` is a date like 2027-01-02: a contact with a later "contact again on" date is left alone until then. */
export function joinPeople(contacts: any[], deals: { contact_id: string | null; stage: string }[], openStages: string[], emailOnly: EmailOnlyRow[],
  history: Record<string, History>, today: string): Person[] {
  const open = new Set(openStages);
  const stagesOf: Record<string, Set<string>> = {};
  for (const d of deals) if (d.contact_id && open.has(d.stage)) (stagesOf[d.contact_id] ||= new Set()).add(d.stage);
  const out: Person[] = [];
  const byEmail = new Map<string, Person>();
  const finish = (p: Person) => {
    const h = history[p.email] || {};
    p.sent = h.sent || null;
    p.replied = h.replied || null;
    p.blocked = !p.email ? '' : !goodEmail(p.email) ? 'address' : (h.blocked as Person['blocked']) || (p.next && p.next.slice(0, 10) > today ? 'waiting' : '');
  };
  for (const c of contacts) {
    const email = cleanEmail(c.email);
    const twin = email ? byEmail.get(email) : undefined;
    const stages = [...(stagesOf[c.id] || [])];
    if (twin) {                                              // the same address on two contacts is one person to email
      twin.tags = [...new Set([...twin.tags, ...(c.tags || [])])];
      twin.stages = [...new Set([...twin.stages, ...stages])];
      twin.next = later(twin.next, c.next_contact_on);
      continue;
    }
    const words = String(c.name || '').trim().split(/\s+/).filter(Boolean);
    const p: Person = {
      key: email || `id:${c.id}`, email, name: c.name || email, first_name: c.first_name || words[0] || '', last_name: c.last_name || words.slice(1).join(' '),
      company: c.companies?.name || '', city: c.companies?.city || '', tags: c.tags || [], inCrm: true, contactId: c.id, category_id: c.category_id || null,
      owner: c.assignee_id || c.created_by || null, stages, next: c.next_contact_on || null, sent: null, replied: null, blocked: '',
    };
    out.push(p);
    if (email) byEmail.set(email, p);
  }
  for (const r of emailOnly) {
    const email = cleanEmail(r.email);
    if (!email || byEmail.has(email)) continue;              // already here through the CRM
    const first = r.first_name || '', last = r.last_name || '';
    const p: Person = {
      key: email, email, name: `${first} ${last}`.trim() || email, first_name: first, last_name: last, company: r.company || '', city: '', tags: (r.tags || []).filter((t) => !isPick(t)),
      inCrm: false, contactId: null, category_id: null, owner: null, stages: [], next: null, sent: null, replied: null, blocked: '',
    };
    out.push(p);
    byEmail.set(email, p);
  }
  out.forEach(finish);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export type GroupKey = 'can' | 'never' | 'noreply' | 'quiet' | 'deal' | 'blocked' | 'noemail';
export interface Group { key: GroupKey; label: string; hint: string; campaign: boolean }
export const groups = (days: number): Group[] => [
  { key: 'can', label: 'Can be emailed', hint: 'Everybody with a working address', campaign: true },
  { key: 'never', label: 'Never emailed', hint: 'No email from anyone in your company yet', campaign: true },
  { key: 'noreply', label: 'Emailed, no reply', hint: 'Got at least one email and never answered', campaign: true },
  { key: 'quiet', label: `Quiet for ${days}+ days`, hint: 'You were in touch, but not lately', campaign: true },
  { key: 'deal', label: 'Open deal, no recent email', hint: `A deal is open and no email went out in ${days} days`, campaign: true },
  { key: 'noemail', label: 'No email address', hint: 'In your CRM without an address', campaign: false },
  { key: 'blocked', label: 'Left out', hint: 'Asked to stop, bounced, or asked for later', campaign: false },
];

export function inGroup(p: Person, key: GroupKey, days: number, now: number): boolean {
  if (key === 'noemail') return !p.email;
  if (!p.email) return false;
  if (key === 'blocked') return !!p.blocked;
  if (p.blocked) return false;
  const old = (when: string | null) => !when || now - Date.parse(when) >= days * 86400000;
  switch (key) {
    case 'can': return true;
    case 'never': return !p.sent && !p.replied;
    case 'noreply': return !!p.sent && !p.replied;
    case 'quiet': return !!(p.sent || p.replied) && old(p.sent) && old(p.replied);
    case 'deal': return p.stages.length > 0 && old(p.sent);
    default: return false;
  }
}

export interface Filters { where: 'all' | 'crm' | 'only'; tag: string; category: string; stage: string; owner: string; city: string; words: string }
export const NO_FILTERS: Filters = { where: 'all', tag: '', category: '', stage: '', owner: '', city: '', words: '' };
export function matches(p: Person, f: Filters): boolean {
  if (f.where !== 'all' && p.inCrm !== (f.where === 'crm')) return false;
  if (f.tag && !p.tags.includes(f.tag)) return false;
  if (f.category && (p.category_id || 'none') !== f.category) return false;
  if (f.stage && !p.stages.includes(f.stage)) return false;
  if (f.owner && p.owner !== f.owner) return false;
  if (f.city && p.city.toLowerCase() !== f.city.toLowerCase()) return false;
  const words = f.words.trim().toLowerCase();
  return !words || `${p.name} ${p.email} ${p.company} ${p.city} ${p.tags.join(' ')}`.toLowerCase().includes(words);
}
/** What can be chosen in a filter: every value that occurs, most used first. */
export function values(people: Person[], of: (p: Person) => string | string[] | null): string[] {
  const n: Record<string, number> = {};
  for (const p of people) for (const v of [of(p)].flat()) if (v) n[v] = (n[v] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}

// The people chosen for one campaign carry a tag of their own on the email list, which the campaign then sends to.
const PICK = 'People: ';
export const isPick = (tag: string) => tag.startsWith(PICK);
export function pickTag(label: string, now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${PICK}${label.slice(0, 40)}, ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
}

/** Pasted people: one a line, as "name, email, company" in any order, "Name <email>", or just the address. */
export function readPasted(text: string): { people: EmailOnlyRow[]; bad: string[] } {
  const people = new Map<string, EmailOnlyRow>();
  const bad: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw) continue;
    const addresses = raw.match(/[^\s,;<>"()]+@[^\s,;<>"()]+/g) || [];
    const usable = addresses.map((a) => cleanEmail(a).replace(/[.]+$/, '')).filter(goodEmail);
    if (usable.length === 0) { if (!/\be-?mail\b/i.test(raw)) bad.push(raw.slice(0, 80)); continue; }       // a heading line is not a mistake
    if (usable.length > 1) { usable.forEach((email) => people.has(email) || people.set(email, { email })); continue; }
    const rest = raw.split(/[,;\t<>]/).map((x) => x.replace(/^["'\s]+|["'\s]+$/g, '')).filter((x) => x && !x.includes('@'));
    const words = (rest[0] || '').split(/\s+/).filter(Boolean);
    if (!people.has(usable[0])) people.set(usable[0], { email: usable[0], first_name: words[0] || '', last_name: words.slice(1).join(' '), company: rest[1] || '' });
  }
  return { people: [...people.values()], bad };
}
