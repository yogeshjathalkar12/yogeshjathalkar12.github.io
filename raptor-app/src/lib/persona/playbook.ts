// The company's intelligence: all personas put together. For each concern, the answers people actually gave (won deals first); for each
// situation (industry and angle), what the team gets and who does best with it, a person's own rate pulled toward the team's by how little
// they have. Pure arithmetic, with the counts kept beside every figure.
import { answered, rankAnswers, type Answer, type PersonaCard, type SellerRecord } from './build.ts';

export const STRENGTH = 40;          // the same pull the PC's learner uses (raptor/patterns/math_engine.py PERSON_STRENGTH)
export const MIN_TEAM = 10;          // sends in a situation before anything is said about it
export const MIN_PERSON = 5;         // sends of their own before a person can be named as doing best

export interface PlayAnswer extends Answer { person_id: string; name: string }
export interface Move {
  industry: string; angle: string; tries: number; replies: number; team_rate: number;
  best: { person_id: string; name: string; tries: number; replies: number; estimate: number } | null;
}
export interface Playbook { version: 1; built_at: string; people: number; concerns: Record<string, PlayAnswer[]>; moves: Move[] }

export const estimate = (replies: number, tries: number, teamRate: number, strength = STRENGTH) => (replies + strength * teamRate) / (tries + strength);

export function buildPlaybook(cards: PersonaCard[], records: SellerRecord[], now = new Date()): Playbook {
  const names = new Map(cards.map((c) => [c.person_id, c.name]));

  const concerns: Record<string, PlayAnswer[]> = {};
  for (const card of cards) {
    for (const concern of card.talking.concerns) {
      (concerns[concern.kind] ||= []).push(...concern.answers.map((a) => ({ ...a, person_id: card.person_id, name: card.name })));
    }
  }
  for (const kind of Object.keys(concerns)) concerns[kind] = rankAnswers(concerns[kind]).slice(0, 8);

  const cells = new Map<string, { industry: string; angle: string; tries: number; replies: number; people: Map<string, { tries: number; replies: number }> }>();
  const byPerson = new Map<string, SellerRecord[]>();
  for (const r of records) byPerson.set(r.person_id, [...(byPerson.get(r.person_id) || []), r]);
  for (const [person, theirs] of byPerson) {
    for (const { send, replied } of answered(theirs)) {
      if (!send.angle) continue;
      const industry = send.industry || 'Any industry';
      const k = `${industry}|${send.angle}`;
      const cell = cells.get(k) || { industry, angle: send.angle, tries: 0, replies: 0, people: new Map() };
      const mine = cell.people.get(person) || { tries: 0, replies: 0 };
      cell.tries += 1;
      mine.tries += 1;
      if (replied) { cell.replies += 1; mine.replies += 1; }
      cell.people.set(person, mine);
      cells.set(k, cell);
    }
  }
  const moves: Move[] = [...cells.values()].filter((c) => c.tries >= MIN_TEAM).map((c) => {
    const teamRate = c.replies / c.tries;
    const ranked = [...c.people.entries()].filter(([, p]) => p.tries >= MIN_PERSON)
      .map(([person_id, p]) => ({ person_id, name: names.get(person_id) || 'Someone', tries: p.tries, replies: p.replies, estimate: estimate(p.replies, p.tries, teamRate) }))
      .sort((a, b) => b.estimate - a.estimate);
    // somebody is named only when they do better than the team as a whole, and there was somebody else to compare with
    const best = ranked.length && c.people.size > 1 && ranked[0].estimate > teamRate ? ranked[0] : null;
    return { industry: c.industry, angle: c.angle, tries: c.tries, replies: c.replies, team_rate: teamRate, best };
  }).sort((a, b) => b.team_rate - a.team_rate || b.tries - a.tries).slice(0, 60);

  return { version: 1, built_at: now.toISOString(), people: cards.length, concerns, moves };
}
