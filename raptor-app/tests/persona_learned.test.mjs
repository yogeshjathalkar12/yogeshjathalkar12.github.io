// What the company model learned, as the web Personas page words it (src/lib/persona/learned.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { driverLine, gapLine, habitsLine, recipeLine, concernLine, habitValue } from '../src/lib/persona/learned.ts';

test('habits, drivers and gaps say the value, the team value, the size and the evidence', () => {
  assert.equal(habitValue('their_talk', 0.62), '62%');
  assert.equal(habitsLine(null), 'No work by this person in the company model yet.');
  assert.equal(habitsLine({ prospects: 210, positives: 40, rate: 0.19, words: 190, followup_days: 9, their_talk: null }),
    'Contacted 210 prospects, 40 answered with interest. Usual email 190 words, follows up after 9 days, prospects talk – of their calls.');
  assert.equal(driverLine({ habit: 'words', name: 'Email length (words)', theirs: 190, team: 130, effect: -0.084, prospects: 210 }),
    "Email length (words): 190 words against the team's usual 130 words. Estimated to cost them 8.4 points of chance (210 prospects).");
  assert.equal(gapLine({ habit: 'followup_days', name: 'Days before following up', theirs: 9, best: 3, effect: null }),
    'Days before following up: 9 days; the people who do best: 3 days.');
});

test('a recipe says how often it worked, who used it, and what came up on its calls', () => {
  const r = { id: 'r1', text: 'email, then call', group_name: 'Clinics', worked: 3, tries: 5, rate: 0.6, email_only: false,
    people: [{ person_id: 'a', name: 'Asha', times: 2 }], replayed: { prospects: 4, worked: 1 } };
  assert.equal(recipeLine(r), 'Worked 3 of 5 tries with Clinics (60%). Used by Asha. Followed again with 4 prospects: 1 answered with interest.');
  assert.equal(concernLine({ kind: 'price', times: 2, answer: { name: 'Asha', quote: 'We start small' } }, { price: 'Price' }),
    'Price came up 2 times. Asha answers it: “We start small”');
});
