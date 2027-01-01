import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { SHOWN, trainingOpen, trainingSteps, type TrainingAnswer } from '../lib/training';

// Home: the first steps in Raptor, ticked off by themselves. Shows nothing when they are all done, when it was hidden, or before its database part is there.
export default function TrainingCard({ outreach = true }: { outreach?: boolean }) {
  const [answer, setAnswer] = useState<TrainingAnswer | null>(null);
  const [hiding, setHiding] = useState(false);
  useEffect(() => {
    let live = true;
    const ask = () => { supabase.rpc('training_progress').then(({ data, error }) => { if (live && !error && data) setAnswer(data as TrainingAnswer); }); };
    ask();
    window.addEventListener('focus', ask);
    return () => { live = false; window.removeEventListener('focus', ask); };
  }, []);
  const steps = trainingSteps(answer, 'web', outreach);
  if (!trainingOpen(answer, steps)) return null;
  const left = steps.filter((s) => !s.done);
  const done = steps.length - left.length;
  const hide = async () => {
    setHiding(true);
    const { error } = await supabase.rpc('training_hide', { p_hide: true });
    setHiding(false);
    if (!error) setAnswer((a) => a && { ...a, hidden: true });
  };
  return (
    <section className="ui-panel tight" data-testid="training">
      <div className="ui-ph"><h3>Learn Raptor</h3><button type="button" className="cx-link" style={{ fontSize: '0.84rem' }} disabled={hiding} onClick={hide}>Hide</button></div>
      <div style={{ padding: '0 0 0.5rem' }}>
        <div style={{ fontSize: '0.84rem', color: 'var(--dim)', marginBottom: 6 }}>{done} of {steps.length} done. Each step ticks itself off.</div>
        <div className="ui-track" role="progressbar" aria-label="Steps done" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><div className="ui-fill" style={{ width: `${Math.round((done / steps.length) * 100)}%` }} /></div>
      </div>
      {left.slice(0, SHOWN).map((s) => (
        <div key={s.key} className="ui-row">
          <div style={{ flex: 1, minWidth: 0 }}><div className="t" style={{ whiteSpace: 'normal' }}>{s.title}</div><div className="d" style={{ whiteSpace: 'normal' }}>{s.why}</div></div>
          {s.to.startsWith('http') ? <a className="ui-link" href={s.to} target="_blank" rel="noreferrer">Open</a> : <Link className="ui-link" to={s.to}>Go</Link>}
        </div>
      ))}
    </section>
  );
}
