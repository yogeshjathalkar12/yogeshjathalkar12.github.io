// Practice: a real concern in the customer's words, your answer, then simple checks and what teammates really said.
import { useMemo, useState } from 'react';
import { checkAnswer, rounds, type Check } from '../../lib/persona/practice';
import type { Playbook } from '../../lib/persona/playbook';
import { fieldInputStyle } from '../crm/Modal';
import Icon from '../crm/Icon';
import { small } from '../calls/bits';
import { DesktopPracticeBuyer } from '../../lib/desktop';

export default function Practice({ book }: { book: Playbook | null }) {
  const all = useMemo(() => rounds(book), [book]);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checks, setChecks] = useState<Check[] | null>(null);

  if (!all.length) return <div className="cx-panel"><div className="cx-empty"><b>Nothing to practise yet</b><p>Practice uses the concerns heard on your team’s calls. There are none yet.</p></div></div>;
  const round = all[at % all.length];
  const next = () => { setAt((n) => n + 1); setAnswer(''); setChecks(null); };

  return (
    <>
      <div className="cx-panel">
        <h3>{round.name} <span style={small}>{(at % all.length) + 1} of {all.length}</span></h3>
        <p style={{ ...small, margin: 0 }}>The customer says</p>
        <p style={{ margin: '2px 0 14px', fontSize: '1.12rem', lineHeight: 1.5 }}>“{round.asked}”</p>
        <textarea aria-label="Your answer" style={{ ...fieldInputStyle, minHeight: 90, marginTop: 8 }} placeholder="Type what you would say" value={answer} onChange={(e) => { setAnswer(e.target.value); setChecks(null); }} />
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button type="button" className="cx-btn primary" disabled={!answer.trim()} onClick={() => setChecks(checkAnswer(answer, round.kind))}>Check my answer</button>
          <button type="button" className="cx-btn" onClick={next}>Next concern</button>
        </div>
      </div>
      {checks && (
        <div className="cx-panel">
          <h3>Your answer</h3>
          {checks.map((c) => (
            <div key={c.label} className="cx-row"><span style={{ color: c.ok ? 'var(--green)' : 'var(--red)', display: 'inline-flex' }} aria-label={c.ok ? 'Done' : 'Missing'}><Icon name={c.ok ? 'check' : 'close'} /></span><span className="main"><span className="t">{c.label}</span>{c.ok ? null : <span className="d" style={{ display: 'block' }}>{c.why}</span>}</span></div>
          ))}
          <h4>What your team really said</h4>
          {round.best.map((a) => (
            <p key={a.call_id + a.quote} className="cx-quote">“{a.quote}”<small>{a.name}{a.outcome === 'won' ? ', deal won' : a.outcome === 'lost' ? ', deal lost' : ''}</small></p>
          ))}
          <DesktopPracticeBuyer concern={round.name} asked={round.asked} answer={answer} />
        </div>
      )}
    </>
  );
}
