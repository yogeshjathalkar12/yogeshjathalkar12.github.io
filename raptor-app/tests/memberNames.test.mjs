import test from 'node:test';
import assert from 'node:assert/strict';
import { keepNames, shortName, givenName } from '../src/lib/memberNames.ts';

test('a given name is used everywhere, else one made from the email, never the address', () => {
  assert.equal(shortName('asha.rao@acme.com'), 'Asha Rao');
  assert.equal(shortName('sam+crm@acme.com'), 'Sam');
  assert.equal(shortName(null), 'Someone');
  assert.equal(keepNames([{ email: 'Asha.Rao@acme.com', name: 'Ash' }, { email: 'b@acme.com', name: null }]), true);
  assert.equal(shortName('asha.rao@ACME.com'), 'Ash');
  assert.equal(givenName('b@acme.com'), ''); assert.equal(shortName('b@acme.com'), 'B');
  assert.equal(keepNames([{ email: 'asha.rao@acme.com', name: 'Ash' }]), false);
  keepNames([]); assert.equal(shortName('asha.rao@acme.com'), 'Asha Rao');       // another account on the same computer
});
