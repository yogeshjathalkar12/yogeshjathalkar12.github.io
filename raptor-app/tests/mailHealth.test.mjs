// Shoonya's mailbox and domain health: node --test tests/mailHealth.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftStop, draftWarning, levelOf, reasons, worstFirst } from '../src/lib/mailHealth.ts';

const co = (more = {}) => ({
  id: 'x', name: 'X', sent_7: 40, bounced_7: 0, most_in_a_day: 10, sent_30: 160, bounced_30: 0, answered_30: 5, sent_3_weeks_before: 120, opted_out_30: 0, complaints_7: 0, complaints_30: 0,
  mailboxes: 1, daily_limit: 20, free_mail: false, paused: [], mx: 'pass', spf: 'pass', dkim: 'pass', dmarc: 'pass', listed: false, checked_at: '2027-01-01T00:00:00Z', counted: true, warned_at: null, warnings: 0, ...more,
});
const level = (more) => levelOf(co(more));
const why = (more) => reasons(co(more)).map((r) => r.why).join(' | ');

test('a healthy company has nothing to say, and nothing known is not "fine"', () => {
  assert.equal(level(), 'fine');
  assert.equal(level({ sent_7: 0, sent_30: 0, sent_3_weeks_before: 0, most_in_a_day: 0, checked_at: null, mx: null, spf: null, dkim: null, dmarc: null, listed: null }), 'unknown');
  assert.equal(level({ spf: null, dkim: null, listed: null }), 'fine');      // could not be told is never a problem
});

test('bounces: 2% is a warning, 5% is serious, a handful of emails says nothing', () => {
  assert.equal(level({ sent_7: 100, bounced_7: 1 }), 'fine');
  assert.equal(level({ sent_7: 100, bounced_7: 2 }), 'watch');
  assert.equal(level({ sent_7: 100, bounced_7: 5 }), 'act');
  assert.equal(level({ sent_7: 4, bounced_7: 2, sent_30: 10, bounced_30: 3, sent_3_weeks_before: 6 }), 'fine');
  assert.match(why({ sent_7: 5, bounced_7: 1, sent_30: 50, bounced_30: 4, sent_3_weeks_before: 45 }), /8\.0% bounced \(4 of 50, 30 days\)/);
});

test('spam complaints, opt-outs, a pause, a blocklist', () => {
  assert.equal(level({ complaints_30: 1 }), 'watch');
  assert.equal(level({ complaints_30: 2 }), 'act');
  assert.equal(level({ complaints_30: 2, sent_30: 1000 }), 'watch');
  assert.match(why({ opted_out_30: 4 }), /2\.5% asked not to be emailed/);
  assert.equal(level({ paused: ['sign_in'] }), 'watch');
  assert.equal(level({ paused: ['blocked'] }), 'act');
  assert.equal(level({ paused: ['something new'] }), 'watch');
  assert.equal(level({ listed: true }), 'act');
});

test('too much mail: per mailbox, from a free address, a sudden jump', () => {
  assert.match(why({ most_in_a_day: 80 }), /80 emails in one day from one mailbox/);
  assert.equal(why({ most_in_a_day: 80, mailboxes: 2 }), '');
  assert.match(why({ most_in_a_day: 30, free_mail: true }), /free address/);
  assert.match(why({ sent_7: 90, sent_3_weeks_before: 60 }), /Sudden jump: 90 emails this week, about 20/);
  assert.equal(why({ sent_7: 90, sent_3_weeks_before: 0 }), '');               // just started: nothing to compare with
});

test('domain records and silence; silence only where replies are counted', () => {
  assert.match(why({ spf: 'warn', dmarc: 'warn' }), /Domain set-up: SPF, DMARC/);
  assert.equal(level({ dmarc: 'warn' }), 'watch');
  assert.equal(level({ spf: 'fail' }), 'act');
  assert.equal(level({ spf: 'fail', sent_30: 0, sent_7: 0, sent_3_weeks_before: 0 }), 'watch');
  assert.match(why({ answered_30: 0 }), /No reply to 160 emails/);
  assert.equal(why({ answered_30: 0, counted: false }), '');
});

test('worst first, and the notice says what to do', () => {
  const list = worstFirst([co({ name: 'Fine' }), co({ name: 'Watch', dmarc: 'warn' }), co({ name: 'Act', listed: true, dmarc: 'warn' })]);
  assert.deepEqual(list.map((r) => [r.h.name, r.level]), [['Act', 'act'], ['Watch', 'watch'], ['Fine', 'fine']]);
  const d = draftWarning(list[0].why);
  assert.match(d.title, /needs attention now/);
  assert.match(d.body, /blocklist[\s\S]*DMARC[\s\S]*service\.raptor@/);
  const all = draftWarning(reasons(co({ listed: true, paused: ['blocked', 'bounces', 'sign_in'], sent_7: 100, bounced_7: 50, complaints_30: 9, opted_out_30: 20, most_in_a_day: 900, spf: 'fail', answered_30: 0 })));
  assert.ok(all.body.length <= 1500 && all.title.length <= 120);
});

test('the words for a stop name what was found and say nothing is deleted', () => {
  const text = draftStop([{ tell: 'Too many emails bounced.', fix: 'Clean the list.' }]);
  assert.ok(text.includes('Too many emails bounced. Clean the list.') && text.includes('Nothing is deleted'));
  assert.ok(!draftStop([]).includes('undefined') && draftStop([]).length < 1500);
});
