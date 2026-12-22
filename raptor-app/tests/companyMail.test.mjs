// Run with:  node --test tests/companyMail.test.mjs      (from raptor-app/)
// The rules of the company mail screen (src/lib/companyMail.ts) and the requests it makes. The database is a recording stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companymail-'));
fs.writeFileSync(path.join(dir, 'supabaseClient.mjs'), `
function chain(table) {
  const calls = [];
  const q = new Proxy({}, { get(_t, name) {
    if (name === 'then') return (res) => res(globalThis.__reply ? globalThis.__reply(table, calls) : { data: [], error: null });
    return (...args) => { calls.push([name, ...args]); globalThis.__calls.push([table, name, ...args]); return q; };
  } });
  return q;
}
export const supabase = { from: (t) => chain(t), rpc: async (name, args) => { globalThis.__calls.push(['rpc', name, args]); return globalThis.__rpc ? globalThis.__rpc(name, args) : { data: null, error: null }; } };
`);
for (const f of ['dbMissing.ts', 'companyMail.ts']) {
  let src = fs.readFileSync(new URL(`../src/lib/${f}`, import.meta.url), 'utf8').replace("'./supabaseClient'", "'./supabaseClient.mjs'").replace("'./dbMissing'", "'./dbMissing.ts'").replace("import type { DirectoryEntry } from './team';", 'type DirectoryEntry = any;');
  fs.writeFileSync(path.join(dir, f), src);
}
globalThis.__calls = [];
const lib = await import(new URL(`file://${path.join(dir, 'companyMail.ts').replace(/\\/g, '/')}`).href);

const MAIL = (over = {}) => ({ id: 'm1', created_by: 'u1', source: 'desktop', from_email: 'me@acme.test', to_email: 'a@x.test', company_name: 'X', contact_id: null, subject: 'Hello', body: 'Hi there', flow: 'campaign',
  flow_label: 'Spring', sent_at: '2026-12-20T10:00:00Z', status: 'sent', replied_at: null, bounced_at: null, tracking: true, opens: 0, early_opens: 0, first_opened_at: null, last_opened_at: null, labels: [], starred: false, ...over });

test('opens are described without claiming more than is known', () => {
  assert.deepEqual(lib.opensText(MAIL({ tracking: false })), { text: 'Not tracked', tone: 'dim' });
  assert.deepEqual(lib.opensText(MAIL()), { text: 'Not opened', tone: 'dim' });
  assert.deepEqual(lib.opensText(MAIL({ opens: 1 })), { text: 'Opened', tone: 'good' });
  assert.deepEqual(lib.opensText(MAIL({ opens: 4 })), { text: 'Opened 4×', tone: 'good' });
  assert.deepEqual(lib.opensText(MAIL({ opens: 0, early_opens: 2 })), { text: 'Loaded automatically only', tone: 'warn' });
  assert.deepEqual(lib.opensText(MAIL({ tracking: false, opens: 9 })), { text: 'Not tracked', tone: 'dim' });       // an untracked mail never shows a count
});

test('the kind of mail is named, with the campaign when there is one', () => {
  assert.equal(lib.flowName({ flow: 'campaign', flow_label: 'Spring' }), 'Campaign: Spring');
  assert.equal(lib.flowName({ flow: 'autopilot', flow_label: '' }), 'Autopilot');
  assert.equal(lib.flowName({ flow: 'weird', flow_label: '' }), 'weird');
  assert.equal(lib.flowName({ flow: '', flow_label: '' }), 'Mail');
});

test('the list shows the start of the words on one line', () => {
  assert.equal(lib.snippet('Hello\n\n  there,   how are you', 100), 'Hello there, how are you');
  assert.equal(lib.snippet('x'.repeat(200), 20), `${'x'.repeat(19)}…`);
  assert.equal(lib.snippet(null), '');
});

test('a search phrase cannot break out of the filter', () => {
  assert.equal(lib.searchTerm('  pricing   offer '), 'pricing offer');
  assert.equal(lib.searchTerm('a"),subject.eq.(b%_*\\'), 'a subject.eq. b');
  assert.equal(lib.searchTerm('x'.repeat(300)).length, 80);
  assert.equal(lib.searchTerm(''), '');
});

