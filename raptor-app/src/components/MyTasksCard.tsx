import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';
import { type Task, formatDue, isDueToday, isOverdue, loadTasks, setTaskDone } from '../lib/tasks';

// Home panel: what is on my plate today, overdue first. Always shown (an empty day says so) so the page does not jump around.
export default function MyTasksCard() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);

  async function load() {
    try {
      const all = await loadTasks();
      setTasks(all.filter((t) => !t.done_at && t.assignee_id === user?.id && (isOverdue(t) || isDueToday(t))));
    } catch { setTasks(null); }
  }
  useEffect(() => { if (user) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user]);

  if (!tasks) return null;
  const late = tasks.filter((t) => isOverdue(t)).length;

  return (
    <section className="ui-panel tight">
      <div className="ui-ph">
        <h3>My tasks today{tasks.length ? ` (${tasks.length})` : ''}</h3>
        <Link className="ui-link" to="/crm/tasks">All tasks</Link>
      </div>
      {tasks.length === 0 && <div className="ui-empty">Nothing due today.</div>}
      {tasks.slice(0, 6).map((t) => (
        <label key={t.id} className="ui-row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" aria-label={`Done: ${t.title}`} onChange={async () => { await setTaskDone(t.id, true).catch(() => {}); load(); }} />
          <span className="t" style={{ flex: 1, minWidth: 0 }}>{t.title}</span>
          <span style={{ fontSize: '0.84rem', whiteSpace: 'nowrap', color: isOverdue(t) ? 'var(--red)' : 'var(--dim)' }}>{isOverdue(t) ? 'Overdue · ' : ''}{formatDue(t.due_at)}</span>
        </label>
      ))}
      {tasks.length > 6 && <div style={{ fontSize: '0.84rem', color: 'var(--dim)', padding: '0.4rem 0 0.2rem' }}>+ {tasks.length - 6} more{late ? `, ${late} overdue` : ''}</div>}
    </section>
  );
}
