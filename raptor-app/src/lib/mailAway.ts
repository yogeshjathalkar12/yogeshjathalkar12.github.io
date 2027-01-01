// "Keep my email going when my PC is off" (db/migrations/2027-01-08_a_mail_when_pc_off.sql, websites-api raptor/email/away.py). The words, in one place for both apps.

export interface MailAway { on: boolean; address: string | null; saved: boolean; pc_seen_at: string | null; read_at: string | null; problem: string | null; waiting: number; sent: number }

const AWAY_AFTER_MS = 15 * 60 * 1000;

/** The exact words the person agrees to. */
export const AWAY_TERMS = [
  'When your PC has been off for 15 minutes, Raptor’s server signs in to your mailbox. It reads new mail to see who answered, asked you to stop or is out of office. It does not store the answers.',
  'Then it sends your waiting emails, within the same hours, daily limit and do-not-email list.',
  'For this your waiting emails are kept online until they are sent, and the server uses the mailbox password that is already saved, encrypted, on your account.',
];
export const AWAY_LIMITS = 'These wait for your PC: emails with files, new emails the AI has to write, suggested answers, and mailboxes connected with the Google or Microsoft sign-in button.';

/** One line about how it is going, or nothing when it is off. */
export function awayLine(s: MailAway, sends: boolean, now = Date.now()): string {
  if (!s.on) return '';
  if (s.problem) return s.problem;
  const off = !s.pc_seen_at || now - new Date(s.pc_seen_at).getTime() > AWAY_AFTER_MS;
  const parts = [off ? 'Your PC is off, so our server has taken over.' : 'Your PC is on and does the work. Our server takes over 15 minutes after it goes off.'];
  if (s.waiting) parts.push(`${s.waiting} ${s.waiting === 1 ? 'email is' : 'emails are'} kept ready online.`);
  if (s.sent) parts.push(`${s.sent} sent while your PC was off in the last 7 days.`);
  if (!sends) parts.push('For now our server can only read answers. Sending waits for your PC.');
  return parts.join(' ');
}

/** May it be switched on, and if not, why? */
export function awayBlocked(s: MailAway): string {
  return s.on || s.saved ? '' : 'Connect your mailbox with an app password in the PC app (Email > Mailbox) first.';
}
