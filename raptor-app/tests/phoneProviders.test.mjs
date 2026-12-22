// Run with:  node --test tests/phoneProviders.test.mjs      (from raptor-app/)
// The pure parts of the phone provider screen (src/lib/phoneProviders.ts) and the requests it makes to the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phoneproviders-'));
fs.writeFileSync(path.join(dir, 'supabaseClient.mjs'), `export const supabase = { auth: { getSession: async () => ({ data: { session: globalThis.__token ? { access_token: globalThis.__token } : null } }) } };`);
fs.writeFileSync(path.join(dir, 'config.mjs'), `export const RAPTOR_API_URL = 'https://srv.example';`);
const src = fs.readFileSync(new URL('../src/lib/phoneProviders.ts', import.meta.url), 'utf8').replace("'./supabaseClient'", "'./supabaseClient.mjs'").replace("'./config'", "'./config.mjs'");
fs.writeFileSync(path.join(dir, 'phoneProviders.ts'), src);
const lib = await import(new URL(`file://${path.join(dir, 'phoneProviders.ts').replace(/\\/g, '/')}`).href);

const PROVIDER = (over = {}) => ({ name: 'exotel', label: 'Exotel', summary: '', credential_fields: [
  { name: 'account_sid', label: 'Account SID', secret: false, required: true, help: '' }, { name: 'api_token', label: 'API token', secret: true, required: true, help: '' }],
setting_fields: [], click_to_call: true, recordings: true, setup_steps: 'Set the callback to {url}.', verified_against: 'documentation only', ...over });

test('the state of a recording is said in plain words, and nothing is claimed that is not so', () => {
  const say = (recording_state, transcript_state, status = 'completed') => lib.transcriptText({ recording_state, transcript_state, status });
  assert.equal(say('available', 'waiting'), 'Waiting for a Raptor desktop app to write it down');
  assert.equal(say('available', 'working'), 'Being written down on a desktop app');
  assert.equal(say('available', 'done'), 'Written down');
  assert.equal(say('available', 'failed'), 'Could not be written down');
  assert.equal(say('available', 'skipped'), 'Too short or silent to write down');
  assert.equal(say('unavailable', 'none'), 'No recording available from the provider');
  assert.equal(say('none', 'none'), 'Not recorded');
  assert.equal(say('none', 'none', 'missed'), '');
});

test('lengths are minutes and seconds, empty when there was no talk', () => {
  assert.deepEqual([0, null, undefined, 5, 75, 3600].map(lib.lengthText), ['—', '—', '—', '0:05', '1:15', '60:00']);
});

test('what is still missing is named before anything is sent', () => {
  const p = PROVIDER();
  assert.deepEqual(lib.missingFields(p, {}, false), ['Account SID', 'API token']);
  assert.deepEqual(lib.missingFields(p, { account_sid: 'a', api_token: ' ' }, false), ['API token']);
  assert.deepEqual(lib.missingFields(p, { account_sid: 'a' }, true), []);              // a saved secret is kept when its box is left empty
  assert.deepEqual(lib.missingFields(p, { account_sid: 'a', api_token: 't' }, false), []);
  assert.deepEqual(lib.missingFields(undefined, {}, false), ['a provider']);
  const tata = PROVIDER({ name: 'tata_smartflo', credential_fields: [] });
  assert.equal(lib.missingFields(tata, {}, false).length, 1);
  assert.deepEqual(lib.missingFields(tata, { api_token: 'x' }, false), []);
  assert.deepEqual(lib.missingFields(tata, { email: 'a@b.com', password: 'p' }, false), []);
  assert.equal(lib.missingFields(tata, { email: 'a@b.com' }, false).length, 1);
});

test("the provider's own steps get this connection's address", () => {
  assert.equal(lib.setupText(PROVIDER(), 'https://srv.example/hook/1/t'), 'Set the callback to https://srv.example/hook/1/t.');
});

