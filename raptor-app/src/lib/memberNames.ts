// What a teammate is called in every list: the name they or the owner gave (db/migrations/2027-01-07_a_member_names.sql), else one made from their
// email. Never the address itself. Kept in one place for the whole app; the screens ask shortName(email).

const given = new Map<string, string>();
const key = (email: string) => email.trim().toLowerCase();

/** rows: [{ email, name }] of the person's company; replaces what was known. -> did anything change? */
export function keepNames(rows: { email: string | null; name: string | null }[]): boolean {
  const before = JSON.stringify([...given]);
  given.clear();
  for (const r of rows || []) if (r.email && r.name) given.set(key(r.email), r.name);
  return JSON.stringify([...given]) !== before;
}

export const givenName = (email: string | null | undefined): string => (email && given.get(key(email))) || '';

/** "asha.rao@acme.com" -> "Asha Rao", when nobody gave a name. */
export const nameFromEmail = (email: string): string => {
  const local = email.split('@')[0].split('+')[0];
  return local.replace(/[._-]+/g, ' ').trim().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) || local;
};

export const shortName = (email: string | null | undefined): string => (email ? givenName(email) || nameFromEmail(email) : 'Someone');
