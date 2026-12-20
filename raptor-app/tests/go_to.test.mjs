// Run with:  node --test tests/go_to.test.mjs      (from raptor-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchDestinations } from '../src/lib/goToMatch.ts';

const list = [
  { label: 'Home', group: 'Page', path: '/dashboard', keywords: 'today' },
  { label: 'Dashboard', group: 'CRM', path: '/crm/dashboard' },
  { label: 'Forecast', group: 'CRM', path: '/crm/forecast' },
  { label: 'Needs attention', group: 'CRM', path: '/crm/attention' },
  { label: 'Recycle bin', group: 'CRM', path: '/crm/trash' },
  { label: 'Email: Campaigns', group: 'Email', path: '/email/campaigns' },
  { label: 'Campaigns', group: 'CRM', path: '/crm/campaigns' },
];
const found = (q) => matchDestinations(q, list).map((d) => d.path);

test('typing finds a screen by the start of any of its words, best first', () => {
  assert.equal(found('fore')[0], '/crm/forecast');
  assert.equal(found('bin')[0], '/crm/trash');
  assert.equal(found('needs att')[0], '/crm/attention');
  assert.equal(found('today')[0], '/dashboard');                    // a keyword
  assert.deepEqual(found('campaigns'), ['/crm/campaigns', '/email/campaigns']);   // the label that starts with it first
});
test('a typed word that matches nothing finds nothing, and an empty box lists the first few', () => {
  assert.deepEqual(found('zzz'), []);
  assert.deepEqual(found('forecast zzz'), []);
  assert.equal(matchDestinations('', list, 3).length, 3);
});
