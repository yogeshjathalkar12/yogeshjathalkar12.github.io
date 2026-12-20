// Practice: a real concern in the customer's words, your answer, then simple checks and what teammates really said.
import { useMemo, useState } from 'react';
import { checkAnswer, rounds, type Check } from '../../lib/persona/practice';
import type { Playbook } from '../../lib/persona/playbook';
import { fieldInputStyle } from '../crm/Modal';
import { card, heading, small, body, chip } from '../calls/bits';
import { DesktopPracticeBuyer } from '../../lib/desktop';

export default function Practice({ book }: { book: Playbook | null }) {
  const all = useMemo(() => rounds(book), [book]);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checks, setChecks] = useState<Check[] | null>(null);

  if (!all.length) return <div style={card}><div style={small}>Practice uses the concerns heard on your team’s calls. There are none yet.</div></div>;
  const round = all[at % all.length];
  const next = () => { setAt((n) => n + 1); setAnswer(''); setChecks(null); };

  return (
    <>
      <div style={card}>
        <div style={heading}>{round.name} · {(at % all.length) + 1} of {all.length}</div>
        <div style={body}>The customer says: “{round.asked}”</div>
        <textarea aria-label="Your answer" style={{ ...fieldInputStyle, minHeight: 90, marginTop: 8 }} placeholder="Type what you would say" value={answer} onChange={(e) => { setAnswer(e.target.value); setChecks(null); }} />
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button type="button" style={chip(true)} disabled={!answer.trim()} onClick={() => setChecks(checkAnswer(answer, round.kind))}>Check my answer</button>
          <button type="button" style={chip()} onClick={next}>Next concern</button>
        </div>
      </div>
      {checks && (
        <div style={card}>
          <div style={heading}>Your answer</div>
          {checks.map((c) => (
            <div key={c.label} style={body}>{c.ok ? '✓' : '✗'} {c.label}{c.ok ? '' : <span style={small}> {c.why}</span>}</div>
          ))}
          <div style={{ ...heading, marginTop: 12 }}>What your team really said</div>
          {round.best.map((a) => (
            <div key={a.call_id + a.quote} style={body}>{a.name}: “{a.quote}”{a.outcome === 'won' ? ' (deal won)' : a.outcome === 'lost' ? ' (deal lost)' : ''}</div>
          ))}
          <DesktopPracticeBuyer concern={round.name} asked={round.asked} answer={answer} />
        </div>
      )}
    </>
  );
}
