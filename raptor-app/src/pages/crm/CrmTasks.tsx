import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/AuthContext';
import { useOrg } from '../../hooks/OrgContext';
import { useDirectory } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import { type Task, formatDue, isDueToday, isOverdue, loadTasks, setTaskDone } from '../../lib/tasks';
import TaskModal from '../../components/crm/TaskModal';
import CalendarFeedButton from '../../components/crm/CalendarFeedButton';
import TaskDigestToggle from '../../components/crm/TaskDigestToggle';
import AssigneeFilter, { applyAssigneeFilter, useAssigneeFilter } from '../../components/crm/AssigneeFilter';
import { selectAll } from '../../lib/selectAll';
import Icon from '../../components/crm/Icon';
import { Avatar, Empty, Loading, Segmented } from '../../components/crm/ui';
import { TABLE_PAGE } from '../../lib/paging';

type Tab = 'open' | 'today' | 'overdue' | 'done';
type View = 'list' | 'calendar';

interface Meeting { id: string; title: string; meeting_at: string }

export default function CrmTasks() {
  const { user } = useAuth();
  const { can } = useOrg();
  const { byId } = useDirectory();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('open');
  const [view, setView] = useState<View>('list');
  const [filter, setFilter] = useAssigneeFilter('tasks');
  const [editing, setEditing] = useState<Task | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [limit, setLimit] = useState(TABLE_PAGE);
  useEffect(() => { setLimit(TABLE_PAGE); }, [tab, filter]);

  const load = useCallback(async () => {
    try {
      setTasks(await loadTasks());
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Could not load tasks.');
    }
    // Deal meetings show on the calendar too. A missing column just means none.
    const { data } = await selectAll(() => supabase.from('deals').select('id, title, meeting_at').not('meeting_at', 'is', null));
    setMeetings((data || []) as Meeting[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('crm-tasks-page').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, load).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  // The notification bell links here with ?open=<task id>.
  useEffect(() => {
    const openId = searchParams.get('open');
    if (!openId || tasks.length === 0) return;
    const match = tasks.find((t) => t.id === openId);
    if (match) setEditing(match);
    const next = new URLSearchParams(searchParams);
    next.delete('open');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks]);

  const scoped = useMemo(() => applyAssigneeFilter(tasks, filter, user?.id), [tasks, filter, user]);
  const shown = useMemo(() => scoped.filter((t) => {
    if (tab === 'done') return !!t.done_at;
    if (t.done_at) return false;
    if (tab === 'overdue') return isOverdue(t);
    if (tab === 'today') return isDueToday(t);
    return true;
  }), [scoped, tab]);
  const counts = useMemo(() => ({
    overdue: scoped.filter(isOverdue).length,
    today: scoped.filter((t) => !t.done_at && isDueToday(t)).length,
  }), [scoped]);

  async function toggle(t: Task) {
    try { await setTaskDone(t.id, !t.done_at); load(); } catch (e: any) { setError(e.message || 'Could not update the task.'); }
  }

  const who = (id: string | null) => (id ? shortName(byId[id]?.email) + (byId[id]?.is_me ? ' (me)' : '') : 'Unassigned');

  // ---- calendar ----
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = useMemo(() => {
    const map: Record<string, { tasks: Task[]; meetings: Meeting[] }> = {};
    const slot = (k: string) => (map[k] = map[k] || { tasks: [], meetings: [] });
    scoped.forEach((t) => { if (t.due_at) slot(dayKey(new Date(t.due_at))).tasks.push(t); });
    meetings.forEach((m) => slot(dayKey(new Date(m.meeting_at))).meetings.push(m));
    return map;
  }, [scoped, meetings]);

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // week starts Monday
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const todayKey = dayKey(new Date());
  const picked = pickedDay ? byDay[pickedDay] : null;

  // what is still to do, by when: late first, then today, tomorrow, this week, later, and without a date
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const groupOf = (t: Task) => {
    if (!t.due_at) return 'No date';
    if (isOverdue(t)) return 'Overdue';
    const days = Math.floor((new Date(t.due_at).getTime() - midnight.getTime()) / 86400000);
    return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? 'In the next 7 days' : 'Later';
  };
  const order = ['Overdue', 'Today', 'Tomorrow', 'In the next 7 days', 'Later', 'No date'];
  const cut = shown.slice(0, limit);
  const groups = tab === 'open' ? order.map((name) => ({ name, rows: cut.filter((t) => groupOf(t) === name), all: shown.filter((t) => groupOf(t) === name).length })).filter((g) => g.rows.length) : [{ name: '', rows: cut, all: shown.length }];
  const time = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  const taskRow = (t: Task) => (
    <div key={t.id} className={`cx-task${t.done_at ? ' done' : ''}`}>
      <input type="checkbox" aria-label={`${t.title}: done`} checked={!!t.done_at} onChange={() => toggle(t)} disabled={!can('edit')} />
      <div className="main" role="button" tabIndex={0} onClick={() => setEditing(t)} onKeyDown={(e) => { if (e.key === 'Enter') setEditing(t); }}>
        <div className="t">{t.title}</div>
        {(t.contacts?.name || t.deals?.title) && <div className="d">{[t.contacts?.name, t.deals?.title].filter(Boolean).join(' · ')}</div>}
      </div>
      <span className={`due${isOverdue(t) ? ' late' : ''}`}>{formatDue(t.due_at)}</span>
      <Avatar name={t.assignee_id ? shortName(byId[t.assignee_id]?.email) : null} size={25} title={who(t.assignee_id)} />
    </div>
  );

  if (loading) return <Loading rows={6} what="tasks" />;

  return (
    <div>
      <div className="crm-bar">
        <Segmented label="View" value={view} onChange={setView} choices={[{ key: 'list', label: 'List', icon: 'list' }, { key: 'calendar', label: 'Calendar', icon: 'calendar' }]} />
        {view === 'list' && (
          <Segmented label="Which tasks" value={tab} onChange={setTab} choices={[
            { key: 'open', label: 'To do' }, { key: 'today', label: 'Today', count: counts.today }, { key: 'overdue', label: 'Overdue', count: counts.overdue, bad: true }, { key: 'done', label: 'Done' },
          ]} />
        )}
        <AssigneeFilter value={filter} onChange={setFilter} />
        <div className="cx-push">
          <CalendarFeedButton />
          <TaskDigestToggle />
          {can('create') && <button type="button" className="cx-btn primary" onClick={() => setShowNew(true)}><Icon name="plus" />New task</button>}
        </div>
      </div>

      {error && <div role="alert" className="cx-error">{error}</div>}

      {view === 'list' ? (
        <>
          {shown.length === 0 && (
            <div className="cx-list">
              {tasks.length === 0 ? <Empty icon="check" title="No tasks yet">Add a follow-up so nothing is forgotten.</Empty>
                : tab === 'done' ? <Empty icon="check" title="Nothing completed yet">Finished tasks show here.</Empty>
                  : <Empty icon="check" title="You are up to date">{tab === 'overdue' ? 'Nothing is overdue.' : tab === 'today' ? 'Nothing is due today.' : 'Nothing is waiting.'}</Empty>}
            </div>
          )}
          {shown.length > 0 && groups.map((g) => (
            <section key={g.name || 'all'} aria-label={g.name || 'Tasks'}>
              {g.name && <h3 className="cx-group"><b className={g.name === 'Overdue' ? 'late' : undefined} style={{ fontWeight: 'inherit' }}>{g.name}</b><span>{g.all}</span></h3>}
              <div className="cx-list">{g.rows.map(taskRow)}</div>
            </section>
          ))}
          {shown.length > limit && <button type="button" className="cx-btn" onClick={() => setLimit(limit + TABLE_PAGE)}>Show more ({shown.length - limit} more)</button>}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <button type="button" className="cx-btn icon" aria-label="Earlier month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="left" /></button>
            <button type="button" className="cx-btn icon" aria-label="Later month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="right" /></button>
            <button type="button" className="cx-btn" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</button>
            <h3 style={{ margin: '0 0 0 8px', fontSize: '1.05rem', fontWeight: 600 }}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
          </div>
          <div className="cx-cal">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dow">{d}</div>)}
            {cells.map((d, i) => {
              if (!d) return <div key={`b${i}`} className="cell blank" />;
              const k = dayKey(d);
              const entry = byDay[k];
              const items = [
                ...(entry?.meetings || []).map((m) => ({ id: m.id, text: `${time(m.meeting_at)} ${m.title}`, cls: 'meet' })),
                ...(entry?.tasks || []).map((t) => ({ id: t.id, text: t.title, cls: t.done_at ? 'done' : isOverdue(t) ? 'late' : '' })),
              ];
              return (
                <div key={k} role="button" tabIndex={0} aria-pressed={k === pickedDay} aria-label={`${d.toLocaleDateString()}: ${items.length || 'nothing'} planned`} className={`cell${k === pickedDay ? ' picked' : ''}${k === todayKey ? ' today' : ''}`}
                  onClick={() => setPickedDay(k === pickedDay ? null : k)} onKeyDown={(e) => { if (e.key === 'Enter') setPickedDay(k === pickedDay ? null : k); }}>
                  <span className="num">{d.getDate()}</span>
                  {items.slice(0, 3).map((it) => <div key={it.id} className={`item ${it.cls}`} title={it.text}>{it.text}</div>)}
                  {items.length > 3 && <div style={{ marginTop: 3, color: 'var(--dim)' }}>{items.length - 3} more</div>}
                </div>
              );
            })}
          </div>
          {pickedDay && !picked && <p className="cx-note" style={{ marginTop: 12 }}>Nothing planned on this day.</p>}
          {picked && (
            <div className="cx-list" style={{ marginTop: 14 }}>
              {picked.meetings.map((m) => (
                <div key={m.id} className="cx-task"><span className="cx-dot"><Icon name="meeting" size={15} /></span><div className="main" style={{ cursor: 'default' }}><div className="t">{m.title}</div><div className="d">Meeting</div></div><span className="due">{time(m.meeting_at)}</span></div>
              ))}
              {picked.tasks.map(taskRow)}
            </div>
          )}
        </>
      )}

      <TaskModal open={showNew || !!editing} task={editing} onClose={() => { setShowNew(false); setEditing(null); }} onSaved={load} />
    </div>
  );
}
