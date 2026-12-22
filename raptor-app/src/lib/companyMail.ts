// The company mail inbox (db/migrations/2026-12-23_company_mail.sql): every email the company sends through Raptor, with who sent it, whether it was opened (and how often),
// answered or bounced. What the screen asks of the database, and the small rules it shares. Reads follow the database's own rules for who may see what; nothing here widens them.
import { supabase } from './supabaseClient';
import { isNotInstalled } from './dbMissing';
import type { DirectoryEntry } from './team';

export const MAIL_SQL = '2026-12-23_company_mail.sql';

export interface MailRow {
  id: string; created_by: string | null; source: 'desktop' | 'server'; from_email: string; to_email: string; company_name: string; contact_id: string | null;
  subject: string; body: string; flow: string; flow_label: string; sent_at: string; status: 'sent' | 'bounced'; replied_at: string | null; bounced_at: string | null;
  tracking: boolean; opens: number; early_opens: number; first_opened_at: string | null; last_opened_at: string | null; labels: string[]; starred: boolean;
}
export interface MailEvent { id: number; at: string; via: 'direct' | 'proxy' | 'early' }
export interface MailSettings { enabled: boolean; track_opens: boolean }
export interface MailStats {
  sent: number; tracked: number; opened: number; not_opened: number; untracked: number; replied: number; bounced: number; opens_total: number;
  by_sender: Array<{ user_id: string | null; sent: number; opened: number; replied: number }>;
}

export type Folder = 'all' | 'opened' | 'not_opened' | 'replied' | 'bounced' | 'starred' | 'untracked';
export const FOLDERS: Array<[Folder, string]> = [['all', 'All sent'], ['opened', 'Opened'], ['not_opened', 'Not opened'], ['replied', 'Replied'], ['bounced', 'Bounced'], ['starred', 'Starred'], ['untracked', 'Not tracked']];
export const PERIODS: Array<[number, string]> = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last year']];
export const FLOW_NAMES: Record<string, string> = {
  autopilot: 'Autopilot', campaign: 'Campaign', sequence: 'Sequence', trigger: 'Trigger', followup: 'Follow-up', reply: 'Reply', manual: 'Written by hand', web: 'Web app',
};
export const PAGE = 50;
export const MAX_LABELS = 10;
export const MAX_LABEL_LENGTH = 30;

export interface MailQuery { days: number; folder: Folder; senders: string[] | null; flow: string; label: string; search: string; limit: number }
export const DEFAULT_QUERY: MailQuery = { days: 30, folder: 'all', senders: null, flow: '', label: '', search: '', limit: PAGE };

// ---- pure rules --------------------------------------------------------------------------------------------------------------------------------

/** What to say about opens. An open is an estimate (mail apps may load pictures ahead of time, or block them): the words never claim more. */
export function opensText(m: Pick<MailRow, 'tracking' | 'opens' | 'early_opens'>): { text: string; tone: 'good' | 'dim' | 'warn' } {
  if (!m.tracking) return { text: 'Not tracked', tone: 'dim' };
  if (m.opens > 0) return { text: m.opens === 1 ? 'Opened' : `Opened ${m.opens}×`, tone: 'good' };
  if (m.early_opens > 0) return { text: 'Loaded automatically only', tone: 'warn' };
  return { text: 'Not opened', tone: 'dim' };
}

export const flowName = (m: Pick<MailRow, 'flow' | 'flow_label'>): string => {
  const base = FLOW_NAMES[m.flow] || m.flow || 'Mail';
  return m.flow_label ? `${base}: ${m.flow_label}` : base;
};

/** The start of a message, on one line, for the list. */
export function snippet(body: string, length = 110): string {
  const flat = String(body || '').replace(/\s+/g, ' ').trim();
  return flat.length > length ? `${flat.slice(0, length - 1).trimEnd()}…` : flat;
}

