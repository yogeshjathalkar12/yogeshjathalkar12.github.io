// lib/waChat.ts
// What the WhatsApp inbox shows (web, PC and, as a generated copy, the phone app). db/migrations/2026-12-31_b_whatsapp_daily.sql.
import { dayOf, howLong } from './contactToday.ts';

export interface Chat {
  id: string; account_id: string; contact_phone: string; crm_contact_id: string | null; status: string; assigned_agent_id: string | null; last_message_at: string; last_message_preview: string | null;
  unread_count: number; wa_name?: string | null; last_inbound_at?: string | null; waiting_since?: string | null; task_id?: string | null; contacts?: { id: string; name: string | null } | null;
}
export interface ChatMessage {
  id: string; direction: string; event_type: string; body_text: string | null; created_at: string; provider_message_id?: string | null; message_type?: string | null; sent_by?: string | null;
  media?: { id?: string; mime?: string; name?: string; voice?: boolean; path?: string } | null;
}
export const CHAT_COLUMNS = 'id, account_id, contact_phone, crm_contact_id, status, assigned_agent_id, last_message_at, last_message_preview, unread_count, wa_name, last_inbound_at, waiting_since, task_id, contacts(id, name)';
export type Folder = 'waiting' | 'mine' | 'open' | 'done';
export const FOLDERS: [Folder, string][] = [['waiting', 'Waiting'], ['mine', 'Mine'], ['open', 'All open'], ['done', 'Done']];

export const chatName = (c: Pick<Chat, 'contacts' | 'wa_name' | 'contact_phone'>) => c.contacts?.name || c.wa_name || (/^\d/.test(c.contact_phone) ? `+${c.contact_phone}` : 'WhatsApp user');
export const inFolder = (c: Chat, folder: Folder, me: string) => (folder === 'done' ? c.status === 'resolved' : c.status !== 'resolved' && (folder === 'open' || (folder === 'waiting' ? c.status === 'waiting' : c.assigned_agent_id === me)));
/** Longest wait first in Waiting, newest first elsewhere. */
export function sortChats(list: Chat[], folder: Folder): Chat[] {
  return [...list].sort((a, b) => (folder === 'waiting' ? (a.waiting_since || a.last_message_at).localeCompare(b.waiting_since || b.last_message_at) : b.last_message_at.localeCompare(a.last_message_at)));
}
export const matchesChat = (c: Chat, words: string) => { const w = words.trim().toLowerCase(); return !w || chatName(c).toLowerCase().includes(w) || (/\d{3}/.test(w) && c.contact_phone.includes(w.replace(/\D/g, '').replace(/^0+/, ''))) || (c.last_message_preview || '').toLowerCase().includes(w); };

/** { text, tone } for the state of a chat. */
export function chatState(c: Chat, now = new Date()): { text: string; tone: 'bad' | 'warn' | 'good' | '' } {
  if (c.status === 'waiting') {
    const since = c.waiting_since || c.last_message_at;
    const long = howLong(since, now);
    return { text: long === 'just now' ? 'New' : `Waiting ${long}`, tone: now.getTime() - new Date(since).getTime() > 3600000 ? 'bad' : 'warn' };
  }
  if (c.status === 'resolved') return { text: 'Done', tone: 'good' };
  return { text: c.status === 'bot' ? 'Answered automatically' : 'Answered', tone: '' };
}

/** WhatsApp's rule: your own words only within 24 hours of their last message, afterwards an approved template. null = not known. */
export function windowLeft(c: Pick<Chat, 'last_inbound_at'>, now = new Date()): { open: boolean; text: string } | null {
  if (!c.last_inbound_at) return null;
  const left = 86400000 - (now.getTime() - new Date(c.last_inbound_at).getTime());
  if (left <= 0) return { open: false, text: 'They last wrote more than 24 hours ago. WhatsApp now only allows an approved template.' };
  const hours = Math.floor(left / 3600000);
  return { open: true, text: hours >= 6 ? '' : hours >= 1 ? `You can write freely for another ${hours} h.` : 'You can write freely for less than an hour.' };
}

const KINDS: Record<string, string> = { image: 'Photo', video: 'Video', audio: 'Voice note', document: 'Document', sticker: 'Sticker', location: 'Location', contacts: 'Contact card', reaction: 'Reaction', unsupported: 'A message WhatsApp does not pass on' };
export const kindOf = (m: ChatMessage) => (m.message_type === 'audio' && !m.media?.voice ? 'Audio' : KINDS[m.message_type || ''] || '');
/** The place a location message points to, as a map link; '' when it has no coordinates. */
export function mapLink(m: ChatMessage): string {
  const at = m.message_type === 'location' && /(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(m.body_text || '');
  return at ? `https://www.google.com/maps/search/?api=1&query=${at[1]},${at[2]}` : '';
}
export interface Line { message: ChatMessage; day: string | null; status: '' | 'Sent' | 'Delivered' | 'Read' | 'Not delivered' }
const RANK: Record<string, number> = { delivered: 1, read: 2, failed: 3 };
/** The conversation as it is read: messages only, each with how far it got, and the day where a new one starts. */
export function thread(events: ChatMessage[], now = new Date()): Line[] {
  const got = new Map<string, number>();
  for (const e of events) if (e.provider_message_id && RANK[e.event_type]) got.set(e.provider_message_id, Math.max(got.get(e.provider_message_id) || 0, RANK[e.event_type]));
  let last = '';
  const seen = new Set<string>();
  return events.filter((e) => ['sent', 'sent_app', 'received'].includes(e.event_type) && !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)).map((message) => {
      const d = dayOf(message.created_at);
      const day = d === last ? null : d === dayOf(now) ? 'Today' : new Date(message.created_at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
      last = d;
      const rank = got.get(message.provider_message_id || '') || 0;
      return { message, day, status: message.direction === 'inbound' ? '' : (['Sent', 'Delivered', 'Read', 'Not delivered'] as const)[rank] };
    });
}

export interface Suggestion { summary: string; reply: string; next_step: string; due: string | null; by: string; note?: string }
/** A calendar day (2027-01-08) as a task's due time: 10:00 here, or in an hour when that has passed. */
export function dueAt(day: string | null, now = new Date()): string {
  const d = day ? new Date(`${day}T10:00:00`) : new Date(now);
  if (Number.isNaN(d.getTime()) || d <= now) return new Date(now.getTime() + 3600000).toISOString();
  return d.toISOString();
}

/** One request to Raptor's server about a chat. Throws with a sentence a person can read. */
export async function waRequest(db: any, base: string, path: string, body?: unknown): Promise<any> {
  const { data } = await db.auth.getSession();
  if (!data?.session) throw new Error('Sign in again first.');
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch {
    throw new Error('No connection. Try again.');
  }
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof answer.detail === 'string' ? answer.detail : 'That did not work. Try again.');
  return answer;
}
