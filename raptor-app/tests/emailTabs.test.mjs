import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMAIL_TAB_HELP, everyoneText, goesToEveryone, tabHelp } from '../src/lib/emailTabs.ts';

test('every Email tab has its own explanation', () => {
  const layout = fs.readFileSync(new URL('../src/layouts/EmailLayout.tsx', import.meta.url), 'utf8');
  const tabs = [...layout.matchAll(/path: '\/email\/(\w+)'/g)].map((m) => m[1]);
  assert.ok(tabs.length >= 9);
  assert.deepEqual(tabs.filter((t) => !tabHelp(`/email/${t}`)), []);
  assert.deepEqual(Object.keys(EMAIL_TAB_HELP).filter((t) => !tabs.includes(t)), []);
  assert.equal(tabHelp('/email'), '');
});

test('everyone means no segment and no tag, also when the tag is only spaces', () => {
  assert.deepEqual([{}, { audience_tag: '  ' }, { segment_id: null, audience_tag: null }, { segment_id: 's' }, { audience_tag: 'vip' }].map(goesToEveryone), [true, true, true, false, false]);
  assert.match(everyoneText(1200), /all 1,200 people/);
  assert.match(everyoneText(1), /the 1 person/);
  assert.match(everyoneText(null), /^everyone/);
});