test('a manager\'s team is them and everyone below them, and only managers are teams', () => {
  const e = (id, manager) => ({ user_id: id, email: `${id}@x.test`, is_me: false, manager_id: manager });
  const dir = [e('boss', null), e('lead', 'boss'), e('rep1', 'lead'), e('rep2', 'lead'), e('other', null), e('loner', 'other')];
  assert.deepEqual(lib.teamIds(dir, 'lead').sort(), ['lead', 'rep1', 'rep2']);
  assert.deepEqual(lib.teamIds(dir, 'boss').sort(), ['boss', 'lead', 'rep1', 'rep2']);
  assert.deepEqual(lib.teamIds(dir, 'rep1'), ['rep1']);
  assert.deepEqual(lib.managersOf(dir).map((m) => m.user_id).sort(), ['boss', 'lead', 'other']);
  assert.deepEqual(lib.managersOf([e('a', null), e('b', null)]), []);
});

test('labels are tidied: trimmed, lower case, no duplicates, short, at most ten', () => {
  assert.deepEqual(lib.cleanLabels([' Hot ', 'hot', 'PRICING  asked', '', '  ']), ['hot', 'pricing asked']);
  assert.equal(lib.cleanLabels(['x'.repeat(80)])[0].length, 30);
  assert.equal(lib.cleanLabels(Array.from({ length: 15 }, (_, i) => `l${i}`)).length, 10);
  assert.deepEqual(lib.allLabels([MAIL({ labels: ['b', 'a'] }), MAIL({ labels: ['a', 'c'] })]), ['a', 'b', 'c']);
});

test('the story of a mail is in time order and tells automatic loads apart', () => {
  const events = [{ id: 2, at: '2026-12-20T12:00:00Z', via: 'proxy' }, { id: 1, at: '2026-12-20T10:00:20Z', via: 'early' }, { id: 3, at: '2026-12-21T09:00:00Z', via: 'direct' }];
  const story = lib.timeline(MAIL({ replied_at: '2026-12-21T10:00:00Z', bounced_at: '2026-12-20T10:00:05Z' }), events);
  assert.deepEqual(story.map((s) => s.kind), ['sent', 'bounce', 'auto', 'open', 'open', 'reply']);
  assert.match(story[0].text, /Sent by campaign: spring/);
  assert.match(story[2].text, /probably automatic/);
  assert.match(story[3].text, /proxy/);
});

test('every filter becomes the matching database condition', () => {
  const NOW = Date.parse('2026-12-23T00:00:00Z');
  const run = (over) => {
    globalThis.__calls = [];
    const builder = new Proxy({}, { get: (_t, name) => (...args) => { globalThis.__calls.push([name, ...args]); return builder; } });
    lib.applyQuery(builder, { ...lib.DEFAULT_QUERY, ...over }, NOW);
    return globalThis.__calls;
  };
  assert.deepEqual(run({ days: 7 }), [['gte', 'sent_at', '2026-12-16T00:00:00.000Z']]);
  assert.deepEqual(run({ folder: 'opened' }).slice(1), [['eq', 'tracking', true], ['gt', 'opens', 0]]);
  assert.deepEqual(run({ folder: 'not_opened' }).slice(1), [['eq', 'tracking', true], ['eq', 'opens', 0]]);
  assert.deepEqual(run({ folder: 'replied' }).slice(1), [['not', 'replied_at', 'is', null]]);
  assert.deepEqual(run({ folder: 'bounced' }).slice(1), [['not', 'bounced_at', 'is', null]]);
  assert.deepEqual(run({ folder: 'starred' }).slice(1), [['eq', 'starred', true]]);
  assert.deepEqual(run({ folder: 'untracked' }).slice(1), [['eq', 'tracking', false]]);
  assert.deepEqual(run({ senders: ['a', 'b'], flow: 'sequence', label: ' Hot ' }).slice(1), [['in', 'created_by', ['a', 'b']], ['eq', 'flow', 'sequence'], ['contains', 'labels', ['hot']]]);
  assert.deepEqual(run({ senders: [] }).slice(1), []);
  const search = run({ search: 'price, "now"' }).slice(1)[0];
  assert.equal(search[0], 'or');
  assert.equal(search[1], 'subject.ilike."%price now%",to_email.ilike."%price now%",company_name.ilike."%price now%",body.ilike."%price now%"');
});

