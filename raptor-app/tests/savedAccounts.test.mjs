// Several accounts in one browser: nobody is signed out by switching, nothing is lost when it goes wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const src = fs.readFileSync(new URL('../src/lib/savedAccounts.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const A = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const session = (id, n = 1) => ({ access_token: `${id}-a${n}`, refresh_token: `${id}-r${n}`, user: { id, email: `${id}@x.test`, user_metadata: { full_name: id.toUpperCase() } } });
function setup(now, answer) {
  const store = memory(); const calls = [];
  const state = { now };
  const client = { auth: {
    getSession: async () => ({ data: { session: state.now } }),
    setSession: async (t) => { if (state.refuse) return { error: new Error('no') }; state.now = { ...session(t.access_token.split('-')[0]), ...t }; return { error: null }; },
  } };
  const fetchFn = async (url, o) => { calls.push([url, o]); const a = answer(url, o); if (a instanceof Error) throw a; return { ok: a.status === 200, status: a.status, json: async () => a.body }; };
  return { store, calls, state, d: { client, base: 'https://p.test', anonKey: 'k', store, fetchFn } };
}
const renewed = (url, o) => { const id = o.body ? JSON.parse(o.body).refresh_token.split('-')[0] : ''; return { status: 200, body: { access_token: `${id}-a2`, refresh_token: `${id}-r2` } }; };
async function two(answer = renewed) {
  const s = setup(session('a'), answer);
  await A.aboutToAdd(s.d); s.state.now = session('b'); A.settleAccounts('b', s.store);
  return s;
}

test('adding an account keeps the one before it', async () => {
  const s = await two();
  assert.deepEqual(A.savedAccounts('b', s.store).map((x) => [x.id, x.name, x.refresh]), [['a', 'A', 'a-r1']]);
});
test('a sign-in that failed, or the same account again, leaves nothing behind', async () => {
  const s = setup(session('a'), renewed);
  await A.aboutToAdd(s.d); A.settleAccounts('a', s.store);
  assert.deepEqual(A.savedAccounts(null, s.store), []);
  A.settleAccounts(null, s.store);
});
test('there and back again, always with the renewed sign-in', async () => {
  const s = await two();
  assert.equal(await A.switchAccount('a', s.d), '');
  assert.equal(s.state.now.refresh_token, 'a-r2');
  assert.deepEqual(A.savedAccounts('a', s.store).map((x) => x.refresh), ['b-r1']);
  assert.equal(await A.switchAccount('b', s.d), '');
  assert.deepEqual(A.savedAccounts('b', s.store).map((x) => x.refresh), ['a-r2']);
  assert.ok(s.calls.every(([u]) => !u.includes('logout')));
});
test('offline changes nothing, an ended sign-in is taken off the list', async () => {
  let s = await two(() => new Error('offline'));
  assert.equal(await A.switchAccount('a', s.d), A.OFFLINE);
  assert.equal(s.state.now.user.id, 'b'); assert.equal(A.savedAccounts('b', s.store).length, 1);
  s = await two(() => ({ status: 503, body: null }));
  assert.equal(await A.switchAccount('a', s.d), A.OFFLINE); assert.equal(A.savedAccounts('b', s.store).length, 1);
  s = await two(() => ({ status: 400, body: {} }));
  assert.equal(await A.switchAccount('a', s.d), A.ENDED);
  assert.equal(s.state.now.user.id, 'b'); assert.equal(A.savedAccounts('b', s.store).length, 0);
});
test('the renewed sign-in survives a switch that breaks half way', async () => {
  const s = await two(); s.state.refuse = true;
  assert.notEqual(await A.switchAccount('a', s.d), '');
  assert.deepEqual(A.savedAccounts(null, s.store).map((x) => x.refresh), ['a-r2']);
});
test('taking an account off ends only its own sign-in here', async () => {
  const s = await two();
  await A.forgetAccount('a', s.d);
  assert.deepEqual(A.savedAccounts(null, s.store), []);
  const [url, o] = s.calls.at(-1);
  assert.match(url, /logout\?scope=local$/); assert.equal(o.headers.Authorization, 'Bearer a-a2');
});
test('damaged storage is an empty list', () => { const store = memory(); store.setItem('raptor_saved_accounts', '{oops'); assert.deepEqual(A.savedAccounts(null, store), []); });
