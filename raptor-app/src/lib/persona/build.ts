// A seller's persona, worked out from what they did while selling (docs/SELLER_PERSONA_PLAN.md in the desktop repo). Pure counting and
// quoting: no AI, nothing invented, and a figure with too little behind it says so instead of guessing. Used by the web app and the PC app,
// so the persona of someone who has left can still be rebuilt from the company's records.
import { figures, type Figures } from '../calls/team.ts';
import { OBJECTION_NAMES, type Measures } from '../calls/measuresView.ts';

export const MIN_RESULTS = 10;          // sends in a situation before a reply rate is shown for it
const MAX_ANSWERS = 5;
const MAX_CUSTOMERS = 200;

export interface SellerRecord {
  id?: string; person_id: string; kind: 'email_sent' | 'email_reply' | 'message_sent'; channel: string; company_name: string;
  contact?: string | null; industry?: string | null; activity?: string | null; angle?: string | null;
  subject?: string | null; body?: string | null; draft_body?: string | null; meta?: any; happened_at: string;
}
export interface Segment { who: string; text: string; at?: number | null }
export interface SellerCall {
  id: string; created_by: string | null; company_name?: string | null; started_at: string; duration_seconds: number | null;
  deal_id?: string | null; segments?: Segment[] | null; metrics?: Measures | null; writeup?: any;
}
export interface SellerDeal {
  id: string; title: string; stage: string; value: number | null; company_id?: string | null; assignee_id?: string | null; created_by?: string | null;
}
export interface SellerTask { id: string; title: string; due_at?: string | null; done_at?: string | null; assignee_id?: string | null; deal_id?: string | null }
export interface Held { deals: string[]; tasks: string[] }
export interface SellerNote { created_by: string | null; type: string; content: string; created_at: string; company: string }
export interface Sources {
  records: SellerRecord[]; calls: SellerCall[]; deals: SellerDeal[]; tasks: SellerTask[];
  held?: Record<string, Held | null | undefined>;     // for someone who left: what was theirs then, since removal handed it to others
  notes?: SellerNote[];                              // CRM notes, meetings and logged calls, with who wrote them
  companyName: (id: string | null | undefined) => string;
  outcomeOf: (stage: string) => 'won' | 'lost' | 'open';
}

export interface Answer { quote: string; asked: string; company: string; call_id: string; at: string; outcome: 'won' | 'lost' | 'open' | null; acknowledged: boolean }
export interface Result { industry: string; angle: string; tries: number; replies: number; rate: number | null }
export interface Customer {
  company: string; last_at: string | null; last_what: string; open_deals: Array<{ title: string; value: number; stage: string }>;
  open_tasks: Array<{ title: string; due_at: string | null }>; next_step: string; notes: string[];
}
export interface PersonaCard {
  version: 1; person_id: string; name: string; built_at: string;
  period: { from: string | null; to: string | null };
  counts: { emails: number; replies: number; messages: number; calls: number; deals_won: number; deals_lost: number; won_value: number };
  sold_to: Array<{ industry: string; sends: number }>;
  writing: { median_words: number | null; openings: string[]; closings: string[]; phrases: string[]; avoids: string[]; exclamations: 'never' | 'sometimes' | null; edited_share: number | null };
  talking: { figures: Figures; concerns: Array<{ kind: string; name: string; heard: number; answers: Answer[] }> };
  working: { channels: Array<{ channel: string; sends: number }>; days: Array<{ day: string; sends: number }>; angles: Array<{ angle: string; sends: number }>; follow_up_days: number | null };
  results: Result[];
  customers: Customer[];
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const key = (name: string) => name.trim().toLowerCase();
const clean = (text: string | null | undefined) => String(text || '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();

function tally<T>(items: T[], of: (item: T) => string | null | undefined, limit = 8): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = of(item);
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const lines = (body: string) => clean(body).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const GREETING = /^(hi|hello|hey|dear|good (morning|afternoon|evening)|namaste)\b[^,.!?]{0,40}[,!.]?$/i;

/** The first sentence after the greeting, with names and figures left in place only when they are not names or figures. */
function opening(body: string): string {
  const rest = lines(body).filter((l, i) => !(i === 0 && GREETING.test(l)));
  const first = (rest[0] || '').split(/(?<=[.!?])\s/)[0] || '';
  return first.length >= 8 && first.length <= 140 ? first : '';
}

function closing(body: string): string {
  const all = lines(body);
  const sign = all.findIndex((l, i) => i > 0 && /^(thanks|thank you|best|regards|kind regards|warm regards|cheers|sincerely)\b/i.test(l));
  const end = sign > 0 ? sign - 1 : all.length - 1;
  const last = all[end] || '';
  return end > 0 && last.length >= 8 && last.length <= 140 ? last : '';
}

const words = (text: string) => clean(text).toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);

/** Whole sentences of 3 to 14 words used in at least `least` different messages, as written. Greetings, sign-offs, sentences with figures or a
 *  customer's name, and the ones already shown as openings or closings are left out. */
export function repeatedPhrases(bodies: string[], skip: Set<string>, shown: string[] = [], least = 3, limit = 5): string[] {
  const seen = new Map<string, { count: number; text: string }>();
  const already = new Set(shown.map((s) => words(s).join(' ')));
  for (const body of bodies) {
    const mine = new Map<string, string>();
    for (const line of lines(body)) {
      if (GREETING.test(line)) continue;
      for (const sentence of line.split(/(?<=[.!?])\s+/)) {
        const w = words(sentence);
        if (w.length < 3 || w.length > 14 || /\d/.test(sentence) || w.some((x) => skip.has(x)) || already.has(w.join(' '))) continue;
        mine.set(w.join(' '), sentence.trim());
      }
    }
    for (const [k, text] of mine) seen.set(k, { count: (seen.get(k)?.count || 0) + 1, text });
  }
  return [...seen.values()].filter((v) => v.count >= least).sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)).slice(0, limit).map((v) => v.text);
}

