import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, againAfter, againChoices, dayOf, everyOf, loadPeopleToday, peopleToday, resultRow, saveResult } from '../src/lib/contactToday.ts';
import { chatName, chatState, dueAt, inFolder, kindOf, mapLink, matchesChat, sortChats, thread, windowLeft } from '../src/lib/waChat.ts';

const NOW = new Date(2026, 11, 31, 11, 0);
const ago = (days, h = 0) => new Date(NOW.getTime() - days * 86400000 - h * 3600000).toISOString();
const CATS = [{ id: 'cust', name: 'Customer', every_days: 14 }, { id: 'vend', name: 'Vendor', every_days: 60 }, { id: 'other', name: 'Other', every_days: null }];
const c = (id, more = {}) => ({ id, name: id, category_id: 'cust', assignee_id: 'me', last_interaction_at: null, next_contact_on: null, contact_every: null, ...more });
const list = (contacts, more = {}, limit) => peopleToday({ contacts, chats: [], tasks: [], rhythms: CATS, me: 'me', ...more }, NOW, limit);

test('who comes up, in which order', () => {
  const chats = [{ id: 'v2', contact_phone: '2348', crm_contact_id: null, wa_name: 'Chidi', waiting_since: ago(0, 1), assigned_agent_id: null },
    { id: 'v1', contact_phone: '2349', crm_contact_id: 'Ada', waiting_since: ago(0, 5), assigned_agent_id: 'me' },
    { id: 'v3', contact_phone: '2340', crm_contact_id: null, waiting_since: ago(1), assigned_agent_id: 'somebody else' }];
  const { people, more } = list([c('Ada', { last_interaction_at: ago(0, 5) }), c('Dated', { next_contact_on: '2026-12-29', last_interaction_at: ago(9) }), c('Late', { last_interaction_at: ago(20) }),
    c('Later', { last_interaction_at: ago(50) }), c('Fine', { last_interaction_at: ago(3) }), c('Vendor', { category_id: 'vend', last_interaction_at: ago(20) }), c('Never'), c('Not mine', { assignee_id: 'x' })], { chats });
  assert.deepEqual(people.map((p) => [p.name, p.kind]), [['Ada', 'reply'], ['Chidi', 'reply'], ['Dated', 'date'], ['Later', 'rhythm'], ['Late', 'rhythm'], ['Never', 'new']]);
  assert.equal(people[0].why, 'Waiting for your WhatsApp answer for 5 h');
  assert.equal(people[2].why, 'You planned to speak 2 days ago');
  assert.equal(people[4].why, 'Last contact 20 days ago, usually every 14 days');
  assert.equal(more, 0);
});

test('a chosen date waits for its day, is used up by speaking, and goes before the rhythm', () => {
  assert.equal(list([c('a', { next_contact_on: '2027-01-02', last_interaction_at: ago(90) })]).people.length, 0);
  assert.equal(list([c('a', { next_contact_on: '2026-12-31', last_interaction_at: ago(0, 1) })]).people.length, 0);
  assert.equal(list([c('a', { next_contact_on: '2026-12-01', last_interaction_at: ago(20) })]).people[0].kind, 'rhythm');
  assert.equal(list([c('a', { next_contact_on: '2026-12-31', category_id: null })]).people[0].why, 'You planned to speak today');
});

test('own rhythm, never, tasks and the daily limit', () => {
  assert.equal(everyOf(c('a', { contact_every: 0 }), CATS), null);
  assert.equal(everyOf(c('a', { contact_every: 3 }), CATS), 3);
  assert.equal(everyOf(c('a', { category_id: 'other' }), CATS), null);
  assert.equal(list([c('a', { contact_every: 0 }), c('b', { category_id: null })]).people.length, 0);
  assert.equal(list([c('a')], { tasks: [{ id: 't', contact_id: 'a', due_at: ago(-2) }] }).people.length, 0);
  assert.equal(list([c('a', { next_contact_on: '2026-12-31' })], { tasks: [{ id: 't', contact_id: 'a', due_at: ago(-2) }] }).people.length, 1);
  const many = Array.from({ length: 40 }, (_, i) => c(`p${i}`, { last_interaction_at: ago(20 + i) }));
  const out = list(many);
  assert.deepEqual([out.people.length, out.more, out.people[0].name], [15, 25, 'p39']);
});

test('days are calendar days here, also at the end of a month', () => {
  assert.equal(addDays(NOW, 1), '2027-01-01');
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(list([c('a', { last_interaction_at: new Date(2026, 11, 17, 23, 50).toISOString() })]).people.length, 1);
  assert.equal(list([c('a', { last_interaction_at: new Date(2026, 11, 18, 0, 10).toISOString() })]).people.length, 0);
});

test('afterwards', () => {
  assert.equal(againChoices(14, NOW)[0].label, 'As usual, in 14 days');
  assert.equal(againChoices(null, NOW)[0].label, 'No reminder');
  assert.equal(againChoices(14, NOW).find((x) => x.key === againAfter('no_answer')).date, '2027-01-01');
  assert.deepEqual(resultRow('k', 'whatsapp', 'sent', ' price list '), { contact_id: 'k', type: 'whatsapp', direction: 'outbound', content: 'WhatsApp: message sent. price list' });
});

