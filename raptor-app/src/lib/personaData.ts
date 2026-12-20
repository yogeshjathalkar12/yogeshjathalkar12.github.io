// Reading and writing seller personas in the database (db/migrations/2026-12-08_a_seller_personas.sql). What a person may see is decided
// by the database: their own records and persona, personas an admin shared, the company playbook; an owner or admin sees everything.
import { supabase } from './supabaseClient';
import { selectAll } from './selectAll';
import { isNotInstalled } from './dbMissing';
import { loadPipelineStages } from './pipelineStages';
import { buildCard, type Held, type PersonaCard, type SellerCall, type SellerDeal, type SellerRecord, type SellerTask, type Sources } from './persona/build';
import { buildPlaybook, type Playbook } from './persona/playbook';
import type { Learned, Recipe } from './persona/learned';

export const SQL_FILE = '2026-12-08_a_seller_personas.sql';
const HISTORY_DAYS = 365;

export interface SellerState { org_id: string; me: string; enabled: boolean; is_admin: boolean; notice_at: string | null }
export interface PersonaRow {
  person_id: string; email: string | null; status: 'current' | 'former'; left_at: string | null; shared: boolean;
  card: PersonaCard | null; built_at: string | null; held?: Held | null; handover_to?: string | null;
  learned?: Learned | null; learned_at?: string | null;
}

/** null when the database file has not been run (or there is no organization): nothing about personas is shown or collected. */
export async function sellerState(): Promise<SellerState | null> {
  const { data, error } = await supabase.rpc('seller_state');
  if (error) {
    if (isNotInstalled(error)) return null;
    throw new Error(error.message);
  }
  return data && (data as SellerState).org_id ? (data as SellerState) : null;
}

const fail = (error: { message: string } | null | undefined) => { if (error) throw new Error(error.message); };

export async function setEnabled(state: SellerState, enabled: boolean): Promise<void> {
  fail((await supabase.from('seller_settings').upsert({ owner_id: state.org_id, enabled, updated_by: state.me, updated_at: new Date().toISOString() }, { onConflict: 'owner_id' })).error);
}

export async function acknowledgeNotice(): Promise<void> {
  fail((await supabase.rpc('seller_ack_notice')).error);
}

export async function loadPersonas(): Promise<PersonaRow[]> {
  const columns = 'person_id, email, status, left_at, shared, card, built_at, held';
  let { data, error } = await supabase.from('seller_personas').select(`${columns}, handover_to, learned, learned_at`) as any;
  if (error && isNotInstalled(error)) ({ data, error } = await supabase.from('seller_personas').select(`${columns}, handover_to`) as any);   // 2026-12-10_b not run
  if (error && isNotInstalled(error)) ({ data, error } = await supabase.from('seller_personas').select(columns) as any);      // 2026-12-08_b not run
  fail(error);
  return (data || []) as PersonaRow[];
}

export async function loadPlaybook(): Promise<Playbook | null> {
  const { data, error } = await supabase.from('seller_playbook').select('doc').maybeSingle();
  fail(error);
  const doc = (data as any)?.doc;
  return doc && doc.version ? (doc as Playbook) : null;
}

/** The team's win recipes, saved by an owner/admin's desktop app. [] when 2026-12-10_b has not been run or nothing is saved yet. */
export async function loadRecipes(): Promise<Recipe[]> {
  const { data, error } = await supabase.from('team_recipes').select('doc, built_at').maybeSingle();
  if (error) {
    if (isNotInstalled(error)) return [];
    throw new Error(error.message);
  }
  return ((data as any)?.doc?.recipes || []) as Recipe[];
}

