import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { formatCurrency, relativeTime, TYPE_ICON } from '../../lib/crmHelpers';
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
  const [loading, setLoading] = useState(true);
  const [showNewDeal, setShowNewDeal] = useState(false);

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-overview')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interactions' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pipeline_stages' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    try {
      const [dealsRes, contactsRes, interactionsRes, stageRows] = await Promise.all([
        selectAll(() => supabase.from('deals').select('*, contacts(id, name), companies(id, name)').order('created_at', { ascending: false })),
        supabase.from('contacts').select('id', { count: 'exact', head: true }),
        supabase.from('interactions').select('*, contacts(id, name)').order('created_at', { ascending: false }).limit(5),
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
  const openValue = openDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  const now = new Date();
  const wonThisMonth = deals.filter(
    (d) => typeByKey[d.stage] === 'won' && d.closed_at &&
      new Date(d.closed_at).getMonth() === now.getMonth() &&
      new Date(d.closed_at).getFullYear() === now.getFullYear()
  );
  const wonValue = wonThisMonth.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  if (loading) {
    return <div style={{ padding: '2rem', color: 'var(--dim)' }}>Loading overview…</div>;
  }

  return (
    <div>
      <div className="crm-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1.2rem', flexWrap: 'wrap' }}>
        <p className="ui-sub" style={{ margin: 0 }}>Where your deals stand and what happened last.</p>
        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {actions}
          <button onClick={() => setShowNewDeal(true)} style={{ background: '#7c3aed', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 500, whiteSpace: 'nowrap' }}>
            + New deal
          </button>
        </div>
      </div>

      <section className="ui-panel tight" style={{ marginBottom: '1.25rem' }}>
        <div className="ui-figs" style={{ margin: '0.2rem 0 0.1rem', gap: '2.8rem' }}>
          <div><div className="n">{formatCurrency(openValue)}</div><div className="l">in open deals</div></div>
          <div><div className="n">{openDeals.length}</div><div className="l">open deals</div></div>
          <div><div className="n">{formatCurrency(wonValue)}</div><div className="l">won this month{wonThisMonth.length ? ` (${wonThisMonth.length})` : ''}</div></div>
          <div><div className="n">{contactsCount}</div><div className="l">contacts</div></div>
        </div>
      </section>

      <div className="ui-two">
        <OpenReminders />
        <section className="ui-panel tight">
          <div className="ui-ph">
            <h3>Recent activity</h3>
            <Link className="ui-link" to="/crm/activity">View all</Link>
          </div>
          {interactions.length === 0 ? (
            <div className="ui-empty">No activity logged yet.</div>
          ) : (
            interactions.map((i) => (
              <div key={i.id} className="ui-row" style={{ alignItems: 'flex-start' }}>
                <div style={{ width: 20, textAlign: 'center' }}>{TYPE_ICON[i.type] || '•'}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="t">{i.contacts?.name || 'Unknown contact'} <span style={{ color: 'var(--dim)' }}>· {i.type}</span></div>
                  <div className="d" style={{ color: 'var(--white)' }}>{i.content}</div>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--dim)', whiteSpace: 'nowrap' }}>{relativeTime(i.created_at)}</span>
              </div>
            ))
          )}
        </section>
      </div>

      <NewDealModal open={showNewDeal} onClose={() => setShowNewDeal(false)} onCreated={fetchAll} />
    </div>
  );
}