test('the mail list asks for one more than it shows to know whether there is more', async () => {
  globalThis.__calls = [];
  globalThis.__reply = () => ({ data: Array.from({ length: 51 }, (_, i) => MAIL({ id: `m${i}` })), error: null });
  const res = await lib.loadMail({ ...lib.DEFAULT_QUERY, limit: 50 });
  assert.equal(res.rows.length, 50);
  assert.equal(res.more, true);
  assert.deepEqual(globalThis.__calls.filter((c) => c[1] === 'order' || c[1] === 'limit').map((c) => c.slice(1)), [['order', 'sent_at', { ascending: false }], ['limit', 51]]);
  globalThis.__reply = () => ({ data: [MAIL()], error: null });
  assert.equal((await lib.loadMail({ ...lib.DEFAULT_QUERY, limit: 50 })).more, false);
  globalThis.__reply = () => ({ data: null, error: { message: 'boom' } });
  await assert.rejects(lib.loadMail(lib.DEFAULT_QUERY), /boom/);
});

test('the switches are read and saved through the database, with opens never on while sharing is off', async () => {
  globalThis.__reply = () => ({ data: [{ enabled: true, track_opens: true }], error: null });
  assert.deepEqual(await lib.loadSettings(), { installed: true, settings: { enabled: true, track_opens: true } });
  globalThis.__reply = () => ({ data: [], error: null });
  assert.deepEqual(await lib.loadSettings(), { installed: true, settings: { enabled: false, track_opens: false } });
  globalThis.__reply = () => ({ data: [{ enabled: false, track_opens: true }], error: null });
  assert.equal((await lib.loadSettings()).settings.track_opens, false);
  globalThis.__reply = () => ({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } });
  assert.equal((await lib.loadSettings()).installed, false);
  globalThis.__calls = [];
  globalThis.__rpc = (name) => ({ data: { enabled: true, track_opens: false }, error: null });
  assert.deepEqual(await lib.saveSettings(true, false), { enabled: true, track_opens: false });
  assert.deepEqual(globalThis.__calls[0], ['rpc', 'company_mail_settings_save', { p_enabled: true, p_track_opens: false }]);
  globalThis.__rpc = () => ({ data: null, error: { message: 'Only an owner or admin can change this.' } });
  await assert.rejects(lib.saveSettings(true, true), /Only an owner or admin/);
});

test('numbers, events, labels and the star use the right requests and say so when they may not', async () => {
  globalThis.__calls = [];
  globalThis.__rpc = () => ({ data: { sent: 3, by_sender: [] }, error: null });
  assert.equal((await lib.loadStats(30)).sent, 3);
  assert.equal(globalThis.__calls[0][1], 'company_mail_stats');
  assert.match(globalThis.__calls[0][2].p_since, /^\d{4}-\d\d-\d\dT/);
  globalThis.__rpc = () => ({ data: null, error: { code: '42883', message: 'function does not exist' } });
  assert.equal(await lib.loadStats(30), null);
  globalThis.__reply = () => ({ data: [{ id: 1, at: 'x', via: 'direct' }], error: null });
  assert.equal((await lib.loadEvents('m1')).length, 1);
  globalThis.__calls = [];
  globalThis.__reply = () => ({ data: [{ id: 'm1' }], error: null });
  await lib.saveLabels('m1', [' Hot ', 'HOT', 'pricing']);
  assert.deepEqual(globalThis.__calls.find((c) => c[1] === 'update').slice(2), [{ labels: ['hot', 'pricing'] }]);
  await lib.saveStar('m1', true);
  globalThis.__reply = () => ({ data: [], error: null });
  await assert.rejects(lib.saveStar('m1', true), /may not change/);                       // nothing was updated: the database refused
});
