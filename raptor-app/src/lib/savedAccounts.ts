// Several Raptor accounts in one browser or PC app: one is in use, the others wait here with their sign-in, so switching needs no password.
// Kept where the database library keeps the sign-in in use (this browser's own storage), nowhere else. A sign-in that waits is never signed out on the
// server; it is renewed only at the moment somebody switches to it, and a renewed one is written down before it is used, so a crash never loses it.

export interface SavedAccount { id: string; email: string; name: string; photo: string; access: string; refresh: string }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface AccountDeps { client: any; base: string; anonKey: string; store?: Store; fetchFn?: typeof fetch }

const KEY = 'raptor_saved_accounts';
const LEAVING_KEY = 'raptor_account_leaving';            // who was in use when "Add another account" began
export const MAX_SAVED = 10;
export const OFFLINE = 'No connection. Please try again when you are online.';
export const ENDED = 'That sign-in has ended. Choose “Add another account” and sign in to it again.';

const storeOf = (d?: { store?: Store }): Store => d?.store || window.localStorage;
const read = (store: Store, key: string): any => { try { return JSON.parse(store.getItem(key) || 'null'); } catch { return null; } };
const write = (store: Store, list: SavedAccount[]) => { if (list.length) store.setItem(KEY, JSON.stringify(list.slice(-MAX_SAVED))); else store.removeItem(KEY); };

export function accountOf(session: any): SavedAccount | null {
  const user = session?.user;
  if (!user?.id || !session.refresh_token) return null;
  const more = user.user_metadata || {};
  return { id: user.id, email: user.email || '', name: more.full_name || more.name || '', photo: more.avatar_url || more.picture || '', access: session.access_token, refresh: session.refresh_token };
}

/** The accounts that wait, never the one in use. */
export function savedAccounts(currentId?: string | null, store: Store = storeOf()): SavedAccount[] {
  const list = read(store, KEY);
  return Array.isArray(list) ? list.filter((a) => a && a.id && a.refresh && a.id !== currentId) : [];
}
const all = (store: Store) => savedAccounts(null, store);
const keep = (store: Store, account: SavedAccount | null) => { if (account) write(store, [...all(store).filter((a) => a.id !== account.id), account]); };
const drop = (store: Store, id: string) => write(store, all(store).filter((a) => a.id !== id));

async function renew(account: SavedAccount, d: AccountDeps): Promise<any> {
  let res: Response;
  try {
    res = await (d.fetchFn || fetch)(`${d.base}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: d.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: account.refresh }),
    });
  } catch { return { problem: OFFLINE }; }
  const got = await res.json().catch(() => null);
  if (res.ok && got?.access_token && got?.refresh_token) return got;
  return { problem: res.status >= 500 || res.status === 429 ? OFFLINE : ENDED, ended: res.status >= 400 && res.status < 500 && res.status !== 429 };
}

/** -> '' when this window now belongs to the other account, else what went wrong; then nothing has changed for the account in use. */
export async function switchAccount(id: string, d: AccountDeps): Promise<string> {
  const store = storeOf(d);
  const wanted = all(store).find((a) => a.id === id);
  if (!wanted) return ENDED;
  const fresh = await renew(wanted, d);
  if (fresh.problem) { if (fresh.ended) drop(store, id); return fresh.problem; }
  keep(store, { ...wanted, access: fresh.access_token, refresh: fresh.refresh_token });
  const { data } = await d.client.auth.getSession();
  keep(store, accountOf(data?.session));
  const { error } = await d.client.auth.setSession({ access_token: fresh.access_token, refresh_token: fresh.refresh_token });
  if (error) { const mine = data?.session?.user?.id; if (mine) drop(store, mine); return OFFLINE; }
  drop(store, id);
  return '';
}

/** Right before another account signs in over this one: remembers who is leaving. settleAccounts() decides what becomes of it. */
export async function aboutToAdd(d: { client: any; store?: Store }) {
  const { data } = await d.client.auth.getSession();
  const mine = accountOf(data?.session);
  if (mine) storeOf(d).setItem(LEAVING_KEY, JSON.stringify(mine));
}
/** Once it is known who is signed in (a page that has just opened, or a sign-in that failed). */
export function settleAccounts(currentId: string | null | undefined, store: Store = storeOf()) {
  if (!currentId) return;
  const leaving = read(store, LEAVING_KEY);
  store.removeItem(LEAVING_KEY);
  if (leaving?.id && leaving.id !== currentId) keep(store, leaving);
  drop(store, currentId);
}

/** Takes an account off this computer and ends its sign-in here (its other devices stay signed in). */
export async function forgetAccount(id: string, d: AccountDeps) {
  const store = storeOf(d);
  const account = all(store).find((a) => a.id === id);
  drop(store, id);
  if (!account) return;
  const fresh = await renew(account, d);
  if (fresh.problem) return;
  await (d.fetchFn || fetch)(`${d.base}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${fresh.access_token}` } }).catch(() => undefined);
}
export async function forgetAllAccounts(d: AccountDeps) { await Promise.all(all(storeOf(d)).map((a) => forgetAccount(a.id, d))); }
