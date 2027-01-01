// What to follow in the news, from the company profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const src = fs.readFileSync(new URL('../src/pages/connections/hub/newsTopics.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { newsTopics } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const dna = { company_name: 'Falcon', industry: 'Sales software and services for B2B teams', competitors: ['Apollo: a database', { name: 'Acme Interiors' }, 'X'] };

test('a one-word name is searched together with what the company sells', () => {
  assert.deepEqual(newsTopics(dna).map((t) => t.search), ['"Falcon" Sales software B2B', '"Apollo" Sales software B2B', '"Acme Interiors"', 'Sales software B2B']);
});
test('what is followed already is not offered again', () => {
  assert.equal(newsTopics(dna, ['"apollo" sales software b2b']).some((t) => t.label === 'Apollo'), false);
});
test('no real profile, no ideas', () => {
  for (const p of [null, {}, { company_name: 'Sentinel Systems', industry: 'x' }, { ...dna, is_template: true }]) assert.deepEqual(newsTopics(p), []);
  assert.equal(newsTopics({ company_name: 'Falcon' })[0].search, '"Falcon"');
});
