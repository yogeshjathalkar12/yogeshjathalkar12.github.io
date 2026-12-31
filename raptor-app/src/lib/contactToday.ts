// lib/contactToday.ts
// "People to contact today": who is waiting for a WhatsApp answer, who you said you would speak to today, and who you have not spoken to for longer
// than their category allows ("customers every 14 days"). db/migrations/2026-12-31_b_whatsapp_daily.sql. The phone app uses a generated copy
// (scripts/port_phone_logic.mjs): change it here.

export interface DayContact {
  id: string; name: string | null; phone?: string | null; email?: string | null; category_id?: string | null; assignee_id?: string | null; created_by?: string | null;
  last_interaction_at?: string | null; next_contact_on?: string | null; contact_every?: number | null; companies?: { name: string | null } | null;
}
export interface DayChat { id: string; contact_phone: string; crm_contact_id: string | null; wa_name: string | null; last_message_preview: string | null; waiting_since: string | null; assigned_agent_id: string | null; task_id?: string | null }
export interface DayTask { id: string; contact_id: string | null; due_at: string | null; done_at?: string | null }
export interface Rhythm { id: string; name: string; tone?: string; every_days?: number | null }
export interface DayPerson { key: string; kind: 'reply' | 'date' | 'rhythm' | 'new'; contact: DayContact | null; chat: DayChat | null; name: string; why: string; every: number | null }

export const DAILY = 15;                       // people brought up by their rhythm on one day: a list nobody can finish is a list nobody opens
const DAY = 86400000;

/** The calendar day here, as the database writes it: 2026-12-31. */
export const dayOf = (d: Date | string) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const addDays = (now: Date, n: number) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12));
const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / DAY);

/** How often to speak to this person, in days, or null for "no reminder". Their own rhythm goes before their category's. */
export function everyOf(c: Pick<DayContact, 'contact_every' | 'category_id'>, rhythms: Rhythm[]): number | null {
  if (c.contact_every !== null && c.contact_every !== undefined) return c.contact_every || null;
  return rhythms.find((r) => r.id === c.category_id)?.every_days || null;
}

export function howLong(since: string | null | undefined, now: Date): string {
  const minutes = since ? Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60000)) : 0;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? '1 day' : `${days} days`;
}

const agoDays = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);

/** The day's list, most pressing first, and how many more there are behind the daily limit. */
export function peopleToday({ contacts, chats, tasks, rhythms, me }: { contacts: DayContact[]; chats: DayChat[]; tasks: DayTask[]; rhythms: Rhythm[]; me: string | null }, now = new Date(), limit = DAILY): { people: DayPerson[]; more: number } {
  const today = dayOf(now);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const mine = (c: DayContact) => !me || c.assignee_id === me || (!c.assignee_id && (!c.created_by || c.created_by === me));
  const taken = new Set<string>();
  const reply: DayPerson[] = [...chats].filter((v) => !me || !v.assigned_agent_id || v.assigned_agent_id === me)
    .sort((a, b) => (a.waiting_since || '').localeCompare(b.waiting_since || ''))
    .map((v) => {
      const contact = (v.crm_contact_id && byId.get(v.crm_contact_id)) || null;
      if (v.crm_contact_id) taken.add(v.crm_contact_id);
      const waits = howLong(v.waiting_since, now);
      return { key: `chat:${v.id}`, kind: 'reply', contact, chat: v, every: contact ? everyOf(contact, rhythms) : null,
        name: contact?.name || v.wa_name || `+${v.contact_phone}`, why: waits === 'just now' ? 'Wrote on WhatsApp just now' : `Waiting for your WhatsApp answer for ${waits}` };
    });
  // somebody with a task has a next step already; the task list shows them
  const hasTask = new Set(tasks.filter((t) => !t.done_at && t.contact_id && t.due_at).map((t) => t.contact_id!));
  const dated: (DayPerson & { sort: string })[] = [];
  const late: (DayPerson & { over: number })[] = [];
  const never: DayPerson[] = [];
  for (const c of byId.values()) {
    if (taken.has(c.id) || !mine(c)) continue;
    const every = everyOf(c, rhythms);
    const last = c.last_interaction_at ? dayOf(c.last_interaction_at) : null;
    const base = { key: `contact:${c.id}`, contact: c, chat: null, every, name: c.name || c.phone || c.email || 'No name' };
    if (c.next_contact_on && !(last && last >= c.next_contact_on)) {          // a date somebody chose; speaking to them uses it up
      if (c.next_contact_on > today) continue;
      const n = daysBetween(c.next_contact_on, today);
      dated.push({ ...base, kind: 'date', sort: c.next_contact_on, why: n === 0 ? 'You planned to speak today' : `You planned to speak ${agoDays(n)}` });
      continue;
    }
    if (!every || hasTask.has(c.id)) continue;
    const usual = every === 1 ? 'every day' : `every ${every} days`;
    if (!last) { never.push({ ...base, kind: 'new', why: 'No contact recorded yet' }); continue; }
    const quiet = daysBetween(last, today);
    if (quiet >= every) late.push({ ...base, kind: 'rhythm', over: quiet / every, why: `Last contact ${agoDays(quiet)}, usually ${usual}` });
  }
  dated.sort((a, b) => a.sort.localeCompare(b.sort) || a.name.localeCompare(b.name));
  late.sort((a, b) => b.over - a.over || a.name.localeCompare(b.name));
  never.sort((a, b) => a.name.localeCompare(b.name));
  const rest = [...late, ...never];
  const strip = ({ key, kind, contact, chat, name, why, every }: DayPerson): DayPerson => ({ key, kind, contact, chat, name, why, every });
  return { people: [...reply, ...dated, ...rest.slice(0, limit)].map(strip), more: Math.max(0, rest.length - limit) };
}

