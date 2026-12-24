import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { formatCurrency, relativeTime } from '../../lib/crmHelpers';
import { type Task, formatDue, isDueToday, isOverdue, loadTasks, setTaskDone } from '../../lib/tasks';
import { dealProbability } from '../../lib/forecast';
import { type Pipeline, loadPipelines, stageChoices } from '../../lib/pipelines';
import { useOrg } from '../../hooks/OrgContext';
import Icon, { kindIcon, kindName } from '../../components/crm/Icon';
import { Empty, Loading } from '../../components/crm/ui';
import NewDealModal from '../../components/crm/NewDealModal';
import { type PipelineStage, loadPipelineStages } from '../../lib/pipelineStages';
import { selectAll } from '../../lib/selectAll';
import OpenReminders from '../../components/crm/OpenReminders';

// The top of CRM > Dashboard: the figures, the open reminders and the latest activity. (It used to be its own tab, Overview.)
export default function CrmOverview({ actions }: { actions?: ReactNode }) {
  const [deals, setDeals] = useState<any[]>([]);
  const [contactsCount, setContactsCount] = useState(0);
  const [interactions, setInteractions] = useState<any[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const { can } = useOrg();
  const [loading, setLoading] = useState(true);
  const [showNewDeal, setShowNewDeal] = useState(false);

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-overview')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interactions' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pipeline_stages' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    // the dashboard still works when one of these two cannot be read
    loadTasks().then(setTasks).catch(() => undefined);
    loadPipelines(supabase).then(setPipelines).catch(() => undefined);
    try {
      const [dealsRes, contactsRes, interactionsRes, stageRows] = await Promise.all([
        selectAll(() => supabase.from('deals').select('*, contacts(id, name), companies(id, name)').order('created_at', { ascending: false })),
        supabase.from('contacts').select('id', { count: 'exact', head: true }),
        supabase.from('interactions').select('*, contacts(id, name)').order('created_at', { ascending: false }).limit(6),
        loadPipelineStages(),
      ]);

      if (dealsRes.error) throw dealsRes.error;
      if (contactsRes.error) throw contactsRes.error;
      if (interactionsRes.error) throw interactionsRes.error;

      setDeals(dealsRes.data || []);
      setContactsCount(contactsRes.count || 0);
      setInteractions(interactionsRes.data || []);
      setStages(stageRows);
    } catch (error) {
      console.error('Failed to load overview:', error);
    } finally {
      setLoading(false);
    }
  }

  const typeByKey: Record<string, string> = Object.fromEntries(stages.map((s) => [s.key, s.type]));
  const openDeals = deals.filter((d) => typeByKey[d.stage] === 'open');
  const sum = (rows: any[]) => rows.reduce((total, d) => total + (Number(d.value) || 0), 0);
  const likely = Math.round(openDeals.reduce((total, d) => total + (Number(d.value) || 0) * (dealProbability(d, stages) / 100), 0));

  const now = new Date();
  const inThisMonth = (d: any) => d.closed_at && new Date(d.closed_at).getMonth() === now.getMonth() && new Date(d.closed_at).getFullYear() === now.getFullYear();
  const wonThisMonth = deals.filter((d) => typeByKey[d.stage] === 'won' && inThisMonth(d));
  const lostThisMonth = deals.filter((d) => typeByKey[d.stage] === 'lost' && inThisMonth(d));

  const labels = Object.fromEntries(stageChoices(stages, pipelines));
  const byStage = stages.filter((s) => s.type === 'open').map((s) => {
    const rows = openDeals.filter((d) => d.stage === s.key);
    return { key: s.key, label: labels[s.key] || s.label, count: rows.length, value: sum(rows) };
  });
  const most = Math.max(1, ...byStage.map((s) => s.value));

  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const inTwoWeeks = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);
  const closing = openDeals.filter((d) => d.expected_close && d.expected_close <= inTwoWeeks).sort((a, b) => a.expected_close.localeCompare(b.expected_close));
  const due = tasks.filter((t) => !t.done_at && t.due_at && (isOverdue(t) || isDueToday(t))).sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)));
  const late = due.filter(isOverdue).length;

  async function finish(id: string) {
    try { await setTaskDone(id, true); setTasks((old) => old.filter((t) => t.id !== id)); } catch (e) { console.error('Failed to finish the task:', e); }
  }

  if (loading) return <Loading rows={5} what="your dashboard" />;

  return (
    <div>
      <div className="crm-bar">
        <div className="no-print cx-push">
          {actions}
          <button type="button" className="cx-btn primary" onClick={() => setShowNewDeal(true)}><Icon name="plus" />New deal</button>
        </div>
      </div>

      <div className="cx-figs">
        <Link to="/crm/pipeline"><div className="l">Open deals</div><div className="n">{formatCurrency(sum(openDeals))}</div><div className="s">{openDeals.length} deal{openDeals.length === 1 ? '' : 's'}</div></Link>
        <Link to="/crm/forecast" title="Each open deal's value times its chance of closing"><div className="l">Weighted by chance</div><div className="n">{formatCurrency(likely)}</div><div className="s">See the forecast</div></Link>
        <div><div className="l">Won this month</div><div className="n">{formatCurrency(sum(wonThisMonth))}</div><div className="s">{wonThisMonth.length} won, {lostThisMonth.length} lost</div></div>
        <Link to="/crm/contacts"><div className="l">Contacts</div><div className="n">{contactsCount.toLocaleString()}</div><div className="s">See them all</div></Link>
      </div>

      <div className="cx-grid">
        <div>
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Open deals by stage</h3><Link className="cx-link" to="/crm/pipeline">Open the board</Link></div>
            {openDeals.length === 0 ? <Empty icon="board" title="No open deals">Add your first deal to see where the money is.</Empty> : (
              <div className="cx-bars">
                {byStage.map((s) => (
                  <Link key={s.key} to="/crm/pipeline" title={`${s.label}: ${formatCurrency(s.value)} in ${s.count} deal${s.count === 1 ? '' : 's'}`}>
                    <span>{s.label}</span>
                    <span className="track"><span className="bar" style={{ width: `${(s.value / most) * 100}%` }} /></span>
                    <span className="v">{formatCurrency(s.value)}</span>
                    <span className="c">{s.count} deal{s.count === 1 ? '' : 's'}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Recent activity</h3><Link className="cx-link" to="/crm/activity">See all</Link></div>
            {interactions.length === 0 ? <Empty icon="history" title="Nothing recorded yet">Notes, calls and messages show here.</Empty> : (
              <div className="cx-time">
                {interactions.map((i) => (
                  <div key={i.id} className="cx-ev">
                    <span className="cx-dot"><Icon name={kindIcon(i.type)} size={15} /></span>
                    <div className="main">
                      <div className="m"><b>{i.contacts?.name || 'No contact'}</b> · {kindName(i.type)} · {relativeTime(i.created_at)}</div>
                      <div className="x" dir="auto">{i.content}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        <div>
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Tasks for today</h3><Link className="cx-link" to="/crm/tasks">{late ? <span className="late">{late} overdue</span> : 'See all'}</Link></div>
            {due.length === 0 ? <Empty icon="check" title="Nothing due today">You are up to date.</Empty> : due.slice(0, 6).map((t) => (
              <div key={t.id} className="cx-row">
                <input type="checkbox" aria-label={`${t.title}: done`} checked={false} disabled={!can('edit')} onChange={() => finish(t.id)} />
                <div className="main"><Link className="t" style={{ color: 'inherit', textDecoration: 'none' }} to={`/crm/tasks?open=${t.id}`}>{t.title}</Link>{(t.contacts?.name || t.deals?.title) && <div className="d">{[t.contacts?.name, t.deals?.title].filter(Boolean).join(' · ')}</div>}</div>
                <span className={`r${isOverdue(t) ? ' late' : ''}`}>{formatDue(t.due_at)}</span>
              </div>
            ))}
          </section>
          <OpenReminders />
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Closing in the next two weeks</h3><Link className="cx-link" to="/crm/forecast">Forecast</Link></div>
            {closing.length === 0 ? <Empty icon="calendar" title="No close dates soon">Set an expected close date on a deal to see it here.</Empty> : closing.slice(0, 6).map((d) => (
              <Link key={d.id} className="cx-row" to={`/crm/pipeline?open=${d.id}`}>
                <div className="main"><div className="t">{d.title}</div><div className={`d${d.expected_close < today ? ' late' : ''}`}>{d.expected_close < today ? 'Was due ' : ''}{new Date(`${d.expected_close}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}{d.companies?.name ? ` · ${d.companies.name}` : ''}</div></div>
                <span className="r" style={{ color: 'var(--white)', fontWeight: 600 }}>{formatCurrency(d.value)}</span>
              </Link>
            ))}
          </section>
        </div>
      </div>

      <NewDealModal open={showNewDeal} onClose={() => setShowNewDeal(false)} onCreated={fetchAll} />
    </div>
  );
}
