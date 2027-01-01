import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMAIL_SECTION, WHATSAPP_SECTION, pagesOf, tabOf, whatsappHelp } from '../src/lib/sectionTabs.ts';
import { tabHelp } from '../src/lib/emailTabs.ts';
import { figuresText, peopleText } from '../src/lib/waFigures.ts';
import { actionText, kindOf, personState, stepTitle, waitText } from '../src/lib/stepWords.ts';
import { templateProblem } from '../src/lib/waTemplateRules.ts';

const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('every page of Email and WhatsApp is still reachable, has a help line and a real route', () => {
  for (const [section, help] of [[EMAIL_SECTION, tabHelp], [WHATSAPP_SECTION, whatsappHelp]]) {
    const paths = pagesOf(section).map((p) => p.path);
    assert.equal(new Set(paths).size, paths.length);
    for (const p of paths) {
      assert.ok(help(p), `${p} has no help line`);
      assert.ok(app.includes(`path="${p.split('/').pop()}"`), `${p} has no route`);
    }
  }
  assert.equal(pagesOf(EMAIL_SECTION).length, 9);
  assert.equal(pagesOf(WHATSAPP_SECTION).length, 7);
});

test('the tab of a page is found, also for a page below it', () => {
  assert.equal(tabOf(EMAIL_SECTION, '/email/triggers').name, 'Automations');
  assert.equal(tabOf(WHATSAPP_SECTION, '/whatsapp/flows/abc').name, 'Automations');
  assert.equal(tabOf(EMAIL_SECTION, '/email'), undefined);
});

test('figures of a broadcast', () => {
  const f = { broadcast_id: 'b', total: 200, waiting: 160, sent: 40, failed: 1, left_out: 2, delivered: 38, read: 20, answered: 4 };
  assert.equal(figuresText(f), '40 of 200 sent, 38 delivered (95%), 20 read (50%), 4 answered (10%), 1 failed, 2 left out (asked to stop)');
  assert.equal(figuresText(undefined), 'not sent yet');
  assert.equal(figuresText({ ...f, sent: 0, failed: 0, left_out: 0 }), '0 of 200 sent');
  assert.match(peopleText(1), /^the 1 person/);
  assert.match(peopleText(null), /^everyone/);
});

test('steps and people of a mixed sequence', () => {
  assert.equal(stepTitle({ subject: 'Hello' }), 'Hello');
  assert.equal(stepTitle({ channel: 'whatsapp', wa_template: 'price_list' }), 'WhatsApp: price_list');
  assert.equal(stepTitle({ channel: 'call' }), 'Call them');
  assert.equal(kindOf({ channel: 'something new' }), 'email');
  assert.deepEqual([0, 1, 24, 36, 72].map(waitText), ['at once', 'after 1 hour', 'after 1 day', 'after 36 hours', 'after 3 days']);
  const now = Date.parse('2027-01-01T10:00:00Z');
  assert.equal(personState({ status: 'active', current_step: 1, next_send_at: '2027-01-01T09:00:00Z' }, 3, now), 'Step 2 of 3, due now');
  assert.equal(personState({ status: 'active', current_step: 1, wait_task_id: 't' }, 3, now), 'Waiting for your call');
  assert.equal(personState({ status: 'stopped', current_step: 1, stop_reason: 'They answered' }, 3, now), 'Stopped: They answered');
  assert.equal(actionText({ status: 'skipped', note: 'no phone number' }), 'Skipped: no phone number');
});

test('a template Raptor cannot fill in is refused before Meta does', () => {
  const t = { name: 'a', language: 'en', category: null, body: '', variables: 1, file: null, special: false };
  assert.equal(templateProblem(t, false), '');
  assert.match(templateProblem({ ...t, variables: 2 }, false), /2 blanks/);
  assert.match(templateProblem({ ...t, file: 'document' }, false), /PDF/);
  assert.equal(templateProblem({ ...t, file: 'document' }, true), '');
  assert.match(templateProblem({ ...t, special: true }, true), /cannot fill/);
});
