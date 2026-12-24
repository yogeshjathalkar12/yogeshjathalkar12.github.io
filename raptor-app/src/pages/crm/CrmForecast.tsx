import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { selectAll } from '../../lib/selectAll';
import { formatCurrency } from '../../lib/crmHelpers';
import { loadPipelineStages, type PipelineStage } from '../../lib/pipelineStages';
import { buildForecast, dealProbability, type ForecastDeal, type ForecastRow } from '../../lib/forecast';
import { useColumn } from '../../hooks/useColumn';
import { useAuth } from '../../hooks/AuthContext';
import { Loading } from '../../components/crm/ui';
import AssigneeFilter, { applyAssigneeFilter, useAssigneeFilter } from '../../components/crm/AssigneeFilter';

// CRM > Forecast: what is likely to close, month by month (lib/forecast.ts; db/migrations/2026-11-28_b_forecast.sql).

const monthName = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export default function CrmForecast() {
  const installed = useColumn('deals', 'expected_close');
  const { user } = useAuth();
  const [deals, setDeals] = useState<any[] | null>(null);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [error, setError] = useState('');
  const [assignee, setAssignee] = useAssigneeFilter('forecast');

  useEffect(() => {
    Promise.all([
      selectAll(() => supabase.from('deals').select('*, companies(id, name)')),
      loadPipelineStages(),
    ]).then(([d, s]) => {
      if (d.error) throw d.error;
      setDeals(d.data || []);
      setStages(s);
    }).catch((e) => setError(e.message || 'Could not load the deals.'));
  }, []);

  if (error) return <div role="alert" className="cx-error">{error}</div>;
  if (installed === false) return <div className="cx-panel cx-lead">The forecast needs a database update first: run <b>2026-11-28_b_forecast.sql</b> in Supabase.</div>;
  if (!deals) return <Loading what="the forecast" />;

  const shown = applyAssigneeFilter(deals, assignee, user?.id) as ForecastDeal[];
  const f = buildForecast(shown, stages);
  const rows: [string, ForecastRow][] = [
    ...(f.overdue.deals ? [['Close date has passed', f.overdue] as [string, ForecastRow]] : []),
    ...f.months.map((m) => [monthName(m.key), m] as [string, ForecastRow]),
    ...(f.later.deals ? [['Later', f.later] as [string, ForecastRow]] : []),
    ...(f.undated.deals ? [['No close date', f.undated] as [string, ForecastRow]] : []),
  ];
  const best = Math.max(1, ...f.months.map((m) => m.weighted + m.won));
  const needDates = [...f.overdueDeals, ...f.undatedDeals];

  return (
    <div>
      <div className="crm-bar">
        <p className="cx-lead" style={{ margin: 0 }}><b>Likely</b> is each open deal&rsquo;s value times its chance of closing. <b>If all close</b> is the full value.</p>
        <div className="cx-push"><AssigneeFilter value={assignee} onChange={setAssignee} /></div>
      </div>

      <div className="vt" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr>
            <th>Month</th><th className="num">Open deals</th><th className="num">If all close</th><th className="num">Likely</th><th className="num">Won</th>
            <th style={{ width: '32%' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 9, height: 9, borderRadius: 2, background: '#22a35a' }} />Won<i style={{ width: 9, height: 9, borderRadius: 2, background: '#8b5cf6', marginLeft: 8 }} />Likely</span></th>
          </tr></thead>
          <tbody>
            {rows.map(([name, r]) => (
              <tr key={r.key} className="vt-row static">
                <td className={`bold${r.key === 'overdue' ? ' late' : ''}`}>{name}</td>
                <td className="num dim">{r.deals || '—'}</td>
                <td className="num dim">{r.total ? formatCurrency(r.total) : '—'}</td>
                <td className="num bold">{r.weighted ? formatCurrency(Math.round(r.weighted)) : '—'}</td>
                <td className="num">{r.won ? formatCurrency(r.won) : <span style={{ color: 'var(--dim)' }}>—</span>}</td>
                <td>{f.months.includes(r) && (
                  <div className="cx-progress" style={{ height: 10 }} title={`Won ${formatCurrency(r.won)}, likely ${formatCurrency(Math.round(r.weighted))}`}>
                    {r.won > 0 && <i className="won" style={{ width: `${(r.won / best) * 100}%` }} />}{r.weighted > 0 && <i style={{ width: `${(r.weighted / best) * 100}%` }} />}
                  </div>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {needDates.length > 0 && (
        <div className="cx-panel">
          <h3>{needDates.length} open deal{needDates.length === 1 ? ' needs' : 's need'} a close date</h3>
          {needDates.slice(0, 50).map((d: any) => (
            <Link key={d.id} className="cx-row" to={`/crm/pipeline?open=${d.id}`}>
              <div className="main"><div className="t">{d.title}</div><div className="d">{d.companies?.name || 'No company'}{d.expected_close ? <> · <span className="late">was {new Date(`${d.expected_close}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span></> : ''}</div></div>
              <span className="r"><b style={{ color: 'var(--white)', fontWeight: 600 }}>{formatCurrency(d.value)}</b> · {dealProbability(d, stages)}%</span>
            </Link>
          ))}
          {needDates.length > 50 && <p className="cx-note" style={{ margin: '8px 0 0' }}>…and {needDates.length - 50} more.</p>}
        </div>
      )}
    </div>
  );
}
