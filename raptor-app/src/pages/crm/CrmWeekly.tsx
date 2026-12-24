import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { selectAll } from '../../lib/selectAll';
import { isNotInstalled } from '../../lib/dbMissing';
import { loadPipelineStages } from '../../lib/pipelineStages';
import { formatCurrency } from '../../lib/crmHelpers';
import { buildReport, change, reportText, weekStart, type ReportData } from '../../lib/weeklyReport';
import Icon from '../../components/crm/Icon';
import { Loading } from '../../components/crm/ui';
import WeeklyEmailSwitch from '../../components/crm/WeeklyEmailSwitch';

// CRM > Weekly results: one week against the week before, to print or paste for a client (lib/weeklyReport.ts).

const PRINT = `@media print {
  body * { visibility: hidden; }
  .weekly, .weekly * { visibility: visible; color: #000 !important; background: #fff !important; }
  .weekly { position: absolute; left: 0; top: 0; width: 100%; overflow: visible !important; }
  .no-print { display: none !important; }
}`;

async function load(from: Date): Promise<ReportData> {
  // everything from the start of the week before up to the end of the chosen week
  const since = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 7).toISOString();
  const until = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7).toISOString();
  const read = async <T,>(build: () => any): Promise<T[] | null> => {
    const result = await selectAll<T>(build);
    if (!result.error) return result.data || [];
    if (isNotInstalled(result.error)) return null;
    throw result.error;
  };
  const between = (table: string, columns: string, column: string) => () => supabase.from(table).select(columns).gte(column, since).lt(column, until).order(column);
  const [events, campaigns, prospects, deals, calls, tasks, stages] = await Promise.all([
    read<any>(between('pattern_events', 'id, company_name, channel, outcome, created_at', 'created_at')),
    read<any>(between('email_campaign_recipients', 'id, sent_at, opened_at, clicked_at', 'sent_at')),
    read<any>(between('prospect_dossiers', 'id, entity_name, created_at', 'created_at')),
    read<any>(() => supabase.from('deals').select('*').or(`created_at.gte.${since},closed_at.gte.${since}`).order('id')),
    read<any>(between('calls', 'id, company_name, started_at, duration_seconds, metrics', 'started_at'))
      .then((rows) => rows ?? read<any>(between('calls', 'id, company_name, started_at, duration_seconds', 'started_at'))),
    read<any>(between('tasks', 'id, done_at', 'done_at')),
    loadPipelineStages(),
  ]);
  const keys = (type: 'won' | 'lost') => [...new Set([type, ...stages.filter((s) => s.type === type).map((s) => s.key)])];
  return { events, campaigns, prospects, deals, calls, tasks, wonStages: keys('won'), lostStages: keys('lost') };
}

export default function CrmWeekly() {
  const [back, setBack] = useState(1);                          // last full week
  const from = useMemo(() => weekStart(new Date(), back), [back]);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [title, setTitle] = useState('');

  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    setCopied(false);
    load(from).then((d) => { if (current) setData(d); }).catch((e) => { if (current) setError(e.message || 'Could not load the report.'); });
    return () => { current = false; };
  }, [from]);

  const report = data ? buildReport(data, from) : null;
  const heading = title.trim() || 'Weekly results';
  const day = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const weeks = Array.from({ length: 12 }, (_, i) => i);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(report!, heading, formatCurrency));
      setCopied(true);
    } catch {
      setError('Could not copy. Use Print and save it as a PDF instead.');
    }
  };

  return (
    <div className="weekly">
      <style>{PRINT}</style>
      <div className="crm-bar no-print">
        <select aria-label="Week" value={back} onChange={(e) => setBack(Number(e.target.value))}>
          {weeks.map((n) => <option key={n} value={n}>{n === 0 ? 'This week so far' : n === 1 ? 'Last week' : `Week of ${day(weekStart(new Date(), n))}`}</option>)}
        </select>
        <input aria-label="Report title" placeholder="Title, for example the client's name" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} />
        <div className="cx-push">
          <button type="button" className="cx-btn" disabled={!report} onClick={copy}><Icon name={copied ? 'check' : 'note'} />{copied ? 'Copied' : 'Copy as text'}</button>
          <button type="button" className="cx-btn" disabled={!report} onClick={() => window.print()}><Icon name="download" />Print or save as PDF</button>
        </div>
      </div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      {!report && !error && <Loading what="the week" />}
      {report && (
        <>
          <h2 style={{ margin: '0 0 2px', fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--white)', fontFamily: 'inherit', textTransform: 'none' }}>{heading}</h2>
          <p className="cx-note" style={{ marginBottom: 16 }}>{day(report.from)} to {day(new Date(report.to.getTime() - 86400000))}, against the week before</p>
          {report.sections.map((s) => (
            <section key={s.title} style={{ marginBottom: 20 }}>
              <h3 className="cx-h3" style={{ marginBottom: 8 }}>{s.title}</h3>
              <div className="cx-figs" style={{ marginBottom: 6 }}>
                {s.figures.map((f) => (
                  <div key={f.label}>
                    <div className="l">{f.label}</div>
                    <div className="n">{f.money ? formatCurrency(f.now) : f.now}</div>
                    <div className="s">{f.money && f.now !== f.before ? `${f.now > f.before ? 'up' : 'down'} from ${formatCurrency(f.before)}` : change(f)}</div>
                  </div>
                ))}
              </div>
              {(s.names || []).filter((n) => n.list.length).map((n) => <p key={n.label} className="cx-note" style={{ margin: '6px 0 0' }}><b style={{ color: 'var(--white)', fontWeight: 600 }}>{n.label}:</b> {n.list.slice(0, 30).join(', ')}{n.list.length > 30 ? ` and ${n.list.length - 30} more` : ''}</p>)}
              {s.note && <p className="cx-note" style={{ margin: '6px 0 0' }}>{s.note}</p>}
            </section>
          ))}
          <p className="no-print cx-note">
            Counted from what is saved online and what you are allowed to see. Outreach sent from the PC app appears after it has synced.
            {report.missing.length ? ` Not included because it is not set up: ${report.missing.join(', ')}.` : ''}
          </p>
        </>
      )}
      <WeeklyEmailSwitch />
    </div>
  );
}
