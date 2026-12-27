// Shoonya's own page about how companies use Raptor (pages/shoonya/UsageDashboard.tsx; database: db/migrations/2026-12-28_b_usage_dashboard.sql).
// Companies only, people as counts. A rate is shown only with the number of emails behind it, and only from MIN_SENDS emails is anybody ranked.

export const MIN_SENDS = 30;
export const SQL_FILE = '2026-12-28_b_usage_dashboard.sql';

export interface Counts { sent: number; answered: number; bounced: number; opted_out: number; replies: number; meetings: number; calls: number; coached: number }
export interface Steps { profile: boolean; mailbox: boolean; prospects: boolean; email: boolean; reply: boolean; autopilot: boolean; ai_sdr: boolean }
export interface Company {
  id: string; name: string; plan: string; people: number; since: string; last_active: string | null; pcs: number; version: string | null; ai: string | null;
  reported: boolean; now: Counts | null; before: Counts | null; won: number; won_before: number; steps: Steps;
}
export interface Version { version: string; pcs: number; ai_ready: number; ai_error: number; macs: number }
export interface Dashboard { generated_at: string; days: number; companies: Company[]; versions: Version[]; per_day: { day: string; sent: number; companies: number }[] }

export const NONE: Counts = { sent: 0, answered: 0, bounced: 0, opted_out: 0, replies: 0, meetings: 0, calls: 0, coached: 0 };
export const nowOf = (c: Company) => c.now || NONE;
export const beforeOf = (c: Company) => c.before || NONE;

/** Answered of 100 sent, or null when there are too few to say. */
export const replyRate = (c: Counts) => (c.sent >= MIN_SENDS ? (100 * c.answered) / c.sent : null);
export const rateText = (c: Counts) => {
  const r = replyRate(c);
  return r === null ? (c.sent ? `${c.answered} of ${c.sent}` : '') : `${r.toFixed(1)}%`;
};

export type Trend = { way: 'up' | 'down' | 'same'; text: string } | null;
/** Against the period before. Nothing to compare with: null, never "+100%". */
export function trend(now: number, before: number): Trend {
  if (!before) return null;
  const p = Math.round((100 * (now - before)) / before);
  return Math.abs(p) < 5 ? { way: 'same', text: 'about the same' } : { way: p > 0 ? 'up' : 'down', text: `${p > 0 ? '+' : '−'}${Math.abs(p)}%` };
}

export type SortKey = 'rate' | 'sent' | 'meetings' | 'won' | 'calls' | 'active' | 'name';
const VALUE: Record<Exclude<SortKey, 'name' | 'rate'>, (c: Company) => number> = {
  sent: (c) => nowOf(c).sent, meetings: (c) => nowOf(c).meetings, won: (c) => c.won, calls: (c) => nowOf(c).calls, active: (c) => Date.parse(c.last_active || '') || 0,
};
/** Best first. By reply rate, companies with too few emails come after all ranked ones, most emails first. */
export function sorted(companies: Company[], key: SortKey): Company[] {
  const name = (a: Company, b: Company) => a.name.localeCompare(b.name);
  if (key === 'name') return [...companies].sort(name);
  if (key === 'rate') {
    return [...companies].sort((a, b) => {
      const x = replyRate(nowOf(a)); const y = replyRate(nowOf(b));
      if (x !== null && y !== null) return y - x || nowOf(b).sent - nowOf(a).sent;
      if (x !== null || y !== null) return x !== null ? -1 : 1;
      return nowOf(b).sent - nowOf(a).sent || name(a, b);
    });
  }
  return [...companies].sort((a, b) => VALUE[key](b) - VALUE[key](a) || name(a, b));
}

const daysAgo = (iso: string | null, now: number) => { const t = Date.parse(iso || ''); return t ? Math.floor((now - t) / 86400000) : null; };
export function agoText(iso: string | null, now = Date.now()): string {
  const d = daysAgo(iso, now);
  return d === null ? 'never' : d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}
