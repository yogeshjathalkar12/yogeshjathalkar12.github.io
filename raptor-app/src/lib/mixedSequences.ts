// A sequence whose steps can be an email, a WhatsApp message or a call (db/migrations/2027-01-05_a_mixed_sequences.sql; the server runs it in websites-api
// raptor/email/sequences.py and mixed.py). Nothing of it is shown until that file is run.
import { supabase } from './supabaseClient';

export * from './stepWords';

let known: Promise<boolean> | null = null;
/** Is the database ready for it? Asked once; a failed question is asked again next time. */
export function mixedReady(): Promise<boolean> {
  known ||= Promise.resolve(supabase.from('email_sequences').select('stop_on_reply').limit(1)).then(({ error }) => {
    if (error) known = null;
    return !error;
  }, () => { known = null; return false; });
  return known;
}
