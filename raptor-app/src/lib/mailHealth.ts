// Which company's mailbox or domain is about to get into trouble, for Shoonya's private page (database: db/migrations/2027-01-04_a_mail_health.sql).
// Every warning names the number behind it. Below MIN_EMAILS nothing is said about a rate: one bounce out of four emails means nothing.

export const MAIL_HEALTH_SQL = '2027-01-04_a_mail_health.sql';
export const MIN_EMAILS = 20;
/** Share of emails, in percent. Google and Yahoo ask senders to keep complaints under 0.3%; 2% and 5% bounces are what providers are known to look at. */
export const LIMITS = { bounceWatch: 2, bounceAct: 5, complaintAct: 0.3, optOutWatch: 2, perMailboxADay: 50, freeMailADay: 20, jump: 3, silent: 150 };

export type Check = 'pass' | 'warn' | 'fail' | null;
export interface MailHealth {
  id: string; name: string; sent_7: number; bounced_7: number; most_in_a_day: number; sent_30: number; bounced_30: number; answered_30: number; sent_3_weeks_before: number;
  opted_out_30: number; complaints_7: number; complaints_30: number; mailboxes: number; daily_limit: number | null; free_mail: boolean | null; paused: string[];
  mx: Check; spf: Check; dkim: Check; dmarc: Check; listed: boolean | null; checked_at: string | null; counted: boolean; warned_at: string | null; warnings: number;
}
export type Level = 'act' | 'watch' | 'fine' | 'unknown';
/** `why` is for us, `tell` and `fix` are the words for the company. */
export interface Reason { level: 'act' | 'watch'; why: string; tell: string; fix: string }

const share = (part: number, of: number) => (of ? (100 * part) / of : 0);
const pct = (v: number) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)}%`;

const PAUSED: Record<string, Reason> = {
  blocked: { level: 'act', why: 'Their provider blocked the mailbox', tell: 'Your email provider has stopped your mailbox from sending.', fix: 'Sign in to your mailbox on the web and read what the provider says before you resume sending in Raptor.' },
  bounces: { level: 'act', why: 'Raptor stopped sending: too many bounces', tell: 'Raptor stopped sending because too many of your emails came back.', fix: 'Check where the addresses came from and remove the bad ones before you resume sending.' },
  sign_in: { level: 'watch', why: 'Raptor cannot sign in to the mailbox', tell: 'Raptor cannot sign in to your mailbox, so nothing is being sent.', fix: 'Connect your mailbox again in Email. Usually the app password has changed.' },
  other: { level: 'watch', why: 'Sending is paused', tell: 'Sending from your mailbox is paused.', fix: 'Open Email to see why.' },
};

/** What is wrong or going wrong, worst first. */
export function reasons(h: MailHealth): Reason[] {
  const out: Reason[] = [];
  const add = (level: 'act' | 'watch', why: string, tell: string, fix: string) => out.push({ level, why, tell, fix });
  if (h.listed) add('act', 'Domain is on a blocklist', 'Your domain is on a public blocklist (Spamhaus), so many of your emails will not arrive.', 'Stop sending for now, and ask for removal at check.spamhaus.org after the cause is fixed.');
  h.paused.forEach((p) => out.push(PAUSED[p] || PAUSED.other));

  const week = h.sent_7 >= MIN_EMAILS;
  const [sent, bounced, when] = week ? [h.sent_7, h.bounced_7, '7 days'] : [h.sent_30, h.bounced_30, '30 days'];
  const rate = share(bounced, sent);
  if (sent >= MIN_EMAILS && bounced >= 2 && rate >= LIMITS.bounceWatch) {
    add(rate >= LIMITS.bounceAct && bounced >= 3 ? 'act' : 'watch', `${pct(rate)} bounced (${bounced} of ${sent}, ${when})`,
      `${bounced} of your last ${sent} emails came back because the address does not exist.`, 'Check where the addresses came from. Email only people whose address you are sure of.');
  }
  if (h.complaints_30 > 0) {
    const c = share(h.complaints_30, h.sent_30); const people = h.complaints_30 === 1 ? '1 person' : `${h.complaints_30} people`;
    add(h.complaints_30 >= 2 && c >= LIMITS.complaintAct ? 'act' : 'watch', `${people} marked an email as spam (30 days)`, `${people} marked your email as spam in the last 30 days.`,
      'Write to fewer, better chosen people and say in the first line why you write to them.');
  }
  const no = share(h.opted_out_30, h.sent_30);
  if (h.sent_30 >= MIN_EMAILS && h.opted_out_30 >= 3 && no >= LIMITS.optOutWatch) {
    add('watch', `${pct(no)} asked not to be emailed (${h.opted_out_30} of ${h.sent_30})`, `${h.opted_out_30} people asked you to stop emailing them in the last 30 days.`, 'That usually means the emails reach people they do not fit. Choose a narrower group.');
  }
  const boxes = Math.max(1, h.mailboxes);
  if (h.most_in_a_day > LIMITS.perMailboxADay * boxes) {
    add('watch', `${h.most_in_a_day} emails in one day from ${boxes === 1 ? 'one mailbox' : `${boxes} mailboxes`}`, `You sent ${h.most_in_a_day} emails in one day.`, `Stay under about ${LIMITS.perMailboxADay} a day per mailbox: mail providers block mailboxes that send much more.`);
  } else if (h.free_mail && h.most_in_a_day > LIMITS.freeMailADay) {
    add('watch', `${h.most_in_a_day} in one day from a free address`, `You sent ${h.most_in_a_day} emails in one day from a free address.`, 'Free addresses are blocked sooner. An address on your own domain works better.');
  }
  const usual = h.sent_3_weeks_before / 3;
  if (h.sent_7 >= 60 && usual > 0 && h.sent_7 >= LIMITS.jump * usual) {
    add('watch', `Sudden jump: ${h.sent_7} emails this week, about ${Math.round(usual)} a week before`, `You sent ${h.sent_7} emails this week, up from about ${Math.round(usual)} a week.`, 'Raise the number slowly. A sudden jump looks like a hacked mailbox to a mail provider.');
  }
  const broken = ([['mx', 'MX'], ['spf', 'SPF'], ['dkim', 'DKIM'], ['dmarc', 'DMARC']] as const).filter(([k]) => h[k] === 'fail' || h[k] === 'warn');
  if (broken.length) {
    const names = broken.map(([, n]) => n).join(', ');
    add(h.sent_30 >= MIN_EMAILS && broken.some(([k]) => (k === 'spf' || k === 'mx') && h[k] === 'fail') ? 'act' : 'watch', `Domain set-up: ${names}`,
      `Your domain's set-up is not complete (${names}), so mail can land in spam.`, 'Open Email: the domain check there shows the exact record to add.');
  }
  if (h.counted && h.sent_30 >= LIMITS.silent && !h.answered_30) {
    add('watch', `No reply to ${h.sent_30} emails`, `None of your last ${h.sent_30} emails got a reply.`, 'They may be landing in spam. Send one to an address of your own and see where it arrives.');
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'act' ? -1 : 1));
}

