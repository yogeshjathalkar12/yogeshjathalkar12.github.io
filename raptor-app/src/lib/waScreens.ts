// What the WhatsApp tabs need from the database: figures per broadcast, deleting, and the counts of a list (db/migrations/2027-01-05_d_whatsapp_screens.sql).
import { supabase } from './supabaseClient';
import { isNotInstalled } from './dbMissing';

import type { BroadcastFigures } from './waFigures';
export * from './waFigures';

/** null = the database file is not run yet: then the screens show what they can count themselves and hide pause and delete. */
export async function broadcastFigures(accountId: string): Promise<Record<string, BroadcastFigures> | null> {
  const { data, error } = await supabase.rpc('whatsapp_broadcast_figures', { p_account: accountId });
  if (error) { if (isNotInstalled(error)) return null; throw error; }
  return Object.fromEntries((data || []).map((f: BroadcastFigures) => [f.broadcast_id, f]));
}

/** How many people of a number's list a broadcast or sequence reaches: those who agreed, with the tag when there is one. null = could not count. */
export async function countAgreed(accountId: string, tag: string): Promise<number | null> {
  let q = supabase.from('whatsapp_contacts').select('id', { count: 'exact', head: true }).eq('account_id', accountId).not('consented_at', 'is', null);
  if (tag.trim()) q = q.contains('tags', [tag.trim()]);
  const { count, error } = await q;
  return error ? null : count ?? 0;
}

/** Before the file is run the rows are still there, so a delete that removed nothing says so. */
export async function removeFromWhatsApp(kind: 'broadcast' | 'sequence', id: string): Promise<string> {
  const { data, error } = await supabase.rpc('whatsapp_remove', { p_kind: kind, p_id: id });
  if (error) return isNotInstalled(error) ? 'Deleting needs a database update first.' : 'Could not delete it. Try again.';
  return data ? '' : 'It could not be deleted. It may belong to somebody else, or be gone already.';
}