// a stand-in for the database that writes down every question
function fakeDb(answer) {
  const asked = [];
  const from = (table) => {
    const q = { table, calls: [] };
    asked.push(q);
    const proxy = new Proxy({}, { get: (_t, k) => (k === 'then' ? (ok, no) => Promise.resolve(answer(q)).then(ok, no) : (...a) => { q.calls.push([k, ...a]); return proxy; }) });
    return proxy;
  };
  return { from, asked };
}
test('only the people it can bring up are read, and a missing WhatsApp part does not stop the list', async () => {
  const db = fakeDb((q) => {
    if (q.table === 'contact_categories') return { data: CATS };
    if (q.table === 'whatsapp_conversations') return { data: null, error: { code: '42703' } };
    if (q.table === 'tasks') return { data: [] };
    if (q.calls.some((x) => x[0] === 'gte')) return { count: 4 };
    return { data: q.calls.some((x) => x[0] === 'lt' && x[2] === new Date(2026, 11, 18).toISOString()) ? [c('Late', { last_interaction_at: ago(20) })] : [] };
  });
  const data = await loadPeopleToday(db, 'me', NOW);
  assert.deepEqual([data.contacts.map((x) => x.id), data.chats, data.done], [['Late'], [], 4]);
  for (const q of db.asked.filter((x) => x.table === 'contacts')) assert.ok(q.calls.some((x) => x[0] === 'limit' || x[2]?.head), 'every read of contacts is limited');
  await assert.rejects(loadPeopleToday(fakeDb(() => ({ error: new Error('down') })), 'me', NOW));
});
test('saving says so when the contact could not be changed', async () => {
  const ok = fakeDb((q) => ({ data: q.table === 'contacts' ? [{ id: 'k' }] : null }));
  await saveResult(ok, 'k', 'call', 'spoke', '', '2027-01-08', NOW);
  assert.deepEqual(ok.asked[1].calls[0], ['update', { last_interaction_at: NOW.toISOString(), next_contact_on: '2027-01-08' }]);
  await assert.rejects(saveResult(fakeDb(() => ({ data: [] })), 'k', 'call', 'spoke', '', null, NOW), /may not change/);
});

const chat = (more = {}) => ({ id: 'v', contact_phone: '2348031234567', status: 'waiting', last_message_at: ago(0, 2), waiting_since: ago(0, 2), assigned_agent_id: 'me', unread_count: 1, ...more });
test('chats: names, folders, waiting and the 24 hours', () => {
  assert.equal(chatName(chat()), '+2348031234567');
  assert.equal(chatName(chat({ wa_name: 'Ada', contacts: { name: 'Ada Obi' } })), 'Ada Obi');
  assert.equal(chatName(chat({ contact_phone: 'NG.99' })), 'WhatsApp user');
  assert.deepEqual(['waiting', 'mine', 'open', 'done'].map((f) => inFolder(chat(), f, 'me')), [true, true, true, false]);
  assert.deepEqual(['waiting', 'mine', 'open', 'done'].map((f) => inFolder(chat({ status: 'resolved' }), f, 'me')), [false, false, false, true]);
  assert.deepEqual(chatState(chat(), NOW), { text: 'Waiting 2 h', tone: 'bad' });
  assert.deepEqual(sortChats([chat({ id: 'a', waiting_since: ago(1) }), chat({ id: 'b', waiting_since: ago(2) })], 'waiting').map((x) => x.id), ['b', 'a']);
  assert.ok(matchesChat(chat(), '0803 123') && matchesChat(chat({ wa_name: 'Ada' }), 'ada') && !matchesChat(chat(), 'zed'));
  assert.equal(windowLeft(chat(), NOW), null);
  assert.equal(windowLeft({ last_inbound_at: ago(2) }, NOW).open, false);
  assert.match(windowLeft({ last_inbound_at: ago(0, 21) }, NOW).text, /another 3 h/);
});
test('a conversation: days, ticks, kinds', () => {
  const e = (id, event_type, more = {}) => ({ id, event_type, direction: event_type === 'received' ? 'inbound' : 'outbound', created_at: ago(0, 1), body_text: id, ...more });
  const lines = thread([e('2', 'sent', { provider_message_id: 'w' }), e('x', 'delivered', { provider_message_id: 'w' }), e('y', 'read', { provider_message_id: 'w' }), e('1', 'received', { created_at: ago(3) }), e('1', 'received', { created_at: ago(3) }), e('3', 'sent_app', { created_at: ago(0) })], NOW);
  assert.deepEqual(lines.map((l) => [l.message.id, !!l.day, l.status]), [['1', true, ''], ['2', true, 'Read'], ['3', false, 'Sent']]);
  assert.equal(lines[1].day, 'Today');
  assert.equal(kindOf({ message_type: 'audio', media: { voice: true } }), 'Voice note');
  assert.equal(mapLink({ message_type: 'location', body_text: 'Site B, Ikeja, 6.5,3.3' }), 'https://www.google.com/maps/search/?api=1&query=6.5,3.3');
  assert.equal(dueAt('2027-01-08', NOW), new Date(2027, 0, 8, 10).toISOString());
  assert.equal(dueAt('2026-12-31', NOW), new Date(NOW.getTime() + 3600000).toISOString());
});
