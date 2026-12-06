// Run with:  node --test tests/relayAttachments.test.mjs      (from raptor-app/)
// src/lib/relayAttachments.ts: the same rules as the desktop engine's attachment library, checked before an upload. No network: Supabase is replaced by a small fake.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-att-'));
const uploads = [];
fs.writeFileSync(path.join(dir, 'supabaseClient.mjs'), `export const supabase = { storage: { from: (b) => ({ upload: async (p, f, o) => { globalThis.__uploads.push([b, p, o]); return { error: globalThis.__uploadError || null }; }, remove: async (ps) => { globalThis.__removed = ps; return {}; } }) } };`);
globalThis.__uploads = uploads;
const src = fs.readFileSync(new URL('../src/lib/relayAttachments.ts', import.meta.url), 'utf8').replace("'./supabaseClient'", "'./supabaseClient.mjs'");
fs.writeFileSync(path.join(dir, 'relayAttachments.mjs'), ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText);
const lib = await import(pathToFileURL(path.join(dir, 'relayAttachments.mjs')).href);

const bytes = (...xs) => Uint8Array.from(xs);
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj');
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0);
const file = (name, content, size) => ({ name, size: size ?? content.length, slice: () => ({ arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength) }) });

test('names are made safe and keep their extension', () => {
  assert.equal(lib.cleanName('../../etc/Price list (v2).PDF'), 'Price list (v2).pdf');
  assert.equal(lib.cleanName('C:\\Users\\x\\a<b>.png'), 'ab.png');
  assert.equal(lib.cleanName('  ..  '), 'file');
});

test('only real business files are accepted, by name AND by content', () => {
  assert.equal(lib.problemWith('Case study.pdf', 5000, PDF), '');
  assert.equal(lib.problemWith('logo.PNG', 5000, PNG), '');
  assert.match(lib.problemWith('run.exe', 100, bytes(0x4d, 0x5a)), /cannot be attached/);
  assert.match(lib.problemWith('page.html', 100, PDF), /cannot be attached/);
  assert.match(lib.problemWith('fake.pdf', 100, bytes(0x4d, 0x5a, 0x90, 0)), /does not look like a real PDF/);
  assert.match(lib.problemWith('fake.png', 100, PDF), /does not look like a real PNG/);
  assert.match(lib.problemWith('empty.pdf', 0, PDF), /empty/);
  assert.match(lib.problemWith('big.pdf', 11 * 1048576, PDF), /The most for one file is 10 MB/);
  assert.equal(lib.problemWith('notes.txt', 20, new TextEncoder().encode('plain words')), '');
  assert.match(lib.problemWith('bin.txt', 20, bytes(0x61, 0, 0x62)), /does not look like/);
});

test('the limits for one email: five files and twenty megabytes', () => {
  const five = Array.from({ length: 5 }, (_, i) => ({ path: `u/${i}/a.pdf`, name: 'a.pdf', size: 100, mime: 'application/pdf' }));
  assert.match(lib.problemWith('six.pdf', 100, PDF, five), /At most 5/);
  const heavy = [{ path: 'u/1/a.pdf', name: 'a.pdf', size: 15 * 1048576, mime: 'application/pdf' }];
  assert.match(lib.problemWith('more.pdf', 8 * 1048576, PDF, heavy), /over 20 MB/);
});

test('an upload goes into the person\'s own folder of the private bucket and returns the entry the campaign saves', async () => {
  const out = await lib.uploadRelayFile('user-1', file('Case study.pdf', PDF), []);
  assert.equal(out.error, undefined);
  assert.match(out.file.path, /^user-1\/[0-9a-f-]{36}\/Case study\.pdf$/);
  assert.deepEqual({ name: out.file.name, size: out.file.size, mime: out.file.mime }, { name: 'Case study.pdf', size: PDF.length, mime: 'application/pdf' });
  assert.deepEqual(uploads.at(-1).slice(0, 1), ['relay-attachments']);
  assert.equal(uploads.at(-1)[2].upsert, false);
  const bad = await lib.uploadRelayFile('user-1', file('run.exe', bytes(0x4d, 0x5a)), []);
  assert.match(bad.error, /cannot be attached/);
  assert.equal(uploads.length, 1);                                                      // nothing was uploaded for the refused one
  globalThis.__uploadError = { message: 'offline' };
  assert.match((await lib.uploadRelayFile('user-1', file('a.pdf', PDF), [])).error, /could not be uploaded/);
  globalThis.__uploadError = null;
});

test('removing files asks the bucket to delete exactly those paths', async () => {
  await lib.removeRelayFiles([{ path: 'u/1/a.pdf', name: 'a.pdf', size: 1, mime: '' }]);
  assert.deepEqual(globalThis.__removed, ['u/1/a.pdf']);
  globalThis.__removed = null;
  await lib.removeRelayFiles([]);
  assert.equal(globalThis.__removed, null);
  assert.equal(lib.sizeText(2400000), '2.3 MB');
  assert.equal(lib.sizeText(90000), '88 KB');
});
