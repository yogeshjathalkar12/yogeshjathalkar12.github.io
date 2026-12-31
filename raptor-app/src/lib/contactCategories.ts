// lib/contactCategories.ts
// Every contact is in at most one category the company made itself: Customer, Contractor, Vendor... (db/migrations/2026-12-31_a_contact_categories.sql).
// One list of people, looked at one category at a time. The phone app uses the same table.
import type { Op } from './largeList.ts';

export interface ContactCategory { id: string; name: string; tone: string; sort_order: number; created_by?: string | null; every_days?: number | null }

export const TONES: [tone: string, label: string, colour: string][] = [
  ['accent', 'Purple', 'var(--purple)'], ['good', 'Green', 'var(--green)'], ['warn', 'Orange', 'var(--amber)'],
  ['info', 'Blue', 'var(--blue)'], ['bad', 'Red', 'var(--red)'], ['plain', 'Grey', 'var(--dim)'],
];
export const toneColour = (tone?: string | null) => (TONES.find(([t]) => t === tone) || TONES[5])[2];

/** 'all', 'none' (no category) or a category's id. One that was deleted meanwhile counts as 'all'. */
export const validChoice = (choice: string, list: ContactCategory[]) => (choice === 'none' || list.some((c) => c.id === choice) ? choice : 'all');
export const inCategory = <T extends { category_id?: string | null }>(rows: T[], choice: string): T[] =>
  (choice === 'all' ? rows : rows.filter((r) => (r.category_id || 'none') === choice));
export function countCategories(rows: { category_id?: string | null }[]): Record<string, number> {
  const out: Record<string, number> = { all: rows.length, none: 0 };
  for (const r of rows) { const k = r.category_id || 'none'; out[k] = (out[k] || 0) + 1; }
  return out;
}
/** The same choice for a list so long that the database does the filtering. */
export const categoryOps = (choice: string): Op[] => (choice === 'all' ? [] : [choice === 'none' ? ['is', 'category_id', null] : ['eq', 'category_id', choice]]);

/** How often to speak to the people of a category, in days. null = no reminders. */
export const RHYTHMS: [days: number | null, label: string][] = [[null, 'No reminders'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month'], [60, 'Every 2 months'], [90, 'Every 3 months'], [180, 'Every 6 months']];
export const rhythmChoices = (now: number | null | undefined) => (!now || RHYTHMS.some(([n]) => n === now) ? RHYTHMS : [...RHYTHMS, [now, `Every ${now} days`] as [number, string]]);

/** Why a name cannot be used, or ''. */
export function categoryProblem(name: string, list: ContactCategory[], own?: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) return 'Give it a name.';
  if (n.length > 40) return 'Use at most 40 characters.';
  return list.some((c) => c.id !== own && c.name.toLowerCase() === n.toLowerCase()) ? `There is already a category called ${n}.` : '';
}
/** A colour nobody uses yet, else the first. */
export const nextTone = (list: ContactCategory[]) => (['good', 'warn', 'info', 'accent', 'bad', 'plain'].find((t) => !list.some((c) => c.tone === t)) || 'accent');
