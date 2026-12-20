// Practising on the concerns real customers raised, in their own words, then comparing with what teammates really answered. The checks are
// plain rules about habits (acknowledge first, ask, keep it short, do not give the price away), not a judgement of whether it would win.
import type { Playbook, PlayAnswer } from './playbook.ts';
import { OBJECTION_NAMES } from '../calls/measuresView.ts';

export interface Round { kind: string; name: string; asked: string; best: PlayAnswer[] }
export interface Check { label: string; ok: boolean; why: string }

const MAX_WORDS = 80;
const ACKNOWLEDGE = /\b(i hear you|i understand|understood|that makes sense|makes sense|fair (point|enough|question)|good (point|question)|great question|i get (it|that)|you('| a)re right|totally|absolutely|i can see|thanks for (saying|raising|being))\b|समझ|सही बात/i;
const GIVEAWAY = /\b(discount|cheaper|reduce the price|lower the price|knock .{0,12} off|free of (cost|charge)|waive)\b|छूट/i;

/** One round per concern the team has answered, the customer's own words as the question. */
export function rounds(book: Playbook | null): Round[] {
  if (!book) return [];
  return Object.entries(book.concerns).filter(([, answers]) => answers.length).flatMap(([kind, answers]) => {
    const asked = [...new Set(answers.map((a) => a.asked).filter(Boolean))];
    return asked.map((words) => ({ kind, name: OBJECTION_NAMES[kind] || kind, asked: words, best: answers.slice(0, 3) }));
  });
}

export function checkAnswer(answer: string, kind: string): Check[] {
  const text = answer.trim();
  const count = text ? text.split(/\s+/).length : 0;
  const first = text.split(/(?<=[.!?।])\s+/).slice(0, 2).join(' ');
  const out: Check[] = [
    { label: 'Acknowledged first', ok: ACKNOWLEDGE.test(first), why: 'Start by showing you heard the concern before answering it.' },
    { label: 'Asked something', ok: /[?？]/.test(text), why: 'A question finds out what is really behind the concern.' },
    { label: 'Kept it short', ok: count > 4 && count <= MAX_WORDS, why: `Say it in under ${MAX_WORDS} words, then let them speak.` },
  ];
  if (kind === 'price') out.push({ label: 'Did not give the price away', ok: !GIVEAWAY.test(text), why: 'Offering a discount at the first push tells them the price was soft.' });
  return out;
}