export function levelOf(h: MailHealth, why = reasons(h)): Level {
  if (why.length) return why[0].level;
  return h.sent_30 || h.checked_at ? 'fine' : 'unknown';
}

const RANK: Record<Level, number> = { act: 0, watch: 1, fine: 2, unknown: 3 };
export interface Row { h: MailHealth; level: Level; why: Reason[] }
/** Worst first; the same level: more reasons, then more emails. */
export function worstFirst(list: MailHealth[]): Row[] {
  return list.map((h) => { const why = reasons(h); return { h, why, level: levelOf(h, why) }; })
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.why.length - a.why.length || b.h.sent_30 - a.h.sent_30 || a.h.name.localeCompare(b.h.name));
}

/** Shoonya stopped their email (db/migrations/2027-01-06_b_stop_sending.sql); `since` is empty when it runs again. */
export interface Stop { since: string | null; reason: string | null; times: number; last_end: string | null }
export type Stops = Record<string, Stop>;

/** The words a company reads when its email is stopped; the person at Shoonya reads and changes them first. */
export function draftStop(why: Reason[]): string {
  const lines = why.slice(0, 3).map((r) => `${r.tell} ${r.fix}`);
  return `We have stopped email from your Raptor account, so that your mailbox and domain are not blocked.\n\n${lines.length ? `${lines.join('\n\n')}\n\n` : ''}Nothing is deleted. Write to service.raptor@shoonyaorigins.com when this is fixed and we switch it back on.`;
}

/** A ready-written notice; the person at Shoonya reads and changes it before it goes. */
export function draftWarning(why: Reason[]): { title: string; body: string } {
  const act = why.some((r) => r.level === 'act');
  const lines = why.slice(0, 4).map((r) => `${r.tell} ${r.fix}`);
  return { title: act ? 'Your email sending needs attention now' : 'A few things to check in your email sending', body: `${lines.join('\n\n')}\n\nNeed help? Write to service.raptor@shoonyaorigins.com.` };
}
