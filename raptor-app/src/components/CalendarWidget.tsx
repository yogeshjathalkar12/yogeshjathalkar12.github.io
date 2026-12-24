import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import useCloseOutside from '../hooks/useCloseOutside';
import Icon from './crm/Icon';

// The calendar in the top bar, the same as the PC app's: booked meetings (deals.meeting_at) and open reminders. It only reads.
interface Meeting { id: string; title: string; meeting_at: string; contacts?: { name: string } | null }
interface Reminder { id: string; message: string; contacts?: { name: string } | null; deals?: { id: string; title: string } | null }

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_LABELS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function CalendarWidget({ userId }: { userId?: string }) {
  const [open, setOpen] = useState(false);
  const box = useCloseOutside(open, setOpen);
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(() => new Date());
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const navigate = useNavigate();

  const loadData = useCallback(() => {
    if (!userId) return;
    Promise.all([
      supabase
        .from('deals')
        .select('id, title, meeting_at, stage, contacts(name)')
        .not('meeting_at', 'is', null)
        .order('meeting_at', { ascending: true })
        .limit(200),
      supabase
        .from('reminders')
        .select('id, message, contacts(name), deals(id, title)')
        .eq('is_done', false)
        .order('created_at', { ascending: false })
        .limit(20),
    ]).then(([dealsRes, remindersRes]) => {
      setMeetings((dealsRes.data || []) as unknown as Meeting[]);
      setReminders((remindersRes.data || []) as unknown as Reminder[]);
      setLoaded(true);
    }, () => setLoaded(true));
  }, [userId]);

  useEffect(() => {
    if (!userId) { setMeetings([]); setReminders([]); setLoaded(true); return; }
    setLoaded(false);
    loadData();

    const channel = supabase
      .channel('raptor-web-calendar')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reminders' }, loadData)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, loadData]);

  const meetingsByDay = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of meetings) {
      if (!m.meeting_at) continue;
      const d = new Date(m.meeting_at);
      const key = dayKey(d);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return map;
  }, [meetings]);

  const upcoming = useMemo(() => {
    const now = new Date();
    return meetings.filter((m) => new Date(m.meeting_at) >= now).slice(0, 5);
  }, [meetings]);

  const selectedDayMeetings = meetingsByDay.get(dayKey(selected)) || [];

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));

  const goToDeal = (id?: string | null) => { navigate(id ? `/crm/pipeline?open=${id}` : '/crm/tasks'); setOpen(false); };
  const when = (m: Meeting) => new Date(m.meeting_at);

  const hasAnyBadge = upcoming.length > 0 || reminders.length > 0;

  const meeting = (m: Meeting, label: string) => (
    <button key={m.id} type="button" className="item" onClick={() => goToDeal(m.id)}>
      <Icon name="calendar" /><span className="main"><span className="t">{m.title}</span><br /><span className="d">{label}{m.contacts?.name ? ` · ${m.contacts.name}` : ''}</span></span>
    </button>
  );

  return (
    <div className="dash-icon" ref={box}>
      <button type="button" className="cx-btn plain icon" title="Calendar" aria-label="Calendar" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name="calendar" /></button>
      {hasAnyBadge && <span className="dot" />}
      {open && (
        <div className="dash-drop">
          <div className="head">
            <span>{MONTH_LABELS[month]} {year}</span>
            <span><button type="button" className="cx-btn plain icon small" aria-label="Month before" onClick={() => setCursor(new Date(year, month - 1, 1))}><Icon name="left" /></button><button type="button" className="cx-btn plain icon small" aria-label="Month after" onClick={() => setCursor(new Date(year, month + 1, 1))}><Icon name="right" /></button></span>
          </div>
          <div className="dash-month">
            {DAY_LABELS.map((l, i) => <span key={i}>{l}</span>)}
            {cells.map((d, i) => (d ? (
              <button key={i} type="button" className={`${sameDay(d, today) ? 'today' : ''}${sameDay(d, selected) ? ' on' : ''}`} onClick={() => setSelected(d)}>
                {d.getDate()}{meetingsByDay.has(dayKey(d)) && <i />}
              </button>
            ) : <span key={i} />))}
          </div>
          <hr />
          <div className="sec">{sameDay(selected, today) ? 'Today' : selected.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          {!loaded && <div className="none">Loading…</div>}
          {loaded && selectedDayMeetings.length === 0 && <div className="none" style={{ padding: '4px 10px 10px' }}>No meetings.</div>}
          {selectedDayMeetings.map((m) => meeting(m, when(m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })))}
          {upcoming.length > 0 && <><hr /><div className="sec">Next meetings</div>{upcoming.map((m) => meeting(m, when(m).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })))}</>}
          {reminders.length > 0 && (
            <><hr /><div className="sec">Reminders</div>
              {reminders.map((r) => (
                <button key={r.id} type="button" className="item" onClick={() => goToDeal(r.deals?.id)}>
                  <Icon name="clock" /><span className="main"><span className="t">{r.message}</span>{(r.contacts?.name || r.deals?.title) && <><br /><span className="d">{r.contacts?.name || r.deals?.title}</span></>}</span>
                </button>
              ))}</>
          )}
        </div>
      )}
    </div>
  );
}
