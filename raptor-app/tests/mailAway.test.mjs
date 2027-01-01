import test from 'node:test';
import assert from 'node:assert/strict';
import { awayBlocked, awayLine, AWAY_TERMS } from '../src/lib/mailAway.ts';

const NOW = Date.parse('2027-01-08T12:00:00Z');
const S = (x = {}) => ({ on: true, address: 'a@b.c', saved: true, pc_seen_at: '2027-01-08T11:58:00Z', read_at: null, problem: null, waiting: 0, sent: 0, ...x });

test('one line says who is doing the work', () => {
  assert.equal(awayLine(S({ on: false }), true, NOW), '');
  assert.match(awayLine(S({ waiting: 1 }), true, NOW), /Your PC is on .* 1 email is kept ready/);
  assert.match(awayLine(S({ pc_seen_at: '2027-01-08T09:00:00Z', waiting: 4, sent: 3 }), true, NOW), /Your PC is off, so our server has taken over\. 4 emails are kept ready online\. 3 sent/);
  assert.match(awayLine(S({ pc_seen_at: null }), false, NOW), /can only read answers/);
  assert.equal(awayLine(S({ problem: 'The password changed.' }), true, NOW), 'The password changed.');
});

test('a mailbox that is not on the account cannot be switched on, but always off', () => {
  assert.match(awayBlocked(S({ on: false, saved: false })), /app password/);
  assert.equal(awayBlocked(S({ on: false })), '');
  assert.equal(awayBlocked(S({ saved: false })), '');
});

test('the terms say that the server signs in, reads, sends and keeps the emails', () => {
  const all = AWAY_TERMS.join(' ');
  for (const word of ['signs in to your mailbox', 'reads new mail', 'kept online', 'password']) assert.ok(all.includes(word), word);
});