const work = (c: Counts) => c.sent + c.replies + c.calls;

/** Companies that were at work and are not any more, worst first. */
export function goingQuiet(companies: Company[], now = Date.now()): { company: Company; why: string }[] {
  const out: { company: Company; why: string; lost: number }[] = [];
  companies.forEach((c) => {
    const was = work(beforeOf(c)); const is = work(nowOf(c));
    const away = daysAgo(c.last_active, now);
    if (was >= 10 && is <= was * 0.4) out.push({ company: c, lost: was - is, why: is ? `${is} emails, replies and calls, ${was} the period before` : `Nothing this period, ${was} emails, replies and calls the period before` });
    else if ((was + is > 0 || c.steps.email) && away !== null && away >= 14) out.push({ company: c, lost: is, why: `Last opened ${agoText(c.last_active, now)}` });
  });
  return out.sort((a, b) => b.lost - a.lost).map(({ company, why }) => ({ company, why }));
}

export const STEPS: { key: keyof Steps; label: string; stuck: string }[] = [
  { key: 'profile', label: 'Company profile', stuck: 'has no company profile yet' },
  { key: 'mailbox', label: 'Mailbox connected', stuck: 'has no mailbox connected yet' },
  { key: 'prospects', label: 'First prospects', stuck: 'has no prospects yet' },
  { key: 'email', label: 'First email sent', stuck: 'has not sent the first email yet' },
  { key: 'reply', label: 'First reply', stuck: 'has not had a reply yet' },
];

/** Companies that started and never got to their first email: the first step they miss. Newest first; three days' grace. */
export function stuck(companies: Company[], now = Date.now()): { company: Company; why: string }[] {
  return companies.filter((c) => !c.steps.email && c.people > 0 && (daysAgo(c.since, now) ?? 0) >= 3 && c.last_active !== null)
    .sort((a, b) => b.since.localeCompare(a.since))
    .map((c) => {
      if (!c.version) return { company: c, why: 'Has not opened the PC app' };
      if (!c.reported) return { company: c, why: `Unknown: their PC (${c.version}) does not send counts yet` };
      const step = STEPS.find((s) => !c.steps[s.key]) as (typeof STEPS)[number];
      return { company: c, why: step.stuck.charAt(0).toUpperCase() + step.stuck.slice(1) };
    });
}

export function totals(companies: Company[], days: number, now = Date.now()) {
  const add = (pick: (c: Company) => Counts) => companies.reduce((t, c) => { const k = pick(c); (Object.keys(t) as (keyof Counts)[]).forEach((f) => { t[f] += Number(k[f]) || 0; }); return t; }, { ...NONE });
  return {
    now: add(nowOf), before: add(beforeOf), companies: companies.length, people: companies.reduce((n, c) => n + c.people, 0),
    active: companies.filter((c) => { const d = daysAgo(c.last_active, now); return d !== null && d < days; }).length,
    won: companies.reduce((n, c) => n + c.won, 0), wonBefore: companies.reduce((n, c) => n + c.won_before, 0),
  };
}

const parts = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : [-1, 0, 0]);
export const newestFirst = (versions: Version[]) => [...versions].sort((a, b) => { const x = parts(a.version); const y = parts(b.version); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });

export const csv = (companies: Company[]) => {
  // a name that starts like a formula must stay words in a spreadsheet
  const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const rows = companies.map((c) => { const n = nowOf(c); return [c.name, c.plan, c.people, c.last_active?.slice(0, 10), c.version, n.sent, n.answered, n.replies, n.meetings, c.won, n.calls, n.coached, n.bounced, n.opted_out]; });
  return [['Company', 'Plan', 'People', 'Last active', 'Version', 'Emails sent', 'Of these answered', 'Replies', 'Meetings', 'Deals won', 'Calls', 'Calls coached', 'Bounced', 'Opted out'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
};
