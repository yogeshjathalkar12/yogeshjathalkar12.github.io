// The sign-in, asked for right before something needs it. Two very different things used to give the same "Not signed in.": the sign-in is over, or
// the internet is away for a moment (it cannot be renewed just now). Only the first asks the person to sign in again.
import { supabase } from './supabaseClient';

export const LOGIN_URL = 'https://shoonyaorigins.com/ventures/raptor/?auth=login';
export const ENDED_EVENT = 'raptor-sign-in-ended';
export const OFFLINE_TEXT = 'Raptor could not reach the internet. Check your connection and try again.';
export const ENDED_TEXT = 'Your sign-in has ended. Sign in again to continue.';

export class SignInProblem extends Error {
  ended: boolean;
  constructor(ended: boolean) { super(ended ? ENDED_TEXT : OFFLINE_TEXT); this.ended = ended; }
}

export async function requireSession(db: any = supabase) {
  let session: any = null;
  let error: any = null;
  try { ({ data: { session }, error } = await db.auth.getSession()); } catch (err) { error = err; }
  if (session) return session as { access_token: string; user: { id: string } };
  const unreachable = !!error && (error.name === 'AuthRetryableFetchError' || error.name === 'TypeError' || error.status === 0 || error.status >= 500);
  if (!unreachable) window.dispatchEvent(new Event(ENDED_EVENT));      // AuthContext shows the "sign in again" screen
  throw new SignInProblem(!unreachable);
}

/** What a sign-in message means for a page that is already open for `known` (a user id). */
export function whatChanged(event: string, known: string | null, now: string | null, leaving = false): 'ended' | 'same' | 'other' | 'nothing' {
  if (!known || leaving) return 'nothing';
  if (event === 'SIGNED_OUT') return 'ended';
  if (!now) return 'nothing';                       // an early or empty message says nothing about the sign-in
  return now === known ? 'same' : 'other';
}
