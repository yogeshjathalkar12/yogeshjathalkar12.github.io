// Reads and changes behind Email > People (rules: emailPeople.ts). Everything goes through the signed-in person's own rights: they see the CRM
// contacts they may see and the email lists of their own mailboxes. db/migrations/2027-01-02_a_email_people.sql
import { supabase } from './supabaseClient';
import { selectAll } from './selectAll';
import { isNotInstalled } from './dbMissing';
import { loadPipelineStages, openStageKeys, type PipelineStage } from './pipelineStages';
import { type EmailOnlyRow, type History, type Person, cleanEmail } from './emailPeople';

const CHUNK = 1500;
const chunks = <T,>(rows: T[], size: number): T[][] => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));

export interface CrmPeople { contacts: any[]; deals: any[]; stages: PipelineStage[] }
export async function loadCrmPeople(): Promise<CrmPeople> {
  const [contacts, deals, stages] = await Promise.all([
    selectAll(() => supabase.from('contacts').select('*, companies(name, city)')),
    selectAll(() => supabase.from('deals').select('id, contact_id, stage')),
    loadPipelineStages().catch(() => [] as PipelineStage[]),
  ]);
  if (contacts.error) throw new Error(contacts.error.message);
  return { contacts: contacts.data || [], deals: deals.data || [], stages };
}
export const openStages = (stages: PipelineStage[]) => openStageKeys(stages);

/** null = the database file has not been run yet. */
export async function loadEmailOnly(): Promise<EmailOnlyRow[] | null> {
  const { data, error } = await selectAll(() => supabase.rpc('email_people_list'));
  if (error) { if (isNotInstalled(error)) return null; throw new Error(error.message); }
  return data as EmailOnlyRow[];
}

/** When each address was last emailed by anyone in the company. null = the database file has not been run yet. */
export async function loadHistory(emails: string[]): Promise<Record<string, History> | null> {
  const out: Record<string, History> = {};
  const parts = chunks([...new Set(emails.filter(Boolean))], CHUNK);
  for (let i = 0; i < parts.length; i += 3) {
    const answers = await Promise.all(parts.slice(i, i + 3).map((p) => supabase.rpc('email_people_history', { p_emails: p })));
    for (const { data, error } of answers) {
      if (error) { if (isNotInstalled(error)) return null; throw new Error(error.message); }
      for (const r of (data || []) as any[]) out[r.email] = { sent: r.sent, replied: r.replied, blocked: r.blocked };
    }
  }
  return out;
}

/** Puts people on a mailbox's email list, with the tag a campaign sends to (or none). Sends nothing. */
export async function putOnList(accountId: string, tag: string | null, people: EmailOnlyRow[]): Promise<number> {
  let n = 0;
  for (const part of chunks(people, CHUNK)) {
    const { data, error } = await supabase.rpc('email_people_use', {
      p_account: accountId, p_tag: tag, p_people: part.map((p) => ({ email: p.email, first_name: p.first_name || '', last_name: p.last_name || '', company: p.company || '' })),
    });
    if (error) throw new Error(isNotInstalled(error) ? 'This is not switched on yet: a database update has to be run first.' : error.message);
    n += Number(data) || 0;
  }
  return n;
}

export const CRM_AT_ONCE = 500;
/** Makes CRM contacts of people who are only on the email list. Somebody the CRM has already (also one you may not see) is not added twice. */
export async function addToCrm(people: Person[]): Promise<{ added: number; known: number }> {
  const list = people.filter((p) => !p.inCrm && p.email).slice(0, CRM_AT_ONCE);
  if (!list.length) return { added: 0, known: 0 };
  const seen = await supabase.rpc('contacts_known', { p_people: list.map((p) => ({ emails: [p.email], phones: [] })) });
  if (seen.error && !isNotInstalled(seen.error)) throw new Error(seen.error.message);
  const known = new Set<number>((seen.data as number[]) || []);
  const fresh = list.filter((_, i) => !known.has(i));
  const companyIds: Record<string, string> = {};
  const names = [...new Set(fresh.map((p) => p.company.trim()).filter(Boolean))];
  if (names.length) {
    const { data, error } = await selectAll(() => supabase.from('companies').select('id, name'));
    if (error) throw new Error(error.message);
    for (const c of data || []) companyIds[String(c.name).trim().toLowerCase()] ||= c.id;
    const missing = [...new Map(names.filter((n) => !companyIds[n.toLowerCase()]).map((n) => [n.toLowerCase(), n])).values()];
    if (missing.length) {
      const made = await supabase.from('companies').insert(missing.map((name) => ({ name }))).select('id, name');
      if (made.error) throw new Error(made.error.message);
      for (const c of made.data || []) companyIds[c.name.trim().toLowerCase()] = c.id;
    }
  }
  let added = 0;
  for (const part of chunks(fresh, 200)) {
    const { error } = await supabase.from('contacts').insert(part.map((p) => ({
      name: p.name, first_name: p.first_name || null, last_name: p.last_name || null, email: cleanEmail(p.email),
      company_id: companyIds[p.company.trim().toLowerCase()] || null, ...(p.tags.length ? { tags: p.tags } : {}),
    })));
    if (error) throw new Error(added ? `${added} were added, then it stopped: ${error.message}` : error.message);
    added += part.length;
  }
  return { added, known: list.length - fresh.length };
}
