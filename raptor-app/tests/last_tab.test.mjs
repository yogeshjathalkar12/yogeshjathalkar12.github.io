import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { menuTarget, rememberTab } from '../src/lib/lastTab.ts';

test('the menu goes back to the tab you were on, in each section by itself', () => {
  const seen = {};
  assert.equal(menuTarget(seen, '/crm'), '/crm');                 // first time: the section's own first tab
  for (const p of ['/crm', '/crm/companies', '/email/triggers', '/dashboard', '/whatsapp/flows/abc']) rememberTab(seen, p);
  assert.equal(menuTarget(seen, '/crm'), '/crm/companies');
  assert.equal(menuTarget(seen, '/email'), '/email/triggers');
  assert.equal(menuTarget(seen, '/whatsapp'), '/whatsapp/flows');  // the tab, not the one flow
  assert.equal(menuTarget(seen, '/dashboard'), '/dashboard');
});

test('the CRM opens on Deals the first time', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(app, /<Route path="\/crm" element=\{<CrmLayout \/>\}>\s*<Route index element=\{<Navigate to="pipeline" replace \/>\} \/>/);
});
