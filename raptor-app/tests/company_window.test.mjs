import test from 'node:test';
import assert from 'node:assert/strict';
import { isSaved, likeText, likeness, suggest } from '../src/lib/companySuggest.ts';
import { addDetail, detailProblem, readMore, removeDetail, webAddress } from '../src/lib/moreDetails.ts';

const list = ['Nyati Group', 'Nyati Technologies', 'Acme Corp', 'Big Acme', 'Tata Motors', 'नयाती समूह', 'AT&T'].map((name, i) => ({ id: String(i), name }));
const names = (typed) => suggest(typed, list).map((c) => c.name);

test('typing offers the saved companies, the closest first', () => {
  assert.deepEqual(names('nya'), ['Nyati Group', 'Nyati Technologies']);
  assert.deepEqual(names('acme'), ['Acme Corp', 'Big Acme']);
  assert.deepEqual(names('group'), ['Nyati Group']);
  assert.deepEqual(names('नया'), ['नयाती समूह']);
  assert.deepEqual(names('at&t'), ['AT&T']);
  assert.deepEqual(names(''), []);
  assert.deepEqual(names('zzz'), []);
});
test('a slip in the spelling still finds it, a different name does not', () => {
  assert.deepEqual(names('Nyabi').slice(0, 1), ['Nyati Group']);
  assert.ok(names('Nyati Techologies').includes('Nyati Technologies'));
  assert.equal(likeness('Nova Steel', 'Nyati Group'), 0);
});
test('search signs mean themselves, and an exact name counts as saved', () => {
  assert.equal(likeText('50%_a\\b'), '50\\%\\_a\\\\b');
  assert.ok(isSaved(' nyati group ', list)); assert.ok(!isSaved('Nyati', list));
});

const base = { email: 'info@a.com', phone: null, website_url: 'https://www.a.com/', address: '', custom_fields: { f1: 'kept' } };
const d = (kind, value, label = '') => ({ kind, value, label });
test('the first one goes in the normal box, further ones beside it, nothing else is lost', () => {
  assert.deepEqual(addDetail('companies', base, d('phone', ' +91 98765 43210 ')), { phone: '+91 98765 43210' });
  const one = addDetail('companies', base, d('email', 'accounts@a.com', 'Accounts'));
  assert.deepEqual(one, { custom_fields: { f1: 'kept', more: [d('email', 'accounts@a.com', 'Accounts')] } });
  const two = addDetail('companies', { ...base, ...one }, d('address', 'Baner, Pune', 'Pune office'));
  assert.equal(two.custom_fields.more.length, 2);
  assert.deepEqual(addDetail('contacts', { custom_fields: null }, d('address', 'Home')).custom_fields.more, [d('address', 'Home')]);
  const left = removeDetail({ ...base, ...two }, d('email', 'accounts@a.com', 'Accounts'));
  assert.deepEqual(left.custom_fields, { f1: 'kept', more: [d('address', 'Baner, Pune', 'Pune office')] });
  assert.deepEqual(removeDetail({ ...base, ...one }, d('email', 'accounts@a.com', 'Accounts')), { custom_fields: { f1: 'kept' } });
});
test('the same one twice and wrong ones are refused in plain words', () => {
  assert.throws(() => addDetail('companies', base, d('email', 'INFO@a.com')), /already saved/);
  assert.throws(() => addDetail('companies', base, d('website', 'a.com')), /already saved/);
  for (const [k, v] of [['email', 'a b@c.d'], ['email', 'x@y.com, z@y.com'], ['phone', '12'], ['website', 'javascript:alert(1)'], ['website', 'data:text/html,x'], ['website', 'hello'], ['address', ' ']]) assert.ok(detailProblem(k, v), `${k} ${v}`);
  assert.equal(detailProblem('phone', '+44 20 7946 0000 ext 12'), '');
});
test('only real web addresses open', () => {
  assert.equal(webAddress('a.com/x'), 'https://a.com/x'); assert.equal(webAddress('http://a.com'), 'http://a.com/');
  assert.equal(webAddress('a.com:8080'), 'https://a.com:8080/');
  assert.equal(webAddress('JavaScript:alert(1)'), ''); assert.equal(webAddress('https://u:p@a.com'), '');
});
test('a damaged list is read as far as it can be', () => {
  assert.deepEqual(readMore({ more: [null, { kind: 'x', value: 'a' }, { kind: 'email', value: 5 }, { kind: 'email', value: 'a@b.co' }] }), [d('email', 'a@b.co')]);
  assert.deepEqual(readMore('x'), []); assert.deepEqual(readMore(null), []);
});
