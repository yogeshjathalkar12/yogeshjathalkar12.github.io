import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { trainingOpen, trainingSteps } from '../src/lib/training.ts';

const none = { contact: false, call: false, deal: false, task: false, tick: false, phone: false, mailbox: false, email: false, whatsapp: false, team: false };
const keys = (a, ...rest) => trainingSteps(a, ...rest).map((s) => s.key);

test('each app and each role sees its own steps', () => {
  const member = { lead: false, hidden: false, done: none };
  assert.deepEqual(keys(member, 'web'), ['contact', 'call', 'deal', 'task', 'tick', 'mailbox', 'email', 'phone']);
  assert.deepEqual(keys({ ...member, lead: true }, 'pc'), ['contact', 'call', 'deal', 'task', 'tick', 'email', 'phone', 'whatsapp', 'team']);
  assert.deepEqual(keys({ ...member, lead: true }, 'phone'), ['contact', 'call', 'deal', 'task', 'tick']);
  assert.deepEqual(keys({ ...member, lead: true }, 'web', false), ['contact', 'call', 'deal', 'task', 'tick', 'phone', 'team']);      // a free plan is not sent to a locked page
});

test('a step the database does not know is left out, and the card goes away when it is done or hidden', () => {
  const a = { lead: false, hidden: false, done: { contact: true, deal: false } };
  assert.deepEqual(keys(a, 'web'), ['contact', 'deal']);
  assert.equal(trainingOpen(a, trainingSteps(a, 'web')), true);
  assert.equal(trainingOpen({ ...a, hidden: true }, trainingSteps(a, 'web')), false);
  const all = { ...a, done: { contact: true } };
  assert.equal(trainingOpen(all, trainingSteps(all, 'web')), false);
  assert.equal(trainingOpen(null, trainingSteps(null, 'web')), false);
});

test('every web address exists', () => {
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  for (const s of trainingSteps({ lead: true, hidden: false, done: none }, 'web')) {
    if (s.to.startsWith('http')) continue;
    const last = s.to.split('/').pop();
    assert.ok(app.includes(`path="${last}"`) || app.includes(`path="/${last}"`), s.to);
  }
});
