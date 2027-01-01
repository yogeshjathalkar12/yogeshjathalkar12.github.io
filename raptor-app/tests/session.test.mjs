// The sign-in that ends while a page is open: node --test tests/session.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// session.ts talks to the real client by default; here it only ever gets a made-up one.
const js = ts.transpileModule(fs.readFileSync(new URL('../src/lib/session.ts', import.meta.url), 'utf8').replace(/import \{ supabase \}.*\r?\n/, 'const supabase = null;\n'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { requireSession, whatChanged, ENDED_EVENT, ENDED_TEXT, OFFLINE_TEXT } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const db = (answer) => ({ auth: { getSession: async () => { if (answer instanceof Error) throw answer; return answer; } } });
const events = [];
globalThis.window = { dispatchEvent: (e) => { events.push(e.type); } };

test('a sign-in that is there is simply used', async () => {
  assert.equal((await requireSession(db({ data: { session: { access_token: 't' } }, error: null }))).access_token, 't');
  assert.deepEqual(events, []);
});

test('no internet never says the sign-in is over', async () => {
  const lost = { data: { session: null }, error: { name: 'AuthRetryableFetchError', status: 0 } };
  await assert.rejects(requireSession(db(lost)), (e) => e.message === OFFLINE_TEXT && e.ended === false);
  await assert.rejects(requireSession(db(new TypeError('Failed to fetch'))), (e) => e.ended === false);
  assert.deepEqual(events, []);
});

test('a sign-in that is over says so and calls up the sign-in screen', async () => {
  await assert.rejects(requireSession(db({ data: { session: null }, error: null })), (e) => e.message === ENDED_TEXT && e.ended);
  await assert.rejects(requireSession(db({ data: { session: null }, error: { name: 'AuthApiError', status: 400 } })), (e) => e.ended);
  assert.deepEqual(events, [ENDED_EVENT, ENDED_EVENT]);
});

test('what a later sign-in message means for an open page', () => {
  assert.equal(whatChanged('SIGNED_OUT', 'a', null), 'ended');
  assert.equal(whatChanged('TOKEN_REFRESHED', 'a', 'a'), 'same');
  assert.equal(whatChanged('SIGNED_IN', 'a', 'b'), 'other');
  assert.equal(whatChanged('INITIAL_SESSION', 'a', null), 'nothing');
  assert.equal(whatChanged('SIGNED_OUT', null, null), 'nothing');          // nobody was signed in on this page
  assert.equal(whatChanged('SIGNED_OUT', 'a', null, true), 'nothing');     // the person pressed Sign out here
});
