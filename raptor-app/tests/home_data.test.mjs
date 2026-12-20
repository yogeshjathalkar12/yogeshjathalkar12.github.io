// Run with:  node --test tests/home_data.test.mjs      (from raptor-app/)
// What the web Home says: quiet deals with the real rule, and the pipeline in numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stuckDeals, pipelineSnapshot, STUCK_DAYS } from '../src/lib/homeData.ts';

const stages = [
  { key: 'lead', label: 'New Lead', type: 'open', sort_order: 0 }, { key: 'meeting', label: 'Meeting', type: 'open', sort_order: 1 },
  { key: 'won', label: 'Won', type: 'won', sort_order: 2 }, { key: 'lost', label: 'Lost', type: 'lost', sort_order: 3 },
];
const now = new Date('2026-12-19T10:00:00Z');
const ago = (days) => new Date(now.getTime() - days * 86400000).toISOString();

test('only open deals untouched for the rule count, longest first, and a won or lost deal never does', () => {
  const deals = [
    { id: 'a', title: 'A', stage: 'lead', updated_at: ago(20) }, { id: 'b', title: 'B', stage: 'meeting', updated_at: ago(90) },
    { id: 'c', title: 'C', stage: 'lead', updated_at: ago(3) }, { id: 'd', title: 'D', stage: 'won', updated_at: ago(200) }, { id: 'e', title: 'E', stage: 'lost', updated_at: ago(200) },
  ];
  assert.equal(STUCK_DAYS, 14);
  assert.deepEqual(stuckDeals(deals, stages, now.getTime()).map((d) => [d.title, d.days]), [['B', 90], ['A', 20]]);
  assert.deepEqual(stuckDeals([], stages, now.getTime()), []);
});

test('the pipeline: open deals and money by stage, won this month only, an unknown stage still shown', () => {
  const deals = [
    { id: '1', stage: 'lead', value: 100 }, { id: '2', stage: 'lead', value: '50' }, { id: '3', stage: 'meeting', value: 1000 },
    { id: '4', stage: 'won', value: 700, updated_at: '2026-12-02T00:00:00Z' }, { id: '5', stage: 'won', value: 900, updated_at: '2026-11-20T00:00:00Z' },
    { id: '6', stage: 'lost', value: 5000 }, { id: '7', stage: 'mystery', value: 10 },
  ];
  const p = pipelineSnapshot(deals, stages, now);
  assert.deepEqual({ open: p.open, openValue: p.openValue, wonCount: p.wonCount, wonValue: p.wonValue, total: p.total }, { open: 4, openValue: 1160, wonCount: 1, wonValue: 700, total: 7 });
  assert.deepEqual(p.stages.map((s) => [s.label, s.count, s.value]), [['New Lead', 2, 150], ['Meeting', 1, 1000], ['mystery', 1, 10]]);
  assert.equal(pipelineSnapshot([], stages, now).total, 0);
});
