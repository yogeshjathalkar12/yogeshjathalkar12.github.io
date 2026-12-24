import { useCallback, useEffect, useState } from 'react';
import { useOrg } from '../../hooks/OrgContext';
import { type Task, formatDue, isOverdue, loadTasks, setTaskDone } from '../../lib/tasks';
import Icon from './Icon';
import { Empty } from './ui';
import TaskModal from './TaskModal';

// The follow-ups tied to one contact or deal, shown inside its panel.
export default function TasksSection({ contactId, dealId }: { contactId?: string; dealId?: string }) {
  const { can } = useOrg();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [editing, setEditing] = useState<Task | null>(null);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(async () => {
    try { setTasks(await loadTasks({ contactId, dealId })); } catch { setTasks([]); }
  }, [contactId, dealId]);
  useEffect(() => { load(); }, [load]);

  async function toggle(t: Task) {
    try { await setTaskDone(t.id, !t.done_at); load(); } catch { /* the row stays as it was */ }
  }

  return (
    <div>
      {can('create') && <div style={{ marginBottom: 12 }}><button type="button" className="cx-btn" onClick={() => setShowNew(true)}><Icon name="plus" />Add a task</button></div>}
      {tasks.length === 0 ? <Empty icon="check" title="No tasks yet">Add a follow-up so it is not forgotten.</Empty> : (
        <div className="cx-list">{tasks.map((t) => (
          <div key={t.id} className={`cx-task${t.done_at ? ' done' : ''}`}>
            <input type="checkbox" aria-label={`${t.title}: done`} checked={!!t.done_at} onChange={() => toggle(t)} disabled={!can('edit')} />
            <div className="main" role="button" tabIndex={0} onClick={() => setEditing(t)} onKeyDown={(e) => { if (e.key === 'Enter') setEditing(t); }}><div className="t">{t.title}</div></div>
            <span className={`due${isOverdue(t) ? ' late' : ''}`}>{formatDue(t.due_at)}</span>
          </div>
        ))}</div>
      )}
      <TaskModal open={showNew || !!editing} task={editing} defaults={{ contact_id: contactId, deal_id: dealId }} onClose={() => { setShowNew(false); setEditing(null); }} onSaved={load} />
    </div>
  );
}
