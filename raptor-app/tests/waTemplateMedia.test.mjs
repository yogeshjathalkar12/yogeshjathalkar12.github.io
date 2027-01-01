import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// the pure rules of lib/waTemplateMedia.ts, without its database import
const source = fs.readFileSync(new URL('../src/lib/waTemplateMedia.ts', import.meta.url), 'utf8').replace(/^import .*supabaseClient.*$/m, 'const supabase = null;');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { problemWith, storedName } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const bytes = (...b) => new Uint8Array([...b, ...new Array(20).fill(0)]);
const JPG = bytes(0xff, 0xd8, 0xff), PNG = bytes(0x89, 0x50, 0x4e, 0x47), MP4 = bytes(0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70), PDF = new TextEncoder().encode('%PDF-1.7');
const MB = 1048576;

test('what WhatsApp takes is accepted', () => {
  for (const [name, head] of [['a.jpg', JPG], ['A.JPEG', JPG], ['a.png', PNG], ['a.mp4', MP4], ['price list.pdf', PDF]]) assert.equal(problemWith(name, 1000, head), '', name);
  assert.equal(problemWith('a.jpg', 5 * MB, JPG), '');
});
test('anything else is refused with the reason', () => {
  assert.match(problemWith('a.gif', 10, JPG), /JPG or PNG/);
  assert.match(problemWith('jpg', 10, JPG), /JPG or PNG/);
  assert.match(problemWith('a.jpg', 0, JPG), /empty/);
  assert.match(problemWith('a.jpg', 5.2 * MB, JPG), /5\.2 MB.*up to 5 MB/);
  assert.match(problemWith('a.mp4', 17 * MB, MP4), /up to 16 MB/);
  assert.match(problemWith('a.png', 10, JPG), /real PNG/);
});
test('the stored name fits the database rule and keeps its ending', () => {
  for (const name of ['offer.jpg', 'दिवाली.PNG', '../../x.pdf', 'a/b.mp4', `${'x'.repeat(300)}.jpg`]) {
    const out = storedName(name);
    assert.match(out, /^[^/]{1,120}$/, name);
    assert.ok(!out.includes('..'), out);
    assert.match(out, /\.(jpg|png|pdf|mp4)$/);
  }
});