function writing(sent: SellerRecord[], companies: Set<string>): PersonaCard['writing'] {
  const emails = sent.filter((r) => r.kind === 'email_sent' && clean(r.body));
  const skip = new Set<string>();
  for (const name of companies) words(name).forEach((w) => { if (w.length > 2) skip.add(w); });
  const removed = emails.filter((r) => clean(r.draft_body)).flatMap((r) => {
    const final = ` ${words(r.body || '').join(' ')} `;
    return clean(r.draft_body).split(/(?<=[.!?])\s+|\n+/).map((s) => words(s).join(' ')).filter((s) => {
      const n = s.split(' ').length;
      return n >= 3 && n <= 12 && !final.includes(` ${s} `);
    });
  });
  const lengths = emails.map((r) => words(r.body || '').length).filter((n) => n > 0);
  const med = median(lengths);
  const openings = tally(emails, (r) => opening(r.body || ''), 3).filter(([, n]) => n >= 2).map(([t]) => t);
  const closings = tally(emails, (r) => closing(r.body || ''), 3).filter(([, n]) => n >= 2).map(([t]) => t);
  return {
    median_words: med === null ? null : Math.round(med),
    openings,
    closings,
    phrases: repeatedPhrases(emails.map((r) => r.body || ''), skip, [...openings, ...closings]),
    avoids: tally(removed, (s) => s, 5).filter(([, n]) => n >= 3).map(([t]) => t),
    exclamations: emails.length < 5 ? null : emails.some((r) => (r.body || '').includes('!')) ? 'sometimes' : 'never',
    edited_share: emails.length ? emails.filter((r) => clean(r.draft_body)).length / emails.length : null,
  };
}

/** What this person said straight after a concern: their next lines until the other side speaks again. */
export function answersIn(call: SellerCall, outcome: Answer['outcome'], company: string): Array<{ kind: string; answer: Answer | null }> {
  const segments = call.segments || [];
  const measures = call.metrics;
  if (!measures || measures.reliability === 'unknown') return [];
  return (measures.objections || []).map((o) => {
    const said: string[] = [];
    for (let i = o.line + 1; i < segments.length && said.length < 3; i += 1) {
      if (segments[i].who === 'You') said.push(segments[i].text);
      else if (said.length) break;
    }
    const quote = clean(said.join(' ')).slice(0, 400);
    return {
      kind: o.kind,
      answer: quote.split(' ').length >= 5
        ? { quote, asked: clean(segments[o.line]?.text).slice(0, 200), company, call_id: call.id, at: call.started_at, outcome, acknowledged: o.acknowledged === true }
        : null,
    };
  });
}

/** Answers on deals that were won come first, then ones that acknowledged the concern, then the newest. */
export function rankAnswers<T extends Answer>(answers: T[]): T[] {
  const score = (a: Answer) => (a.outcome === 'won' ? 4 : a.outcome === 'lost' ? 0 : 2) + (a.acknowledged ? 1 : 0);
  return [...answers].sort((a, b) => score(b) - score(a) || b.at.localeCompare(a.at));
}

