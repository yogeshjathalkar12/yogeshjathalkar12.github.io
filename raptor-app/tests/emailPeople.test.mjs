// One People list for email: node --test tests/emailPeople.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_FILTERS, inGroup, isPick, joinHistory, joinPeople, matches, pickTag, readPasted, values } from '../src/lib/emailPeople.ts';

const NOW = Date.parse('2027-01-02T10:00:00Z');
const ago = (d) => new Date(NOW - d * 86400000).toISOString();
const contact = (id, email, more = {}) => ({ id, name: `Person ${id}`, email, tags: [], companies: { name: 'Acme', city: 'Pune' }, ...more });
const people = joinPeople(
  [contact('1', 'New@x.test'), contact('2', 'silent@x.test', { tags: ['vip'] }), contact('3', 'talked@x.test', { assignee_id: 'u2', category_id: 'k1' }), contact('4', ''),
    contact('5', 'stop@x.test'), contact('6', 'nonsense'), contact('7', 'later@x.test', { next_contact_on: '2027-02-01' }), contact('8', 'NEW@x.test ', { tags: ['twin'] }), contact('9', 'due@x.test', { next_contact_on: '2027-01-02' })],
  [{ contact_id: '3', stage: 'lead' }, { contact_id: '2', stage: 'won' }, { contact_id: '8', stage: 'lead' }], ['lead', 'meeting'],
  [{ email: 'only@x.test', first_name: 'Ravi', tags: ['fair', 'People: old, 2026'] }, { email: 'silent@x.test', first_name: 'Other' }],
  { 'silent@x.test': { sent: ago(3) }, 'talked@x.test': { sent: ago(60), replied: ago(40) }, 'stop@x.test': { sent: ago(1), blocked: 'stopped' } }, '2027-01-02');
const who = (key, days = 30) => people.filter((p) => inGroup(p, key, days, NOW)).map((p) => p.key).sort();

test('everybody is there once, from both lists', () => {
  assert.equal(people.length, 9);
  const twin = people.find((p) => p.key === 'new@x.test');
  assert.deepEqual([twin.contactId, twin.tags, twin.stages], ['1', ['twin'], ['lead']]);
  assert.deepEqual([people.find((p) => p.key === 'silent@x.test').inCrm, people.find((p) => p.key === 'only@x.test').inCrm], [true, false]);
  assert.deepEqual(people.find((p) => p.key === 'only@x.test').tags, ['fair']);              // earlier picks are not shown as tags
});

test('the gaps', () => {
  assert.deepEqual(who('can'), ['due@x.test', 'new@x.test', 'only@x.test', 'silent@x.test', 'talked@x.test']);
  assert.deepEqual(who('never'), ['due@x.test', 'new@x.test', 'only@x.test']);
  assert.deepEqual(who('noreply'), ['silent@x.test']);
  assert.deepEqual(who('quiet'), ['talked@x.test']);
  assert.deepEqual(who('quiet', 50), []);                                                    // they answered 40 days ago
  assert.deepEqual(who('deal'), ['new@x.test', 'talked@x.test']);
  assert.deepEqual(who('noemail'), ['id:4']);
  assert.deepEqual(who('blocked'), ['later@x.test', 'nonsense', 'stop@x.test']);
});

test('nobody who may not be emailed is ever in a group a campaign starts from', () => {
  for (const key of ['can', 'never', 'noreply', 'quiet', 'deal']) assert.ok(people.filter((p) => inGroup(p, key, 0, NOW)).every((p) => !p.blocked && p.email));
});

test('filters and their choices', () => {
  const f = (more) => people.filter((p) => matches(p, { ...NO_FILTERS, ...more })).length;
  assert.deepEqual([f({}), f({ where: 'only' }), f({ where: 'crm' }), f({ tag: 'vip' }), f({ owner: 'u2' }), f({ category: 'k1' }), f({ stage: 'lead' }), f({ city: 'pune' }), f({ words: 'ravi' })], [9, 1, 8, 1, 1, 1, 2, 8, 1]);
  assert.deepEqual(values(people, (p) => p.tags), ['fair', 'twin', 'vip']);
});

test('the PC and the cloud together: the latest date, and a stop anywhere is a stop', () => {
  const h = joinHistory({ a: { sent: ago(5), blocked: 'stopped' } }, { a: { sent: ago(2), replied: ago(1), blocked: 'bounced' }, b: { sent: ago(1) } });
  assert.deepEqual(h.a, { sent: ago(2), replied: ago(1), blocked: 'stopped' });
  assert.equal(h.b.sent, ago(1));
});

test('pasted people in the shapes people paste', () => {
  const { people: got, bad } = readPasted('Name, Email, Company\nAsha Rao, asha@x.test, Acme\nRavi <ravi@x.test>\n"Meera", MEERA@x.test\na@x.test; b@x.test\nasha@x.test\nno address here\n\n');
  assert.deepEqual(got.map((p) => p.email), ['asha@x.test', 'ravi@x.test', 'meera@x.test', 'a@x.test', 'b@x.test']);
  assert.deepEqual([got[0].first_name, got[0].last_name, got[0].company, got[1].first_name, got[2].first_name], ['Asha', 'Rao', 'Acme', 'Ravi', 'Meera']);
  assert.deepEqual(bad, ['no address here']);
});

test('every pick has its own name, short enough for the database', () => {
  const tag = pickTag('Open deal, no recent email and a very long name indeed', new Date(2027, 0, 2, 9, 5, 7));
  assert.ok(isPick(tag) && tag.endsWith('2027-01-02 09:05:07') && tag.length <= 80);
});
