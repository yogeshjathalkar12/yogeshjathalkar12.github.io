import { useEffect, useState } from 'react';
import Icon from '../../components/crm/Icon';
import { Empty, Loading } from '../../components/crm/ui';
import { supabase } from '../../lib/supabaseClient';
import { formatCurrency } from '../../lib/crmHelpers';
import CampaignModal from '../../components/crm/CampaignModal';
import RowMenu from '../../components/crm/RowMenu';
import { type PipelineStage, loadPipelineStages, wonStageKeys } from '../../lib/pipelineStages';
import { selectAll } from '../../lib/selectAll';

const day = (d?: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function CrmCampaigns() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-campaigns')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campaigns' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pipeline_stages' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    try {
      const [campaignsRes, dealsRes, stageRows] = await Promise.all([
        supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
        selectAll(() => supabase.from('deals').select('id, campaign_id, stage, value')),
        loadPipelineStages(),
      ]);
      if (campaignsRes.error) throw campaignsRes.error;
      if (dealsRes.error) throw dealsRes.error;
      setCampaigns(campaignsRes.data || []);
      setDeals(dealsRes.data || []);
      setStages(stageRows);
    } catch (error) {
      console.error('Failed to load campaigns:', error);
    } finally {
      setLoading(false);
    }
  }

  function openNew() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(c: any) {
    setEditing(c);
    setModalOpen(true);
  }

  async function handleDelete(c: any) {
    if (!confirm(`Delete "${c.name}"? Deals tagged to it stay — they just become untagged.`)) return;
    try {
      // campaigns.id has no ON DELETE SET NULL/CASCADE from deals.campaign_id -
      // deleting a campaign with linked deals would otherwise fail with a raw
      // Postgres foreign-key-violation error. Unlink those deals first so the
      // "they just become untagged" promise above is actually true.
      const { error: unlinkError } = await supabase.from('deals').update({ campaign_id: null }).eq('campaign_id', c.id);
      if (unlinkError) throw unlinkError;
      const { error } = await supabase.from('campaigns').delete().eq('id', c.id);
      if (error) throw error;
      fetchAll();
    } catch (error: any) {
      console.error('Failed to delete campaign:', error);
      alert(error.message || 'Could not delete this sales target.');
    }
  }

  function campaignStats(campaignId: string) {
    const campaignDeals = deals.filter((d) => d.campaign_id === campaignId);
    const wonKeys = wonStageKeys(stages);
    const won = campaignDeals.filter((d) => wonKeys.includes(d.stage));
    const wonValue = won.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
    return { totalDeals: campaignDeals.length, wonCount: won.length, wonValue };
  }

  if (loading) return <Loading what="sales targets" />;

  return (
    <div>
      <div className="crm-bar">
        <p className="cx-lead" style={{ margin: 0 }}>Set how many sales you want from an offer and see how far you are. Emails are sent from Email, not from here.</p>
        <div className="cx-push"><button type="button" className="cx-btn primary" onClick={openNew}><Icon name="plus" />New sales target</button></div>
      </div>

      {campaigns.length === 0 ? (
        <div className="cx-panel"><Empty icon="tag" title="No sales targets yet">For example: 10 sales of the Diwali offer. Choose it on each deal, and your wins are counted here.</Empty></div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
          {campaigns.map((c) => {
            const { totalDeals, wonCount, wonValue } = campaignStats(c.id);
            const target = Number(c.target_count) || 0;
            const pct = target > 0 ? Math.min(100, (wonCount / target) * 100) : 0;
            return (
              <div key={c.id} className="cx-panel" style={{ margin: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <h3 className="cx-h3" style={{ margin: 0, overflowWrap: 'anywhere' }}>{c.name}</h3>
                    <div className="cx-note" style={{ margin: 0 }}>{c.product_name || 'No product set'}{c.product_price ? `, ${formatCurrency(c.product_price)} each` : ''}</div>
                  </div>
                  <RowMenu actions={[{ label: 'Edit', onClick: () => openEdit(c) }, { label: 'Delete', onClick: () => handleDelete(c), danger: true }]} />
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: '14px 0 7px' }}>
                  <span style={{ fontSize: '1.3rem', fontWeight: 600 }}>{wonCount}</span>
                  <span className="cx-note" style={{ margin: 0 }}>{target ? `of ${target} sold` : 'sold, no target set'}{totalDeals > wonCount ? `, ${totalDeals - wonCount} not won` : ''}</span>
                  {target > 0 && <span className="cx-note" style={{ margin: '0 0 0 auto' }}>{Math.round(pct)}%</span>}
                </div>
                <div className="cx-progress"><i style={{ width: `${pct}%` }} /></div>
                <div className="cx-note" style={{ margin: '10px 0 0', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span><b style={{ color: 'var(--white)', fontWeight: 600 }}>{formatCurrency(wonValue)}</b> won</span>
                  {(c.start_date || c.end_date) && <span>{c.start_date && c.end_date ? `${day(c.start_date)} to ${day(c.end_date)}` : c.start_date ? `From ${day(c.start_date)}` : `Until ${day(c.end_date)}`}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CampaignModal open={modalOpen} campaign={editing} onClose={() => setModalOpen(false)} onSaved={fetchAll} />
    </div>
  );
}