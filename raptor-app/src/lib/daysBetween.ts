// "After how many days may the same person be emailed again?" (db/migrations/2027-01-01_a_email_days_between.sql; the server keeps to it in
// websites-api raptor/email/contact_rules.py). Every campaign, sequence and trigger can have its own number; empty = the mailbox's number.

export const MAX_DAYS = 365;
export const QUICK_DAYS = [7, 15, 30, 60];
export type FlowKind = 'campaign' | 'sequence' | 'trigger';

// Events that are something the person did just now: their email is an answer, so it does not wait unless days are chosen. Same list as the server.
export const PERSON_CAUSED = ['signup', 'purchase', 'cart_abandoned', 'replied', 'meeting_booked', 'form_submitted'];

/** The number in a box, or null when it is not one (empty, a word, below 0). */
export function cleanDays(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? Math.min(MAX_DAYS, n) : null;
}

/** False until the database has the columns: then no screen shows or saves any of this. */
export const daysReady = (account: any): boolean => !!account && typeof account.days_between === 'number';

/** What counts when nothing was chosen for this one. */
export function usualDays(account: any, kind: FlowKind, eventKey = ''): number {
  if (kind === 'trigger' && PERSON_CAUSED.includes(eventKey.trim().toLowerCase())) return 0;
  return daysReady(account) ? account.days_between : 0;
}

/** The part to add to a new row: nothing at all before the database is ready, null (= the usual number) when nobody chose. */
export function daysColumn(account: any, chosen: string | null): { days_between?: number | null } {
  return daysReady(account) ? { days_between: chosen === null ? null : cleanDays(chosen) } : {};
}

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function explainDays(kind: FlowKind, days: number | null): string {
  if (days === null) return 'Type a number of days, or 0 for no wait.';
  if (days === 0) return kind === 'trigger' ? 'The email goes out even if you emailed the person today.' : `Everyone gets this ${kind}, even if you emailed them today.`;
  const start = `If something else of yours emailed a person in the last ${plural(days)}, this ${kind} waits for them`;
  if (kind === 'trigger') return `${start}. If its turn has not come within 3 days, that email is dropped, because its moment has passed.`;
  return `${start} and goes out once the days are over.${kind === 'sequence' ? ' The waits between its own emails stay as you set them.' : ''}`;
}

/** Recipients of a campaign who are waiting for their days to be over. */
export function waitingCount(recipients: any[] | null | undefined, now = Date.now()): number {
  return (recipients || []).filter((r) => r.status === 'pending' && r.wait_until && Date.parse(r.wait_until) > now).length;
}
