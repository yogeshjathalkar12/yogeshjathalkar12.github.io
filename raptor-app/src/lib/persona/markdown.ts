// The persona as a readable file, and the handover made from it when someone leaves.
import type { PersonaCard } from './build.ts';

const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');
const percent = (v: number | null) => (v === null || v === undefined ? 'too few to tell' : `${Math.round(v * 100)}%`);
const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join('\n') : '- Not enough to tell yet.');

export function personaMarkdown(card: PersonaCard): string {
  const c = card.counts;
  const w = card.writing;
  const f = card.talking.figures;
  const parts = [
    `# How ${card.name} sells`,
    `Built ${day(card.built_at)} from work done through Raptor${card.period.from ? ` between ${day(card.period.from)} and ${day(card.period.to)}` : ''}.`,
    `${c.emails} emails, ${c.replies} replies, ${c.messages} other messages, ${c.calls} calls, ${c.deals_won} deals won, ${c.deals_lost} lost.`,
    '## Who they sold to', list(card.sold_to.map((s) => `${s.industry}: ${s.sends} messages`)),
    '## How they write',
    list([
      ...(w.median_words ? [`Usual length: about ${w.median_words} words`] : []),
      ...w.openings.map((o) => `Opens with: "${o}"`), ...w.closings.map((o) => `Closes with: "${o}"`),
      ...w.phrases.map((p) => `Often says: "${p}"`), ...w.avoids.map((p) => `Takes out of drafts: "${p}"`),
      ...(w.exclamations === 'never' ? ['Never uses exclamation marks'] : []),
    ]),
    '## How they talk on calls',
    list([
      ...(f.talkShare !== null ? [`Talks ${percent(f.talkShare)} of the time (${f.talkShareFrom} calls)`] : []),
      ...(f.questions !== null ? [`Asks about ${Math.round(f.questions)} questions a call`] : []),
      ...(f.nextStepRate !== null ? [`A next step comes up on ${percent(f.nextStepRate)} of calls`] : []),
    ]),
    ...card.talking.concerns.map((concern) => [
      `### When they hear: ${concern.name} (${concern.heard})`,
      list(concern.answers.map((a) => `"${a.quote}" (${a.company || 'a call'}, ${day(a.at)}${a.outcome === 'won' ? ', deal won' : a.outcome === 'lost' ? ', deal lost' : ''})`)),
    ].join('\n')),
    '## How they work',
    list([
      ...card.working.channels.map((x) => `${x.channel}: ${x.sends} messages`),
      ...(card.working.days.length ? [`Sends most on ${card.working.days[0].day}`] : []),
      ...(card.working.follow_up_days !== null ? [`Follows up after about ${card.working.follow_up_days} days`] : []),
      ...card.working.angles.slice(0, 5).map((a) => `Angle "${a.angle.replace(/_/g, ' ')}": ${a.sends} sends`),
    ]),
    '## What got replies',
    list(card.results.map((r) => `${r.industry}, ${r.angle.replace(/_/g, ' ')}: ${r.replies} of ${r.tries} (${percent(r.rate)})`)),
  ];
  return `${parts.join('\n\n')}\n\n${handoverMarkdown(card)}`;
}

const daysBetween = (from: string, to: Date) => Math.max(0, Math.round((to.getTime() - Date.parse(from)) / 86400000));

/** The accounts that cannot wait: open money or an open promise, biggest first, one line each. */
export function startHere(card: PersonaCard, now = new Date(card.built_at), limit = 10): string[] {
  return card.customers.filter((c) => c.open_deals.length || c.open_tasks.length)
    .map((c) => ({ c, value: c.open_deals.reduce((a, d) => a + (d.value || 0), 0) }))
    .sort((a, b) => b.value - a.value || b.c.open_tasks.length - a.c.open_tasks.length)
    .slice(0, limit)
    .map(({ c, value }) => {
      const parts = [
        ...(c.open_deals.length ? [`${c.open_deals.length === 1 ? `a deal at ${c.open_deals[0].stage}` : `${c.open_deals.length} open deals`}${value ? ` worth ${Math.round(value)}` : ''}`] : []),
        ...(c.open_tasks.length ? [`${c.open_tasks.length} ${c.open_tasks.length === 1 ? 'thing' : 'things'} promised`] : []),
        c.last_at ? `last contact ${daysBetween(c.last_at, now)} days ago` : 'no contact recorded',
      ];
      return `${c.company}: ${parts.join(', ')}${c.next_step ? `. Agreed: ${c.next_step}` : ''}`;
    });
}

/** What whoever takes over needs: each customer, where they stand, what was promised. */
export function handoverMarkdown(card: PersonaCard): string {
  const blocks = card.customers.map((c) => [
    `### ${c.company}`,
    list([
      ...(c.last_at ? [`Last contact ${day(c.last_at)}: ${c.last_what}`] : []),
      ...c.open_deals.map((d) => `Open deal: ${d.title} (${d.stage}${d.value ? `, ${Math.round(d.value)}` : ''})`),
      ...c.open_tasks.map((t) => `Still to do: ${t.title}${t.due_at ? ` (due ${day(t.due_at)})` : ''}`),
      ...(c.next_step ? [`Agreed on the last call: ${c.next_step}`] : []),
      ...c.notes.map((n) => `Their note, ${n}`),
    ]),
  ].join('\n'));
  const first = startHere(card);
  return [`## Handover: ${card.name}'s customers`, ...(first.length ? [`### Start here\n${list(first)}`] : []), ...(blocks.length ? blocks : ['No customers recorded.'])].join('\n\n');
}