// ───────────── afterwards: how did it go, and when again ─────────────

export const RESULTS: { key: string; label: string }[] = [
  { key: 'spoke', label: 'We spoke' }, { key: 'sent', label: 'I sent a message' }, { key: 'no_answer', label: 'No answer' },
];
/** The choices for "speak again": '' leaves it to the rhythm. */
export function againChoices(every: number | null, now = new Date()): { key: string; label: string; date: string | null }[] {
  const said = (n: number) => new Date(`${addDays(now, n)}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return [
    { key: '', label: every ? `As usual, in ${every} day${every === 1 ? '' : 's'}` : 'No reminder', date: null },
    ...([[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'In a week'], [14, 'In 2 weeks'], [30, 'In a month']] as [number, string][]).map(([n, l]) => ({ key: String(n), label: `${l} (${said(n)})`, date: addDays(now, n) })),
  ];
}
/** After "No answer" trying again tomorrow is the sensible start; else the rhythm. */
export const againAfter = (result: string) => (result === 'no_answer' ? '1' : '');

const CHANNEL: Record<string, string> = { call: 'Call', whatsapp: 'WhatsApp', sms: 'Text message', email: 'Email' };
export function resultRow(contactId: string, channel: string, result: string, note = '') {
  const said = result === 'no_answer' ? 'no answer' : result === 'sent' ? 'message sent' : 'we spoke';
  const extra = note.trim();
  return { contact_id: contactId, type: CHANNEL[channel] ? channel : 'note', direction: 'outbound', content: `${CHANNEL[channel] || 'Contact'}: ${said}.${extra ? ` ${extra}` : ''}` };
}

/** Writes what happened and when to speak again. Throws with the reason. */
export async function saveResult(db: any, contactId: string, channel: string, result: string, note: string, next: string | null, now = new Date()) {
  const row = await db.from('interactions').insert(resultRow(contactId, channel, result, note));
  if (row.error) throw new Error(row.error.message);
  const done = await db.from('contacts').update({ last_interaction_at: now.toISOString(), next_contact_on: next }).eq('id', contactId).select('id');
  if (done.error || !done.data?.length) throw new Error(done.error?.message || 'It was written down, but you may not change this contact.');
}

// ───────────── what the list needs from the database: only the people it can bring up, never the whole contact list ─────────────

const COLUMNS = 'id, name, phone, email, category_id, assignee_id, created_by, last_interaction_at, next_contact_on, contact_every, companies(name)';
export interface DayData { contacts: DayContact[]; chats: DayChat[]; tasks: DayTask[]; rhythms: Rhythm[]; done: number }

export async function loadPeopleToday(db: any, me: string, now = new Date()): Promise<DayData> {
  const whose = `assignee_id.eq.${me},and(assignee_id.is.null,created_by.eq.${me})`;
  const people = () => db.from('contacts').select(COLUMNS).or(whose);
  const need = (r: any) => { if (r.error) throw r.error; return r.data || []; };
  const rhythms: Rhythm[] = need(await db.from('contact_categories').select('id, name, tone, every_days').order('sort_order'));
  const before = (n: number) => new Date(new Date(`${addDays(now, -n + 1)}T00:00:00`).getTime()).toISOString();
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const [chatRows, dated, own, today, ...perCategory] = await Promise.all([
    db.from('whatsapp_conversations').select('id, contact_phone, crm_contact_id, wa_name, last_message_preview, waiting_since, assigned_agent_id, task_id').eq('status', 'waiting').order('waiting_since').limit(200),
    people().lte('next_contact_on', dayOf(now)).order('next_contact_on', { ascending: false }).limit(300),
    people().gt('contact_every', 0).order('last_interaction_at', { ascending: true }).limit(500),
    db.from('contacts').select('id', { count: 'exact', head: true }).or(whose).gte('last_interaction_at', start.toISOString()),
    ...rhythms.filter((r) => r.every_days).flatMap((r) => [
      people().eq('category_id', r.id).is('contact_every', null).lt('last_interaction_at', before(r.every_days!)).order('last_interaction_at', { ascending: true }).limit(100),
      people().eq('category_id', r.id).is('contact_every', null).is('last_interaction_at', null).order('name').limit(100),
    ]),
  ]);
  const chats: DayChat[] = chatRows.error ? [] : chatRows.data || [];       // no WhatsApp here: the rest of the list still works
  const found = new Map<string, DayContact>();
  for (const r of [dated, own, ...perCategory]) for (const c of need(r)) found.set(c.id, c);
  const missing = [...new Set(chats.map((v) => v.crm_contact_id).filter((id): id is string => !!id && !found.has(id)))];
  if (missing.length) for (const c of need(await db.from('contacts').select(COLUMNS).in('id', missing))) found.set(c.id, c);
  const ids = [...found.keys()];
  const tasks: DayTask[] = [];
  for (let i = 0; i < ids.length; i += 150) tasks.push(...need(await db.from('tasks').select('id, contact_id, due_at, done_at').is('done_at', null).in('contact_id', ids.slice(i, i + 150))));
  return { contacts: [...found.values()], chats, tasks, rhythms, done: today.count || 0 };
}
