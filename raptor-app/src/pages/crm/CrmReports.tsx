import { useEffect, useMemo, useState } from 'react';
import { Empty, Loading, Segmented, Who } from '../../components/crm/ui';
import { formatCurrency } from '../../lib/crmHelpers';
import { type TeamReportRow, loadTeamReport, shortName } from '../../lib/team';

type RangeKey = 'week' | 'month' | 'lastmonth' | 'last30' | 'custom';

function rangeFor(key: RangeKey, customFrom: string, customTo: string): { from: Date; to: Date; label: string } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = startOfDay(now);
  const tomorrow = new Date(today.getTime() + 86400000);
  if (key === 'week') {
    const monday = new Date(today.getTime() - ((today.getDay() + 6) % 7) * 86400000);
    return { from: monday, to: tomorrow, label: 'This week' };
  }
  if (key === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: tomorrow, label: 'This month' };
  if (key === 'lastmonth') return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1), label: 'Last month' };
  if (key === 'last30') return { from: new Date(today.getTime() - 29 * 86400000), to: tomorrow, label: 'Last 30 days' };
  const from = customFrom ? startOfDay(new Date(customFrom)) : today;
  const to = customTo ? new Date(startOfDay(new Date(customTo)).getTime() + 86400000) : tomorrow;
  return { from, to, label: 'Custom range' };
}

// A manager's view of how the team is doing: what each person added, won,
// logged and left overdue in a chosen period. The numbers are counted through
// the viewer's own access, so a manager sees their team, an owner or admin
// sees everyone, and a rep sees only themselves.
export default function CrmReports() {
  const [range, setRange] = useState<RangeKey>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [rows, setRows] = useState<TeamReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const r = useMemo(() => rangeFor(range, customFrom, customTo), [range, customFrom, customTo]);

  useEffect(() => {
    if (range === 'custom' && !customFrom) return;
    let cancelled = false;
    setRows(null);
    loadTeamReport(r.from, r.to)
      .then((d) => { if (!cancelled) { setRows(d); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e.message || 'Could not load the report.'); });
    return () => { cancelled = true; };
  }, [r, range, customFrom]);

  const total = (rows || []).reduce((a, x) => ({
    contacts_added: a.contacts_added + x.contacts_added, deals_created: a.deals_created + x.deals_created, deals_won: a.deals_won + x.deals_won,
    won_value: a.won_value + x.won_value, deals_lost: a.deals_lost + x.deals_lost, open_deals: a.open_deals + x.open_deals, open_value: a.open_value + x.open_value,
    tasks_done: a.tasks_done + x.tasks_done, tasks_overdue: a.tasks_overdue + x.tasks_overdue, calls_made: a.calls_made + x.calls_made,
    call_minutes: a.call_minutes + x.call_minutes, notes_logged: a.notes_logged + x.notes_logged,
  }), { contacts_added: 0, deals_created: 0, deals_won: 0, won_value: 0, deals_lost: 0, open_deals: 0, open_value: 0, tasks_done: 0, tasks_overdue: 0, calls_made: 0, call_minutes: 0, notes_logged: 0 });

  const winRate = (w: number, l: number) => (w + l === 0 ? '—' : `${Math.round((w / (w + l)) * 100)}%`);

  const line = (x: Omit<TeamReportRow, 'user_id' | 'email' | 'tasks_open'>) => (
    <>
      <td className="num bold">{x.deals_won || '—'}</td>
      <td className="num bold">{x.won_value ? formatCurrency(x.won_value) : '—'}</td>
      <td className="num dim">{x.deals_lost || '—'}</td>
      <td className="num">{winRate(x.deals_won, x.deals_lost)}</td>
      <td className="num"><div className="two">{formatCurrency(x.open_value)}<small>{x.open_deals} deal{x.open_deals === 1 ? '' : 's'}</small></div></td>
      <td className="num dim">{x.contacts_added || '—'}</td>
      <td className="num dim">{x.deals_created || '—'}</td>
      <td className="num dim"><div className="two">{x.calls_made || '—'}{x.call_minutes ? <small>{x.call_minutes} min</small> : null}</div></td>
      <td className="num dim">{x.notes_logged || '—'}</td>
      <td className="num dim">{x.tasks_done || '—'}</td>
      <td className={`num ${x.tasks_overdue ? 'late' : 'dim'}`}>{x.tasks_overdue || '—'}</td>
    </>
  );

  return (
    <div>
      <div className="crm-bar">
        <Segmented label="Period" value={range} onChange={setRange} choices={[{ key: 'week', label: 'This week' }, { key: 'month', label: 'This month' }, { key: 'lastmonth', label: 'Last month' }, { key: 'last30', label: 'Last 30 days' }, { key: 'custom', label: 'Custom' }]} />
        {range === 'custom' && (
          <>
            <input type="date" aria-label="From" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            <span className="cx-note" style={{ margin: 0 }}>to</span>
            <input type="date" aria-label="To" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
          </>
        )}
      </div>

      {error && <div role="alert" className="cx-error">{error}</div>}
      {!rows && !error && (range === 'custom' && !customFrom ? <p className="cx-note">Choose a first day.</p> : <Loading what="the report" />)}
      {rows && rows.length === 0 && <div className="cx-panel"><Empty icon="users" title="No figures for this period">Try a longer one.</Empty></div>}

      {rows && rows.length > 0 && (
        <>
          <div className="vt">
            <table>
              <thead><tr>
                <th>Person</th><th className="num">Won</th><th className="num">Value won</th><th className="num">Lost</th><th className="num">Win rate</th><th className="num">Open now</th>
                <th className="num">New contacts</th><th className="num">New deals</th><th className="num">Calls</th><th className="num">Notes</th><th className="num">Tasks done</th><th className="num">Overdue</th>
              </tr></thead>
              <tbody>
                {rows.map((x) => <tr key={x.user_id} className="vt-row static"><td><Who name={shortName(x.email)} /></td>{line(x)}</tr>)}
                {rows.length > 1 && <tr className="total"><td>Total</td>{line(total)}</tr>}
              </tbody>
            </table>
          </div>
          <p className="cx-note" style={{ margin: '10px 0 0' }}>Contacts, deals and notes are credited to whoever created them; deals won or lost and open deals to whoever they&rsquo;re assigned to. Open deals and overdue tasks are as of today.</p>
        </>
      )}
    </div>
  );
}
