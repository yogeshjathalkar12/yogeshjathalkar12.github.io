// Seller personas: what is worked out from a person's work, the company playbook put together from them, and the handover.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCard, howTheyHandle, answered, repeatedPhrases, MIN_RESULTS } from '../src/lib/persona/build.ts';
import { buildPlaybook, estimate } from '../src/lib/persona/playbook.ts';
import { rounds, checkAnswer } from '../src/lib/persona/practice.ts';
import { personaMarkdown, handoverMarkdown, startHere } from '../src/lib/persona/markdown.ts';

const PRIYA = 'p', RAJ = 'r';
const NOW = new Date('2026-12-08T00:00:00Z');

let n = 0;
const send = (person, company, over = {}) => ({
  person_id: person, kind: 'email_sent', channel: 'email', company_name: company, contact: `a@${company.toLowerCase()}.test`, industry: 'software',
  angle: 'roi', subject: 'Quick question', body: 'Hi Asha,\nI noticed your team is hiring fast.\nWould a short call on Tuesday suit you?\nThanks\nPriya',
  happened_at: new Date(Date.UTC(2026, 10, 1, 10, n++)).toISOString(), ...over,
});
const reply = (person, company) => send(person, company, { kind: 'email_reply', angle: null, subject: 'Re: Quick question', body: 'Yes, tell me more' });

const call = (person, id, deal, answer) => ({
  id, created_by: person, company_name: 'Globex', started_at: '2026-11-20T10:00:00Z', duration_seconds: 600, deal_id: deal,
  segments: [{ who: 'Speaker 2', text: 'That is too expensive for us' }, { who: 'You', text: answer }, { who: 'Speaker 2', text: 'Fair point' }],
  metrics: { version: 1, reliability: 'measured', lines: 3, duration: 600, talk: { rep_share: 0.4 }, questions: { count: 6, lines: [] }, next_step: { mentioned: true },
    longest_monologue: { seconds: 40 }, objections: [{ line: 0, kind: 'price', phrase: 'too expensive', acknowledged: true }] },
  writeup: { next_step: { text: 'Send the revised quote on Friday' } },
});

const sources = (records, calls = [], deals = [], tasks = []) => ({
  records, calls, deals, tasks, companyName: (id) => ({ c1: 'Globex', c2: 'Initech' }[id] || ''), outcomeOf: (s) => (s === 'won' || s === 'lost' ? s : 'open'),
});

test('a persona is built only from that person\'s own work', () => {
  const records = [send(PRIYA, 'Globex'), send(PRIYA, 'Initech'), send(RAJ, 'Hooli'), reply(PRIYA, 'Globex')];
  const card = buildCard(PRIYA, 'Priya', sources(records), NOW);
  assert.equal(card.counts.emails, 2);
  assert.equal(card.counts.replies, 1);
  assert.ok(!card.customers.some((c) => c.company === 'Hooli'));
});

test('writing habits come from what they really sent, and what they delete from drafts', () => {
  const draft = 'Hi Asha,\nI hope this email finds you well. I noticed your team is hiring fast.';
  const records = ['A', 'B', 'C', 'D', 'E'].map((c) => send(PRIYA, c, { draft_body: draft }));
  const w = buildCard(PRIYA, 'Priya', sources(records), NOW).writing;
  assert.deepEqual(w.openings, ['I noticed your team is hiring fast.']);
  assert.deepEqual(w.closings, ['Would a short call on Tuesday suit you?']);
  assert.ok(w.avoids.includes('i hope this email finds you well'));
  assert.equal(w.exclamations, 'never');
  assert.equal(w.edited_share, 1);
  assert.ok(w.median_words > 10 && w.median_words < 30);
});

test('their phrases are whole sentences, never a greeting or a customer\'s name', () => {
  const mail = 'Hi Asha,\nWe help teams onboard in days. We help Globex teams move.\nThanks';
  assert.deepEqual(repeatedPhrases([mail, mail, mail], new Set(['globex'])), ['We help teams onboard in days.']);
  assert.deepEqual(repeatedPhrases([mail, mail, mail], new Set(['globex']), ['We help teams onboard in days.']), []);
});

test('a reply counts for the send before it, once', () => {
  const out = answered([send(PRIYA, 'A'), reply(PRIYA, 'A'), reply(PRIYA, 'A'), send(PRIYA, 'B')]);
  assert.deepEqual(out.map((o) => o.replied), [true, false]);
});

test('a reply rate is shown only with enough behind it', () => {
  const few = buildCard(PRIYA, 'Priya', sources([send(PRIYA, 'A'), reply(PRIYA, 'A')]), NOW).results;
  assert.equal(few[0].rate, null);
  const many = Array.from({ length: MIN_RESULTS }, (_, i) => send(PRIYA, `Co${i}`));
  assert.equal(buildCard(PRIYA, 'Priya', sources(many), NOW).results[0].rate, 0);
});

test('what they said to a concern is quoted, with how the deal ended', () => {
  const deals = [{ id: 'd1', title: 'Globex', stage: 'won', value: 500, company_id: 'c1', assignee_id: PRIYA }];
  const card = buildCard(PRIYA, 'Priya', sources([], [call(PRIYA, 'k1', 'd1', 'I hear you. What would a month of delay cost your team?')], deals), NOW);
  const [concern] = card.talking.concerns;
  assert.equal(concern.name, 'Price');
  assert.equal(concern.answers[0].quote, 'I hear you. What would a month of delay cost your team?');
  assert.equal(concern.answers[0].outcome, 'won');
  assert.equal(card.counts.won_value, 500);
  assert.equal(howTheyHandle(card, 'they say the price is too high')[0].concern, 'Price');
  assert.deepEqual(howTheyHandle(card, 'weather'), []);
});

