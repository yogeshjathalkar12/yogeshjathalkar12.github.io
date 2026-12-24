import { useEffect, useState } from 'react';
import Icon from '../../components/crm/Icon';
import { Empty, Loading } from '../../components/crm/ui';
import { supabase } from '../../lib/supabaseClient';
import { describeRule } from '../../lib/automationRules';
import AutomationModal from '../../components/crm/AutomationModal';
import { useColumn } from '../../hooks/useColumn';
import { useDirectory } from '../../hooks/useDirectory';
import { loadPipelineStages } from '../../lib/pipelineStages';
import { loadPipelines, stageChoices } from '../../lib/pipelines';
import { DesktopAutomationTools } from '../../lib/desktop';

export default function CrmAutomations() {
  const [automations, setAutomations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [stages, setStages] = useState<[string, string][]>([]);
  const installed = useColumn('automations', 'trigger_value') === true;
  const scoring = useColumn('automations', 'baseline_at') === true;
  const { entries } = useDirectory();
  const people = entries.map((p) => [p.user_id, p.email] as [string, string]);
  const names = { stages: Object.fromEntries(stages), people: Object.fromEntries(people) };

  useEffect(() => {
    Promise.all([loadPipelineStages(), loadPipelines(supabase)])
      .then(([all, pipelines]) => setStages(stageChoices(all, pipelines)))
      .catch((error) => console.error('Failed to load pipeline stages:', error));
  }, []);

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-automations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'automations' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    try {
      const { data, error } = await supabase
        .from('automations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAutomations(data || []);
    } catch (error) {
      console.error('Failed to load automations:', error);
    } finally {
      setLoading(false);
    }
  }

  async function toggleEnabled(a: any) {
    try {
      const { error } = await supabase.from('automations').update({ enabled: !a.enabled }).eq('id', a.id);
      if (error) throw error;
      fetchAll();
    } catch (error) {
      console.error('Failed to toggle automation:', error);
    }
  }

  function openNew() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(a: any) {
    setEditing(a);
    setModalOpen(true);
  }

  if (loading) return <Loading what="automations" />;

  return (
    <div>
      <div className="crm-bar">
        <p className="cx-lead" style={{ margin: 0 }}>Rules that act by themselves as your deals and contacts change.</p>
        <div className="cx-push"><button type="button" className="cx-btn primary" onClick={openNew}><Icon name="plus" />New automation</button></div>
      </div>

      {automations.length === 0 ? (
        <div className="cx-panel"><Empty icon="bolt" title="No automations yet">For example: when a deal sits in one stage for two weeks, make a task.</Empty></div>
      ) : (
        <div className="cx-list">
          {automations.map((a) => {
            const { when, then } = describeRule(a, names);
            const on = a.enabled !== false;
            return (
              <div key={a.id} className="cx-task" style={{ padding: '13px 16px' }}>
                <span className="cx-switch"><input type="checkbox" role="switch" aria-label={`${when}: ${on ? 'on' : 'paused'}`} checked={on} onChange={() => toggleEnabled(a)} /></span>
                <div className="main" onClick={() => openEdit(a)} style={{ opacity: on ? 1 : 0.6 }}><div className="t">When {when.charAt(0).toLowerCase() + when.slice(1)}</div><div className="d">{then.charAt(0).toUpperCase() + then.slice(1)}{on ? '' : ' (paused)'}</div></div>
                <button type="button" className="cx-btn small" onClick={() => openEdit(a)}>Edit</button>
              </div>
            );
          })}
        </div>
      )}

      <DesktopAutomationTools onChanged={fetchAll} />

      <AutomationModal
        open={modalOpen}
        automation={editing}
        installed={installed}
        scoring={scoring}
        stages={stages}
        people={people}
        onClose={() => setModalOpen(false)}
        onSaved={fetchAll}
      />
    </div>
  );
}