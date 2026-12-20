// What the company's own model learned on a PC (raptor/brain/seller_insight.py, recipes.py), shared through the cloud by an owner/admin's PC
// (db/migrations/2026-12-10_b_brain_sharing.sql). Pure wording, tested in tests/persona_learned.test.mjs.

export interface Habits { prospects: number; positives: number; rate: number | null; words: number | null; followup_days: number | null; their_talk: number | null }
export interface Driver { habit: string; name: string; theirs: number; team: number; effect: number; prospects: number }
export interface Gap { habit: string; name: string; theirs: number; best: number; effect: number | null }
export interface Learned {
  habits: Habits | null;
  drivers: { ready: boolean; reason: string; drivers?: Driver[] };
  coaching: { ready: boolean; reason: string; gaps?: Gap[]; example?: { name: string; opening: string } | null };
  in_model: boolean;
}
export interface RecipeConcern { kind: string; times: number; answer: { name: string; quote: string } | null }
export interface Recipe {
  id: string; text: string; group_name: string | null; worked: number; tries: number; rate: number | null;
  people: { person_id: string; name?: string; times: number }[]; email_only: boolean;
  calls?: { concerns: RecipeConcern[] } | null; replayed?: { prospects: number; worked: number };
}

export function habitValue(habit: string, v: number | null | undefined): string {
  if (v === null || v === undefined) return '–';
  if (habit === 'their_talk') return `${Math.round(v * 100)}%`;
  if (habit === 'followup_days') return `${Math.round(v * 10) / 10} days`;
  return `${Math.round(v)} words`;
}

const points = (x: number) => `${Math.round(Math.abs(x) * 1000) / 10} points`;

export function habitsLine(h: Habits | null): string {
  if (!h) return 'No work by this person in the company model yet.';
  return `Contacted ${h.prospects} prospects, ${h.positives} answered with interest. Usual email ${habitValue('words', h.words)}, follows up after ${habitValue('followup_days', h.followup_days)}, prospects talk ${habitValue('their_talk', h.their_talk)} of their calls.`;
}

export function driverLine(d: Driver): string {
  return `${d.name}: ${habitValue(d.habit, d.theirs)} against the team's usual ${habitValue(d.habit, d.team)}. Estimated to ${d.effect > 0 ? 'add' : 'cost them'} ${points(d.effect)} of chance (${d.prospects} prospects).`;
}

export function gapLine(g: Gap): string {
  const effect = g.effect === null || g.effect === undefined ? '' : ` Estimated effect on their results: ${g.effect > 0 ? '+' : '-'}${points(g.effect)}.`;
  return `${g.name}: ${habitValue(g.habit, g.theirs)}; the people who do best: ${habitValue(g.habit, g.best)}.${effect}`;
}

export const NOT_YET: Record<string, string> = {
  too_few: 'Not enough prospects contacted by this person yet.',
  no_model: "The company's model has not learned from your outcomes yet.",
  already_best: 'This person already does as well as anyone on the team.',
  no_one_to_compare: 'No one else has enough prospects to compare with yet.',
};

export function recipeLine(r: Recipe): string {
  const where = r.group_name ? ` with ${r.group_name}` : '';
  const who = r.people.length ? ` Used by ${r.people.map((p) => p.name || 'a teammate').join(', ')}.` : '';
  const again = r.replayed && r.replayed.prospects ? ` Followed again with ${r.replayed.prospects} prospects: ${r.replayed.worked} answered with interest.` : '';
  return `Worked ${r.worked} of ${r.tries} tries${where} (${Math.round((r.rate || 0) * 100)}%).${who}${again}`;
}

export function concernLine(c: RecipeConcern, names: Record<string, string> = {}): string {
  const what = names[c.kind] || c.kind.replace(/_/g, ' ');
  return `${what} came up ${c.times} time${c.times === 1 ? '' : 's'}${c.answer ? `. ${c.answer.name} answers it: “${c.answer.quote}”` : ''}`;
}
