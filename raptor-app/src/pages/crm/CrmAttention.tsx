import { HAS_CALL_PAGES } from '../../lib/desktop';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { selectAll } from '../../lib/selectAll';
import { formatCurrency } from '../../lib/crmHelpers';
import { loadPipelineStages } from '../../lib/pipelineStages';
import { loadAttentionData, type AttentionData } from '../../lib/attentionData';
import { dealsNeedingAttention, type DealAttention, type WarningKind } from '../../lib/dealWarnings';
import { useOrg } from '../../hooks/OrgContext';
import { useAuth } from '../../hooks/AuthContext';
import { SignalRows } from '../../components/crm/CompanySignals';
import type { CompanySignal } from '../../lib/companySignals';
import Icon, { type IconName } from '../../components/crm/Icon';
import { Empty, Loading, Segmented } from '../../components/crm/ui';
import AssigneeFilter, { applyAssigneeFilter, useAssigneeFilter } from '../../components/crm/AssigneeFilter';

// CRM > Needs attention: open deals with something overdue, quiet or unanswered (lib/dealWarnings.ts).

const ICONS: Record<WarningKind, IconName> = { quiet: 'clock', no_next_step: 'right', concern: 'message', competitor: 'users', task_overdue: 'check', close_passed: 'calendar' };
const FILTERS: Array<[WarningKind | '', string]> = [['', 'Everything'], ['quiet', 'Gone quiet'], ['no_next_step', 'No next step'], ['concern', 'Unanswered concerns'], ['competitor', 'Competitor mentioned'], ['task_overdue', 'Overdue tasks'], ['close_passed', 'Close date passed']];
const SHOWN = 50;

/** What was found lately on watched companies' pages. Shown only when there is something. */
function RecentSignals({ mayDismiss }: { mayDismiss: boolean }) {
  const [rows, setRows] = useState<CompanySignal[]>([]);
  const load = useCallback(() => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    Promise.resolve(supabase.from('company_signals').select('*, companies ( name )').neq('status', 'dismissed').gte('found_at', since).order('found_at', { ascending: false }).limit(15))
      .then((r) => setRows((r.data || []) as CompanySignal[])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!rows.length) return null;
  const dismiss = (id: string) => { Promise.resolve(supabase.from('company_signals').update({ status: 'dismissed' }).eq('id', id)).then(load).catch(() => {}); };
  return (
    <section className="ui-panel tight" style={{ marginBottom: '1.1rem' }}>
      <div className="ui-ph"><h3>News from companies you watch, last 30 days</h3></div>
      <SignalRows rows={rows} onDismiss={mayDismiss ? dismiss : undefined} withCompany />
    </section>
  );
}

export default function CrmAttention() {
  const { can } = useOrg();
  const { user } = useAuth();
  const [data, setData] = useState<(AttentionData & { deals: any[]; stages: any[] }) | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<WarningKind | ''>('');
  const [shown, setShown] = useState(SHOWN);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [assignee, setAssignee] = useAssigneeFilter('attention');

  const load = useCallback(async () => {
    try {
      const [deals, stages, rest] = await Promise.all([selectAll<any>(() => supabase.from('deals').select('*, companies(id, name)')), loadPipelineStages(), loadAttentionData()]);
      if (deals.error) throw deals.error;
      setData({ ...rest, deals: deals.data || [], stages });
    } catch (e: any) {
      setError(e.message || 'Could not load the deals.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error && !data) return <div role="alert" className="cx-error">{error}</div>;
  if (!data) return <Loading rows={5} what="deals" />;

  const all: DealAttention[] = dealsNeedingAttention(applyAssigneeFilter(data.deals, assignee, user?.id), data.stages, data);
  const list = kind ? all.filter((r) => r.warnings.some((w) => w.kind === kind)) : all;

  async function addTask(row: DealAttention) {
    setError('');
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(10, 0, 0, 0);
    const first = row.warnings[0];
    const { error: failed } = await supabase.from('tasks').insert({
      title: `Follow up: ${row.deal.title}`.slice(0, 200), notes: first.text, deal_id: row.deal.id, contact_id: row.deal.contact_id || null,
      assignee_id: row.deal.assignee_id || null, due_at: tomorrow.toISOString(),
    });
    if (failed) { setError(/row-level security|permission/i.test(failed.message) ? 'You may not add tasks.' : failed.message); return; }
    setAdded((a) => ({ ...a, [row.deal.id]: true }));
  }

  const worth = list.reduce((sum, r) => sum + (Number(r.deal.value) || 0), 0);
  return (
    <div>
      <div className="crm-bar">
        <Segmented label="Show" value={kind || 'all'} onChange={(k) => { setKind(k === 'all' ? '' : k as WarningKind); setShown(SHOWN); }}
          choices={FILTERS.map(([v, l]) => ({ key: v || 'all', label: l, count: v ? all.filter((r) => r.warnings.some((w) => w.kind === v)).length : all.length })).filter((c) => c.count || c.key === (kind || 'all'))} />
        <AssigneeFilter value={assignee} onChange={setAssignee} />
      </div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      {list.length > 0 && <div className="cx-totals"><span><b>{formatCurrency(worth)}</b> in {list.length} open deal{list.length === 1 ? '' : 's'} that need{list.length === 1 ? 's' : ''} a look</span></div>}
      {!kind && <RecentSignals mayDismiss={can('edit')} />}
      {data.missing.length > 0 && <p className="cx-note">Not checked because it is not set up yet: {data.missing.join(', ')}.</p>}
      {list.length === 0 && <div className="cx-list"><Empty icon="check" title="Nothing needs attention">A deal shows here when a date has passed, nothing has happened for two weeks, or its last call left something open.</Empty></div>}
      {list.length > 0 && (
        <div className="cx-list">
          {list.slice(0, shown).map((row) => (
            <div key={row.deal.id} className="cx-att">
              <div className="who">
                <Link to={`/crm/pipeline?open=${row.deal.id}`} className="t">{row.deal.title}</Link>
                <div className="d">{(row.deal as any).companies?.name ? `${(row.deal as any).companies.name} · ` : ''}<b>{formatCurrency(row.deal.value || 0)}</b></div>
              </div>
              <div className="why">
                {row.warnings.map((w, i) => (
                  <div key={i} className={`l${w.level}`}><Icon name={ICONS[w.kind]} size={15} /><span>{w.text}{HAS_CALL_PAGES && w.callId && <> <Link className="cx-link" to={`/calls/${w.callId}${w.line === undefined ? '' : `?line=${w.line}`}`}>See the call</Link></>}</span></div>
                ))}
              </div>
              {can('create') && <button type="button" className="cx-btn small" disabled={added[row.deal.id]} onClick={() => addTask(row)}><Icon name={added[row.deal.id] ? 'check' : 'plus'} size={14} />{added[row.deal.id] ? 'Task added' : 'Task for tomorrow'}</button>}
            </div>
          ))}
        </div>
      )}
      {list.length > shown && <button type="button" className="cx-btn" onClick={() => setShown(shown + SHOWN)}>Show more</button>}
    </div>
  );
}
