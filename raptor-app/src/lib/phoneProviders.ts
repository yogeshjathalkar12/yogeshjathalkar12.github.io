// The company's own phone provider (Tata Smartflo, Exotel, Twilio, MyOperator, Ozonetel, or any that can send a web request): what the screens ask of the
// server (raptor/telephony/router.py) and the small pieces of logic they share. The database part is db/migrations/2026-12-21_phone_provider_calls.sql.
// Provider keys are sent once and never read back; the server keeps them encrypted and fetches recordings with them only when the desktop app asks.
import { supabase } from './supabaseClient';
import { RAPTOR_API_URL } from './config';

export const PHONE_SQL = '2026-12-21_phone_provider_calls.sql';

export interface FieldSpec { name: string; label: string; secret: boolean; required: boolean; help: string }
export interface ProviderInfo {
  name: string; label: string; summary: string; credential_fields: FieldSpec[]; setting_fields: FieldSpec[];
  click_to_call: boolean; recordings: boolean; live_audio?: boolean; setup_steps: string; verified_against: string;
}
export interface PhoneConnection {
  id: string; provider: string; label: string; default_country: string; timezone: string; agent_number: string | null; caller_id: string | null;
  settings: Record<string, any>; active: boolean; created_at: string; last_event_at: string | null; hook_url: string; stream_url?: string | null; has_credentials: boolean;
}
export interface PhoneCall {
  id: string; connection_id: string; direction: 'inbound' | 'outbound' | null; status: string; customer_number: string | null; agent_number: string | null;
  agent_name: string | null; contact_id: string | null; started_at: string | null; duration_seconds: number; talk_seconds: number;
  recording_state: string; transcript_state: string; call_id: string | null;
}

export const COUNTRIES: [string, string][] = [['IN', 'India'], ['AE', 'United Arab Emirates'], ['SG', 'Singapore'], ['GB', 'United Kingdom'], ['US', 'United States'], ['AU', 'Australia']];
export const TIME_ZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'UTC'];

/** What the person has to add at their provider so calls can be heard while they happen ('' when nothing is needed or coaching is off). */
export function liveSetupText(c: Pick<PhoneConnection, 'provider' | 'settings' | 'stream_url'>): string {
  if (!c.settings?.live_coaching || !c.stream_url) return '';
  if (c.provider === 'twilio') return 'Calls you start from Raptor are heard automatically. To also hear calls customers make to your number, add this to that number\u2019s call instructions (TwiML), before the part that rings you: <Start><Stream url="' + c.stream_url + '" track="both_tracks"/></Start>';
  if (c.provider === 'exotel') return 'In your Exotel call flow, add the Stream applet before the part that connects the call, with this address: ' + c.stream_url + ' . Exotel sends one mixed track, and only for calls that go through that flow.';
  return '';
}

/** Ticking or unticking live coaching. The server only ever lets a person point incoming calls at themselves. */
export function liveSettings(settings: Record<string, any>, on: boolean, me: string): Record<string, any> {
  const out = { ...settings };
  if (on) { out.live_coaching = true; out.live_user_id = me; }
  else { delete out.live_coaching; delete out.live_user_id; }
  return out;
}

/** Plain words for the state of a call's recording and its written-down transcript. */
export function transcriptText(c: Pick<PhoneCall, 'recording_state' | 'transcript_state' | 'status'>): string {
  if (c.recording_state === 'unavailable') return 'No recording available from the provider';
  if (c.recording_state !== 'available') return c.status === 'completed' ? 'Not recorded' : '';
  switch (c.transcript_state) {
    case 'waiting': return 'Waiting for a Raptor desktop app to write it down';
    case 'working': return 'Being written down on a desktop app';
    case 'done': return 'Written down';
    case 'failed': return 'Could not be written down';
    case 'skipped': return 'Too short or silent to write down';
    default: return '';
  }
}

export const STATUS_TEXT: Record<string, string> = { ringing: 'Ringing', answered: 'In progress', completed: 'Answered', missed: 'Missed', busy: 'Busy', failed: 'Failed' };

export function lengthText(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '—';
}

/** What is still missing before a connection can be saved, in the words the person sees; empty = ready. */
export function missingFields(provider: ProviderInfo | undefined, credentials: Record<string, string>, haveSaved: boolean): string[] {
  if (!provider) return ['a provider'];
  if (provider.name === 'tata_smartflo') {
    const ok = (credentials.api_token || '').trim() || ((credentials.email || '').trim() && (credentials.password || '').trim()) || haveSaved;
    return ok ? [] : ['the Smartflo API token (or your Smartflo email and password)'];
  }
  return provider.credential_fields.filter((f) => f.required && !(credentials[f.name] || '').trim() && !(haveSaved && f.secret)).map((f) => f.label);
}

/** The text of the webhook instructions with the connection's own address put in. */
export function setupText(provider: ProviderInfo, url: string): string {
  return provider.setup_steps.replace('{url}', url);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in again to do this.');
  let response: Response;
  try {
    response = await fetch(`${RAPTOR_API_URL}/api/raptor/telephony${path}`, {
      method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the Raptor server. Check your internet connection and try again.');
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = (json as any).detail;
    throw new Error(typeof detail === 'string' ? detail : 'That did not work. Please try again.');
  }
  return json as T;
}

let availability: { at: number; value: Promise<boolean> } | null = null;
/** Whether a connection that can start calls exists, asked at most once a minute however many buttons are on the screen. A failure (no plan, no
 *  database part, offline) simply means "not available": the button stays hidden. */
export function callViaProviderAvailable(now: number = Date.now()): Promise<boolean> {
  if (availability && now - availability.at < 60000) return availability.value;
  const value = Promise.all([phoneApi.providers(), phoneApi.connections()])
    .then(([p, c]) => p.ready && c.connections.some((x) => x.active && p.providers.find((i) => i.name === x.provider)?.click_to_call))
    .catch(() => false);
  availability = { at: now, value };
  return value;
}
export function forgetProviderAvailability(): void { availability = null; }

export const phoneApi = {
  providers: () => call<{ ready: boolean; providers: ProviderInfo[] }>('GET', '/providers'),
  connections: () => call<{ can_manage: boolean; connections: PhoneConnection[] }>('GET', '/connections'),
  create: (body: unknown) => call<PhoneConnection>('POST', '/connections', body),
  update: (id: string, body: unknown) => call<PhoneConnection>('PUT', `/connections/${id}`, body),
  remove: (id: string) => call<{ removed: boolean }>('DELETE', `/connections/${id}`),
  test: (id: string) => call<{ ok: boolean; detail: string }>('POST', `/connections/${id}/test`),
  calls: (contactId?: string) => call<{ calls: PhoneCall[] }>('GET', `/calls?limit=100${contactId ? `&contact_id=${encodeURIComponent(contactId)}` : ''}`),
  clickToCall: (body: { connection_id?: string; contact_id?: string; number?: string; agent_number?: string }) => call<{ call: PhoneCall; message: string }>('POST', '/click-to-call', body),
};