/** Sends with whether each one was answered: a reply from the same company after it and before the next send to them. */
export function answered(records: SellerRecord[]): Array<{ send: SellerRecord; replied: boolean }> {
  const byCompany = new Map<string, SellerRecord[]>();
  for (const r of [...records].sort((a, b) => a.happened_at.localeCompare(b.happened_at))) {
    const k = key(r.company_name || r.contact || '');
    if (k) byCompany.set(k, [...(byCompany.get(k) || []), r]);
  }
  const out: Array<{ send: SellerRecord; replied: boolean }> = [];
  for (const list of byCompany.values()) {
    list.forEach((r, i) => {
      if (r.kind === 'email_reply') return;
      let replied = false;
      for (let j = i + 1; j < list.length && list[j].kind === 'email_reply'; j += 1) replied = true;
      out.push({ send: r, replied });
    });
  }
  return out;
}

function results(records: SellerRecord[]): Result[] {
  const cells = new Map<string, Result>();
  for (const { send, replied } of answered(records)) {
    if (!send.angle) continue;
    const industry = send.industry || 'Any industry';
    const k = `${industry}|${send.angle}`;
    const cell = cells.get(k) || { industry, angle: send.angle, tries: 0, replies: 0, rate: null };
    cell.tries += 1;
    if (replied) cell.replies += 1;
    cells.set(k, cell);
  }
  return [...cells.values()].map((c) => ({ ...c, rate: c.tries >= MIN_RESULTS ? c.replies / c.tries : null }))
    .sort((a, b) => b.tries - a.tries || a.industry.localeCompare(b.industry)).slice(0, 40);
}

function followUpGap(sent: SellerRecord[]): number | null {
  const last = new Map<string, number>();
  const gaps: number[] = [];
  for (const r of [...sent].sort((a, b) => a.happened_at.localeCompare(b.happened_at))) {
    const k = key(r.contact || r.company_name);
    const t = Date.parse(r.happened_at);
    if (last.has(k)) {
      const days = (t - (last.get(k) as number)) / 86400000;
      if (days >= 0.5 && days <= 60) gaps.push(days);
    }
    last.set(k, t);
  }
  const m = median(gaps);
  return m === null ? null : Math.round(m * 10) / 10;
}

/** The deals that are (or, for someone who left, were) this person's. */
export function dealsOf(personId: string, src: Sources): SellerDeal[] {
  const held = src.held?.[personId];
  return src.deals.filter((d) => (held ? held.deals.includes(d.id) : (d.assignee_id || d.created_by) === personId));
}

function customers(personId: string, records: SellerRecord[], calls: SellerCall[], src: Sources): Customer[] {
  const found = new Map<string, Customer>();
  const entry = (name: string) => {
    const k = key(name);
    if (!k) return null;
    if (!found.has(k)) found.set(k, { company: name.trim(), last_at: null, last_what: '', open_deals: [], open_tasks: [], next_step: '', notes: [] });
    return found.get(k) as Customer;
  };
  const touch = (c: Customer | null, at: string, what: string) => {
    if (c && (!c.last_at || at > c.last_at)) { c.last_at = at; c.last_what = what; }
  };
  for (const r of records) {
    const what = r.kind === 'email_reply' ? `They wrote: ${clean(r.subject) || 'a reply'}` : r.kind === 'email_sent' ? `Sent: ${clean(r.subject) || 'an email'}` : `Sent a ${r.channel} message`;
    touch(entry(r.company_name), r.happened_at, what);
  }
  for (const call of [...calls].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    const c = entry(call.company_name || '');
    touch(c, call.started_at, 'Call');
    const step = clean(call.writeup?.next_step?.text || call.writeup?.next_steps?.text || (typeof call.writeup?.next_steps === 'string' ? call.writeup.next_steps : ''));
    if (c && step) c.next_step = step.slice(0, 300);
  }
  for (const note of (src.notes || []).filter((x) => x.created_by === personId).sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const c = entry(note.company);
    touch(c, note.created_at, `${note.type} logged`);
    if (c && c.notes.length < 3 && clean(note.content)) c.notes.push(`${note.created_at.slice(0, 10)}: ${clean(note.content).slice(0, 240)}`);
  }
  const mine = dealsOf(personId, src).filter((d) => src.outcomeOf(d.stage) === 'open');
  const dealCompany = new Map<string, string>();
  for (const d of src.deals) dealCompany.set(d.id, src.companyName(d.company_id) || d.title);
  for (const d of mine) entry(dealCompany.get(d.id) || d.title)?.open_deals.push({ title: d.title, value: d.value || 0, stage: d.stage });
  const held = src.held?.[personId];
  for (const t of src.tasks.filter((x) => !x.done_at && (held ? held.tasks.includes(x.id) : x.assignee_id === personId))) {
    const name = t.deal_id ? dealCompany.get(t.deal_id) : '';
    entry(name || 'Not linked to a company')?.open_tasks.push({ title: t.title, due_at: t.due_at || null });
  }
  const weight = (c: Customer) => (c.open_deals.length || c.open_tasks.length ? 1 : 0);
  return [...found.values()].sort((a, b) => weight(b) - weight(a) || (b.last_at || '').localeCompare(a.last_at || '')).slice(0, MAX_CUSTOMERS);
}

