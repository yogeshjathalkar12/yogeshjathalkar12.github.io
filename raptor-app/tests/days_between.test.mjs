import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDays, daysColumn, daysReady, explainDays, PERSON_CAUSED, usualDays, waitingCount } from '../src/lib/daysBetween.ts';

const box = { id: 'a', days_between: 14 };

test('a box holds a number of days, 0 included, or nothing usable', () => {
  assert.deepEqual(['7', ' 15 ', 0, '0', '3.9', '900', '', '  ', 'x', '-1', null].map(cleanDays), [7, 15, 0, 0, 3, 365, null, null, null, null, null]);
});

test('before the database is ready nothing is shown and nothing is sent to it', () => {
  assert.equal(daysReady({ id: 'a' }), false);
  assert.equal(daysReady(undefined), false);
  assert.deepEqual(daysColumn({ id: 'a' }, '7'), {});
  assert.deepEqual(daysColumn(box, null), { days_between: null });
  assert.deepEqual(daysColumn(box, '0'), { days_between: 0 });
});

test('a trigger that answers the person does not wait unless days are chosen', () => {
  assert.equal(usualDays(box, 'trigger', ' Purchase '), 0);
  assert.equal(usualDays(box, 'trigger', 'webinar'), 14);
  assert.equal(usualDays(box, 'campaign', 'purchase'), 14);
  assert.deepEqual(PERSON_CAUSED.slice(0, 3), ['signup', 'purchase', 'cart_abandoned']);
});

test('the words say what will happen', () => {
  assert.match(explainDays('campaign', 1), /last 1 day, this campaign waits/);
  assert.match(explainDays('trigger', 7), /within 3 days, that email is dropped/);
  assert.match(explainDays('sequence', 0), /Everyone gets this sequence/);
  assert.match(explainDays('campaign', null), /Type a number/);
});

test('only pending people whose time has not come are counted as waiting', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const rows = [['pending', '2027-01-02T00:00:00Z'], ['pending', '2026-12-31T00:00:00Z'], ['pending', null], ['sent', '2027-01-02T00:00:00Z']].map(([status, wait_until]) => ({ status, wait_until }));
  assert.equal(waitingCount(rows, now), 1);
  assert.equal(waitingCount(undefined, now), 0);
});