export async function loadSources(now = new Date()): Promise<Sources> {
  const since = new Date(now.getTime() - HISTORY_DAYS * 86400000).toISOString();
  const [records, calls, deals, companies, tasks, stages, logged, contacts, texts] = await Promise.all([
    selectAll<SellerRecord>(() => supabase.from('seller_records').select('id, person_id, kind, channel, company_name, contact, industry, activity, angle, subject, body, draft_body, happened_at').gte('happened_at', since)),
    selectAll<SellerCall>(() => supabase.from('calls').select('id, created_by, company_name, started_at, duration_seconds, deal_id, segments, metrics, writeup').gte('started_at', since)),
    selectAll<SellerDeal>(() => supabase.from('deals').select('id, title, stage, value, company_id, assignee_id, created_by')),
    selectAll<{ id: string; name: string }>(() => supabase.from('companies').select('id, name')),
    selectAll<SellerTask>(() => supabase.from('tasks').select('id, title, due_at, done_at, assignee_id, deal_id')),
    loadPipelineStages().catch(() => []),
    selectAll<any>(() => supabase.from('interactions').select('id, type, content, created_by, created_at, company_id, contact_id').in('type', ['note', 'meeting', 'call']).gte('created_at', since)),
    selectAll<{ id: string; company_id: string | null }>(() => supabase.from('contacts').select('id, company_id')),
    // text messages are sent by the server, so they are not in seller_records; absent without the SMS database update
    selectAll<any>(() => supabase.from('sms_messages').select('id, direction, body, source, sent_by, deal_id, phone, created_at').gte('created_at', since)),
  ]);
  fail(records.error);
  const names = new Map((companies.data || []).map((c) => [c.id, c.name]));
  const types = Object.fromEntries(stages.map((s) => [s.key, s.type]));
  const companyOfContact = new Map((contacts.data || []).map((c) => [c.id, c.company_id]));
  const notes = (logged.data || []).map((n: any) => ({
    created_by: n.created_by, type: n.type, content: n.content || '', created_at: n.created_at,
    company: names.get(n.company_id || companyOfContact.get(n.contact_id) || '') || '',
  }));
  const companyOfDeal = new Map((deals.data || []).map((d) => [d.id, names.get(d.company_id || '') || d.title]));
  const sms: SellerRecord[] = (texts.data || [])
    .filter((m: any) => m.direction === 'out' && m.sent_by && m.source !== 'autoreply')
    .map((m: any) => ({ person_id: m.sent_by, kind: 'message_sent', channel: 'sms', company_name: companyOfDeal.get(m.deal_id) || m.phone, contact: m.phone, body: m.body, happened_at: m.created_at }));
  return {
    records: [...(records.data || []), ...sms], notes, calls: calls.data || [], deals: deals.data || [], tasks: tasks.data || [],
    companyName: (id) => (id ? names.get(id) || '' : ''),
    outcomeOf: (stage) => (types[stage] || (stage === 'won' || stage === 'lost' ? stage : 'open')) as 'won' | 'lost' | 'open',
  };
}

async function saveCard(state: SellerState, personId: string, card: PersonaCard, exists: boolean): Promise<void> {
  const values = { card, built_at: card.built_at };
  const { error } = exists
    ? await supabase.from('seller_personas').update(values).eq('person_id', personId)
    : await supabase.from('seller_personas').insert({ ...values, owner_id: state.org_id, person_id: personId });
  fail(error);
}

const nameFrom = (email: string | null | undefined, id: string) => {
  const local = (email || '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  return local ? local.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : `Member ${id.slice(0, 4)}`;
};

/** Rebuilds what the signed-in person may rebuild: everyone's persona and the company playbook for an owner or admin, otherwise their own. */
export async function rebuild(state: SellerState): Promise<number> {
  const [src, rows] = await Promise.all([loadSources(), loadPersonas()]);
  const known = new Map(rows.map((r) => [r.person_id, r]));
  src.held = Object.fromEntries(rows.filter((r) => r.status === 'former' && r.held).map((r) => [r.person_id, r.held]));
  const ids = new Set<string>(state.is_admin
    ? [...src.records.map((r) => r.person_id), ...src.calls.map((c) => c.created_by || ''), ...rows.map((r) => r.person_id)]
    : [state.me]);
  ids.delete('');
  const { data: labels } = await supabase.rpc('member_labels', { p_ids: [...ids] });
  const emails = new Map(((labels || []) as Array<{ user_id: string; email: string }>).map((l) => [l.user_id, l.email]));
  const cards: PersonaCard[] = [];
  for (const id of ids) {
    const card = buildCard(id, nameFrom(known.get(id)?.email || emails.get(id), id), src);
    await saveCard(state, id, card, known.has(id));
    cards.push(card);
  }
  if (state.is_admin) {
    const book = buildPlaybook(cards, src.records);
    fail((await supabase.from('seller_playbook').upsert({ owner_id: state.org_id, doc: book, built_by: state.me, built_at: book.built_at }, { onConflict: 'owner_id' })).error);
  }
  return cards.length;
}

/** Right after someone is removed: their persona and handover are built at once, so whoever takes over finds them waiting. */
export async function rebuildAfterRemoval(): Promise<void> {
  const state = await sellerState();
  if (state?.is_admin && state.enabled) await rebuild(state);
}

export async function setShared(personId: string, shared: boolean): Promise<void> {
  fail((await supabase.from('seller_personas').update({ shared }).eq('person_id', personId)).error);
}

export function download(name: string, text: string, type = 'text/markdown'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[^\p{L}\p{N}._-]+/gu, '_');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