test('a call where nobody knows which voice was ours gives no quotes', () => {
  const unclear = call(PRIYA, 'k2', null, 'Some words that may not be ours at all');
  unclear.metrics.reliability = 'unknown';
  assert.deepEqual(buildCard(PRIYA, 'Priya', sources([], [unclear]), NOW).talking.concerns, []);
});

test('the handover lists open deals, tasks and what was agreed', () => {
  const deals = [{ id: 'd1', title: 'Globex renewal', stage: 'proposal', value: 900, company_id: 'c1', assignee_id: PRIYA }];
  const tasks = [{ id: 't1', title: 'Send security answers', due_at: '2026-12-10T00:00:00Z', assignee_id: PRIYA, deal_id: 'd1' }];
  const card = buildCard(PRIYA, 'Priya', sources([send(PRIYA, 'Globex')], [call(PRIYA, 'k1', 'd1', 'Let me send you the revised numbers today')], deals, tasks), NOW);
  const text = handoverMarkdown(card);
  assert.match(text, /Open deal: Globex renewal \(proposal, 900\)/);
  assert.match(text, /Still to do: Send security answers \(due 2026-12-10\)/);
  assert.match(text, /Agreed on the last call: Send the revised quote on Friday/);
  assert.match(personaMarkdown(card), /# How Priya sells/);
  assert.match(startHere(card, new Date('2026-11-30T10:00:00Z'))[0], /^Globex: a deal at proposal worth 900, 1 thing promised, last contact 10 days ago\. Agreed: Send the revised quote on Friday$/);
  assert.match(text, /### Start here/);
});

test('someone who left keeps the deals and tasks that were theirs then', () => {
  const deals = [{ id: 'd1', title: 'Globex renewal', stage: 'proposal', value: 900, company_id: 'c1', assignee_id: RAJ }, { id: 'd2', title: 'Initech', stage: 'won', value: 100, company_id: 'c2', assignee_id: RAJ }];
  const tasks = [{ id: 't1', title: 'Send security answers', assignee_id: PRIYA, deal_id: 'd1' }];
  const src = { ...sources([], [], deals, tasks), held: { [PRIYA]: { deals: ['d1', 'd2'], tasks: ['t1'] } } };
  const card = buildCard(PRIYA, 'Priya', src, NOW);
  assert.equal(card.counts.deals_won, 1);
  assert.match(handoverMarkdown(card), /Open deal: Globex renewal/);
  assert.match(handoverMarkdown(card), /Send security answers/);
});

test('their CRM notes travel with the handover, and nobody else\'s', () => {
  const src = { ...sources([send(PRIYA, 'Globex')]), notes: [
    { created_by: PRIYA, type: 'note', content: 'Their finance head signs off in April', created_at: '2026-11-21T00:00:00Z', company: 'Globex' },
    { created_by: RAJ, type: 'note', content: 'Raj wrote this', created_at: '2026-11-22T00:00:00Z', company: 'Globex' },
  ] };
  const text = handoverMarkdown(buildCard(PRIYA, 'Priya', src, NOW));
  assert.match(text, /finance head signs off in April/);
  assert.doesNotMatch(text, /Raj wrote this/);
});

test('a person\'s rate is pulled toward the team\'s when they have little', () => {
  assert.ok(Math.abs(estimate(3, 10, 0.05) - 0.1) < 1e-9);
  assert.ok(estimate(300, 1000, 0.05) > 0.28);
});

test('the playbook names who does best only with enough sends and someone to compare with', () => {
  const records = [];
  for (let i = 0; i < 20; i += 1) { records.push(send(PRIYA, `P${i}`)); if (i < 8) records.push(reply(PRIYA, `P${i}`)); }
  for (let i = 0; i < 20; i += 1) { records.push(send(RAJ, `R${i}`)); if (i < 1) records.push(reply(RAJ, `R${i}`)); }
  const cards = [buildCard(PRIYA, 'Priya', sources(records, [call(PRIYA, 'k1', null, 'What would a month of delay cost your team?')]), NOW), buildCard(RAJ, 'Raj', sources(records), NOW)];
  const book = buildPlaybook(cards, records, NOW);
  assert.equal(book.moves.length, 1);
  assert.equal(book.moves[0].best.name, 'Priya');
  assert.ok(book.moves[0].best.estimate < 8 / 20);                       // pulled toward the team's rate
  assert.equal(book.concerns.price[0].name, 'Priya');
  const practice = rounds(book);
  assert.deepEqual([practice[0].name, practice[0].asked], ['Price', 'That is too expensive for us']);
  assert.deepEqual(checkAnswer('I hear you. What would a month of delay cost your team?', 'price').map((c) => c.ok), [true, true, true, true]);
  assert.deepEqual(checkAnswer('We can give a discount', 'price').map((c) => c.ok), [false, false, true, false]);
  assert.deepEqual(rounds(null), []);
  const alone = buildPlaybook([cards[0]], records.filter((r) => r.person_id === PRIYA), NOW);
  assert.equal(alone.moves[0].best, null);
});