export function buildCard(personId: string, name: string, src: Sources, now = new Date()): PersonaCard {
  const records = src.records.filter((r) => r.person_id === personId);
  const calls = src.calls.filter((c) => c.created_by === personId);
  const sent = records.filter((r) => r.kind !== 'email_reply');
  const outcome = new Map(src.deals.map((d) => [d.id, src.outcomeOf(d.stage)]));
  const theirs = dealsOf(personId, src);
  const won = theirs.filter((d) => src.outcomeOf(d.stage) === 'won');
  const dates = [...records.map((r) => r.happened_at), ...calls.map((c) => c.started_at)].sort();

  const concerns = new Map<string, { heard: number; answers: Answer[] }>();
  for (const call of calls) {
    for (const { kind, answer } of answersIn(call, call.deal_id ? outcome.get(call.deal_id) || null : null, call.company_name || '')) {
      const row = concerns.get(kind) || { heard: 0, answers: [] };
      row.heard += 1;
      if (answer) row.answers.push(answer);
      concerns.set(kind, row);
    }
  }
  const companies = new Set(records.map((r) => r.company_name).filter(Boolean));

  return {
    version: 1, person_id: personId, name, built_at: now.toISOString(),
    period: { from: dates[0] || null, to: dates[dates.length - 1] || null },
    counts: {
      emails: records.filter((r) => r.kind === 'email_sent').length,
      replies: records.filter((r) => r.kind === 'email_reply').length,
      messages: records.filter((r) => r.kind === 'message_sent').length,
      calls: calls.length, deals_won: won.length, deals_lost: theirs.filter((d) => src.outcomeOf(d.stage) === 'lost').length,
      won_value: won.reduce((a, d) => a + (d.value || 0), 0),
    },
    sold_to: tally(sent, (r) => r.industry).map(([industry, sends]) => ({ industry, sends })),
    writing: writing(sent, companies),
    talking: {
      figures: figures(calls),
      concerns: [...concerns.entries()].map(([kind, r]) => ({ kind, name: OBJECTION_NAMES[kind] || kind, heard: r.heard, answers: rankAnswers(r.answers).slice(0, MAX_ANSWERS) }))
        .sort((a, b) => b.heard - a.heard || a.name.localeCompare(b.name)),
    },
    working: {
      channels: tally(sent, (r) => r.channel).map(([channel, sends]) => ({ channel, sends })),
      days: tally(sent, (r) => DAYS[new Date(r.happened_at).getDay()], 7).map(([day, sends]) => ({ day, sends })),
      angles: tally(sent, (r) => r.angle).map(([angle, sends]) => ({ angle, sends })),
      follow_up_days: followUpGap(sent),
    },
    results: results(records),
    customers: customers(personId, records, calls, src),
  };
}

/** "How would they handle this?": their real answers whose concern, question or words match what was typed. */
export function howTheyHandle(card: PersonaCard, question: string): Array<{ concern: string; answer: Answer }> {
  const asked = new Set(words(question).filter((w) => w.length > 2));
  if (!asked.size) return [];
  const found: Array<{ concern: string; answer: Answer; score: number }> = [];
  for (const concern of card.talking.concerns) {
    const named = words(`${concern.name} ${concern.kind.replace(/_/g, ' ')}`).filter((w) => asked.has(w)).length;
    for (const answer of concern.answers) {
      const score = named * 3 + new Set(words(`${answer.asked} ${answer.quote}`).filter((w) => asked.has(w))).size;
      if (score > 0) found.push({ concern: concern.name, answer, score });
    }
  }
  return found.sort((a, b) => b.score - a.score).slice(0, 5).map(({ concern, answer }) => ({ concern, answer }));
}
