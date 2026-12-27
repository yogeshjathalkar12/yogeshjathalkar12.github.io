// Shoonya's own usage page: node --test tests/usage.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { csv, goingQuiet, newestFirst, NONE, rateText, replyRate, sorted, stuck, totals, trend } from '../src/lib/usage.ts';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const ago = (d) => new Date(NOW - d * 86400000).toISOString();
const counts = (sent, answered = 0, more = {}) => ({ ...NONE, sent, answered, ...more });
const done = { profile: true, mailbox: true, prospects: true, email: true, reply: true, autopilot: false, ai_sdr: false };
const co = (name, now, before = null, more = {}) => ({ id: name, name, plan: 'Core', people: 1, since: ago(60).slice(0, 10), last_active: ago(1), pcs: 1, version: '0.1.28', ai: 'ready', reported: true, now, before, won: 0, won_before: 0, steps: done, ...more });

test('a rate needs 30 emails; below that the plain count is shown', () => {
  assert.equal(replyRate(counts(29, 29)), null);
  assert.equal(rateText(counts(29, 3)), '3 of 29');
  assert.equal(rateText(counts(30, 3)), '10.0%');
  assert.equal(rateText(NONE), '');
});

test('one lucky email never puts a company on top', () => {
  const list = sorted([co('Lucky', counts(1, 1)), co('Low', counts(100, 2)), co('Best', counts(40, 8)), co('Busy', counts(20, 0)), co('New', null)], 'rate');
  assert.deepEqual(list.map((c) => c.name), ['Best', 'Low', 'Busy', 'Lucky', 'New']);
  assert.deepEqual(sorted([co('b', counts(1)), co('a', counts(5))], 'sent').map((c) => c.name), ['a', 'b']);
  assert.deepEqual(sorted([co('b', null), co('a', null)], 'name').map((c) => c.name), ['a', 'b']);
});

test('the trend says nothing when there is nothing to compare with', () => {
  assert.equal(trend(5, 0), null);
  assert.deepEqual(trend(100, 98), { way: 'same', text: 'about the same' });
  assert.equal(trend(150, 100).text, '+50%');
  assert.deepEqual(trend(20, 100), { way: 'down', text: '−80%' });
});

test('going quiet: much less work than before, or not opened for two weeks; a steady or new company is not listed', () => {
  const list = goingQuiet([co('Steady', counts(50), counts(60)), co('Fell', counts(10), counts(100)), co('Stopped', null, counts(40)), co('Away', counts(3), null, { last_active: ago(20) }),
    co('Tiny', null, counts(4)), co('Never', null, null, { last_active: ago(40), steps: { ...done, email: false } })], NOW);
  assert.deepEqual(list.map((x) => x.company.name), ['Fell', 'Stopped', 'Away']);
  assert.match(list[1].why, /^Nothing this period, 40/);
});

test('stuck: the first missing step, and it never claims what it cannot know', () => {
  const no = { ...done, email: false, reply: false };
  const list = stuck([co('Fine', counts(5)), co('Box', null, null, { steps: { ...no, mailbox: false }, since: ago(5).slice(0, 10) }), co('Old', null, null, { steps: { ...no, profile: false }, reported: false, version: '0.1.27', since: ago(9).slice(0, 10) }),
    co('Web', null, null, { steps: no, version: null, reported: false }), co('Today', null, null, { steps: no, since: ago(1).slice(0, 10) })], NOW);
  assert.deepEqual(list.map((x) => [x.company.name, x.why]), [['Box', 'Has no mailbox connected yet'], ['Old', 'Unknown: their PC (0.1.27) does not send counts yet'], ['Web', 'Has not opened the PC app']]);
});

test('totals, versions and the export', () => {
  const t = totals([co('a', counts(5, 1), null, { won: 2, people: 3 }), co('b', counts(7), counts(2), { last_active: null })], 30, NOW);
  assert.deepEqual([t.now.sent, t.before.sent, t.won, t.people, t.companies, t.active], [12, 2, 2, 4, 2, 1]);
  assert.deepEqual(newestFirst([{ version: 'unknown' }, { version: '0.1.9' }, { version: '0.1.28' }]).map((v) => v.version), ['0.1.28', '0.1.9', 'unknown']);
  const text = csv([co('=HYPERLINK("x")', counts(5, 1))]);
  assert.ok(text.split('\r\n')[1].startsWith(`"'=HYPERLINK(""x"")","Core"`));
});