test('requests carry the signed-in token to the telephony routes, and server explanations are passed on as they are', async () => {
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push([url, init.method, init.headers.Authorization, init.body]); return { ok: globalThis.__ok !== false, json: async () => globalThis.__reply || {} }; };
  globalThis.__token = 'tok';
  globalThis.__reply = { calls: [] };
  await lib.phoneApi.calls('ct 1');
  assert.deepEqual(seen[0], ['https://srv.example/api/raptor/telephony/calls?limit=100&contact_id=ct%201', 'GET', 'Bearer tok', undefined]);
  globalThis.__reply = { call: {}, message: 'ok' };
  await lib.phoneApi.clickToCall({ number: '9811122233' });
  assert.deepEqual([seen[1][0], seen[1][1], seen[1][3]], ['https://srv.example/api/raptor/telephony/click-to-call', 'POST', '{"number":"9811122233"}']);
  globalThis.__ok = false;
  globalThis.__reply = { detail: 'Enter the number of YOUR phone.' };
  await assert.rejects(lib.phoneApi.clickToCall({ number: '1' }), /YOUR phone/);
  globalThis.__reply = { detail: [{ loc: ['body'] }] };
  await assert.rejects(lib.phoneApi.clickToCall({ number: '1' }), /did not work/);
  globalThis.__ok = true;
  globalThis.__token = null;
  await assert.rejects(lib.phoneApi.providers(), /Sign in again/);
});

test('the Call-with-phone button is offered only when a connection that can start calls exists, and the answer is remembered for a minute', async () => {
  let asked = 0;
  globalThis.__token = 'tok';
  globalThis.__ok = true;
  const answers = {
    '/providers': { ready: true, providers: [PROVIDER({ name: 'exotel', click_to_call: true }), PROVIDER({ name: 'ozonetel', click_to_call: false })] },
    '/connections': { can_manage: true, connections: [{ id: 'c1', provider: 'exotel', active: true }] },
  };
  globalThis.fetch = async (url) => { asked += 1; return { ok: true, json: async () => answers[new URL(url).pathname.replace('/api/raptor/telephony', '')] }; };
  lib.forgetProviderAvailability();
  assert.equal(await lib.callViaProviderAvailable(1000), true);
  const after = asked;
  assert.equal(await lib.callViaProviderAvailable(30000), true);            // remembered: no new questions
  assert.equal(asked, after);
  answers['/connections'] = { can_manage: true, connections: [{ id: 'c2', provider: 'ozonetel', active: true }] };
  assert.equal(await lib.callViaProviderAvailable(70000), false);           // a provider that cannot start calls does not count
  answers['/connections'] = { can_manage: true, connections: [{ id: 'c1', provider: 'exotel', active: false }] };
  lib.forgetProviderAvailability();
  assert.equal(await lib.callViaProviderAvailable(80000), false);           // switched off
  globalThis.fetch = async () => { throw new Error('offline'); };
  lib.forgetProviderAvailability();
  assert.equal(await lib.callViaProviderAvailable(90000), false);           // any failure hides the button
});

test('live coaching: ticking it points incoming calls at yourself, unticking removes it, and the setup words match the provider', () => {
  const on = lib.liveSettings({ recording_consent: true, app_id: 'a', live_user_id: 'somebody' }, true, 'me');
  assert.deepEqual(on, { recording_consent: true, app_id: 'a', live_coaching: true, live_user_id: 'me' });
  assert.deepEqual(lib.liveSettings(on, false, 'me'), { recording_consent: true, app_id: 'a' });
  const url = 'wss://srv.example/api/raptor/telephony/stream/c1/tok';
  assert.match(lib.liveSetupText({ provider: 'twilio', settings: { live_coaching: true }, stream_url: url }), /<Stream url="wss:.*both_tracks/);
  assert.match(lib.liveSetupText({ provider: 'exotel', settings: { live_coaching: true }, stream_url: url }), /one mixed track/);
  assert.equal(lib.liveSetupText({ provider: 'twilio', settings: {}, stream_url: url }), '');
  assert.equal(lib.liveSetupText({ provider: 'ozonetel', settings: { live_coaching: true }, stream_url: null }), '');
});
