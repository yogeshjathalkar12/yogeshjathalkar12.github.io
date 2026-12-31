import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryOps, categoryProblem, countCategories, inCategory, nextTone, validChoice } from '../src/lib/contactCategories.ts';

const list = [{ id: 'k1', name: 'Customer', tone: 'good', sort_order: 0 }, { id: 'k2', name: 'Vendor', tone: 'info', sort_order: 1 }];
const rows = [{ id: 1, category_id: 'k1' }, { id: 2, category_id: 'k2' }, { id: 3, category_id: null }, { id: 4 }, { id: 5, category_id: 'k1' }];

test('one list, looked at one category at a time', () => {
  assert.deepEqual(inCategory(rows, 'all').length, 5);
  assert.deepEqual(inCategory(rows, 'k1').map((r) => r.id), [1, 5]);
  assert.deepEqual(inCategory(rows, 'none').map((r) => r.id), [3, 4]);
  assert.deepEqual(countCategories(rows), { all: 5, none: 2, k1: 2, k2: 1 });
});
test('a category deleted by a colleague falls back to everyone', () => {
  assert.equal(validChoice('gone', list), 'all');
  assert.equal(validChoice('k2', list), 'k2');
  assert.equal(validChoice('none', []), 'none');
});
test('a very long list asks the database the same question', () => {
  assert.deepEqual(categoryOps('all'), []);
  assert.deepEqual(categoryOps('none'), [['is', 'category_id', null]]);
  assert.deepEqual(categoryOps('k1'), [['eq', 'category_id', 'k1']]);
});
test('names', () => {
  assert.equal(categoryProblem('Architect', list), '');
  assert.match(categoryProblem('  ', list), /name/);
  assert.match(categoryProblem(' vendor ', list), /already/);
  assert.equal(categoryProblem('VENDOR', list, 'k2'), '');
  assert.match(categoryProblem('x'.repeat(41), list), /40/);
  assert.equal(nextTone(list), 'warn');
});