/** A search phrase made safe to put inside a PostgREST `or(...)` filter (quotes and the characters that end a value are removed). */
export function searchTerm(text: string): string {
  return String(text || '').replace(/[%_\\"(),*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** One person's team: them and everyone who reports to them, however deep. */
export function teamIds(entries: DirectoryEntry[], managerId: string): string[] {
  const out = new Set([managerId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of entries) {
      if (e.manager_id && out.has(e.manager_id) && !out.has(e.user_id)) { out.add(e.user_id); grew = true; }
    }
  }
  return [...out];
}

/** The people who manage somebody: the "teams" of the organization. */
export function managersOf(entries: DirectoryEntry[]): DirectoryEntry[] {
  const ids = new Set(entries.map((e) => e.manager_id).filter(Boolean) as string[]);
  return entries.filter((e) => ids.has(e.user_id));
}

/** Labels a person typed, made fit for the database: trimmed, lower-case, no duplicates, at most MAX_LABELS of MAX_LABEL_LENGTH characters. */
export function cleanLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const label = String(raw || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, MAX_LABEL_LENGTH);
    if (label && !seen.has(label)) { seen.add(label); out.push(label); }
    if (out.length >= MAX_LABELS) break;
  }
  return out;
}

export const allLabels = (rows: MailRow[]): string[] => [...new Set(rows.flatMap((r) => r.labels || []))].sort();

/** The story of one mail, oldest first, from what the database holds. */
export function timeline(m: MailRow, events: MailEvent[]): Array<{ at: string; text: string; kind: 'sent' | 'open' | 'auto' | 'reply' | 'bounce' }> {
  const out: Array<{ at: string; text: string; kind: 'sent' | 'open' | 'auto' | 'reply' | 'bounce' }> = [{ at: m.sent_at, text: `Sent by ${flowName(m).toLowerCase()}`, kind: 'sent' }];
  for (const e of events) {
    out.push(e.via === 'early'
      ? { at: e.at, text: 'Picture loaded within a minute (probably automatic)', kind: 'auto' }
      : { at: e.at, text: e.via === 'proxy' ? 'Opened (through the mail app’s picture proxy, so the time may be earlier than the real reading)' : 'Opened', kind: 'open' });
  }
  if (m.replied_at) out.push({ at: m.replied_at, text: 'Replied', kind: 'reply' });
  if (m.bounced_at) out.push({ at: m.bounced_at, text: 'Bounced: the address did not accept it', kind: 'bounce' });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Adds the filters of a query to a database query builder (anything with the usual chain). Exported so it can be tested without a database. */
export function applyQuery<T extends Record<string, any>>(builder: T, q: MailQuery, now = Date.now()): T {
  let b: any = builder.gte('sent_at', new Date(now - q.days * 86400000).toISOString());
  switch (q.folder) {
    case 'opened': b = b.eq('tracking', true).gt('opens', 0); break;
    case 'not_opened': b = b.eq('tracking', true).eq('opens', 0); break;
    case 'replied': b = b.not('replied_at', 'is', null); break;
    case 'bounced': b = b.not('bounced_at', 'is', null); break;
    case 'starred': b = b.eq('starred', true); break;
    case 'untracked': b = b.eq('tracking', false); break;
    default: break;
  }
  if (q.senders && q.senders.length) b = b.in('created_by', q.senders);
  if (q.flow) b = b.eq('flow', q.flow);
  if (q.label) b = b.contains('labels', [cleanLabels([q.label])[0] || '']);
  const term = searchTerm(q.search);
  if (term) b = b.or(['subject', 'to_email', 'company_name', 'body'].map((c) => `${c}.ilike."%${term}%"`).join(','));
  return b;
}

// ---- the database -----------------------------------------------------------------------------------------------------------------------------

export async function loadSettings(): Promise<{ installed: boolean; settings: MailSettings }> {
  const { data, error } = await supabase.from('company_mail_settings').select('enabled, track_opens').limit(1);
  if (error) {
    if (isNotInstalled(error)) return { installed: false, settings: { enabled: false, track_opens: false } };
    throw new Error(error.message);
  }
  const row = (data || [])[0] as MailSettings | undefined;
  return { installed: true, settings: { enabled: !!row?.enabled, track_opens: !!(row?.enabled && row?.track_opens) } };
}

export async function saveSettings(enabled: boolean, trackOpens: boolean): Promise<MailSettings> {
  const { data, error } = await supabase.rpc('company_mail_settings_save', { p_enabled: enabled, p_track_opens: trackOpens });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as MailSettings | null;
  return { enabled: !!row?.enabled, track_opens: !!(row?.enabled && row?.track_opens) };
}

export async function loadStats(days: number): Promise<MailStats | null> {
  const { data, error } = await supabase.rpc('company_mail_stats', { p_since: new Date(Date.now() - days * 86400000).toISOString() });
  if (error) {
    if (isNotInstalled(error)) return null;
    throw new Error(error.message);
  }
  return data as MailStats;
}

export async function loadMail(q: MailQuery): Promise<{ rows: MailRow[]; more: boolean }> {
  const { data, error } = await applyQuery(supabase.from('company_mail').select('*'), q).order('sent_at', { ascending: false }).limit(q.limit + 1);
  if (error) throw new Error(error.message);
  const rows = (data || []) as MailRow[];
  return { rows: rows.slice(0, q.limit), more: rows.length > q.limit };
}

export async function loadEvents(mailId: string): Promise<MailEvent[]> {
  const { data, error } = await supabase.from('company_mail_events').select('id, at, via').eq('mail_id', mailId).order('at', { ascending: true }).limit(300);
  if (error) throw new Error(error.message);
  return (data || []) as MailEvent[];
}

async function change(id: string, patch: Partial<Pick<MailRow, 'labels' | 'starred'>>): Promise<void> {
  const { data, error } = await supabase.from('company_mail').update(patch).eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('You may not change this mail.');
}
export const saveLabels = (id: string, labels: string[]) => change(id, { labels: cleanLabels(labels) });
export const saveStar = (id: string, starred: boolean) => change(id, { starred });
