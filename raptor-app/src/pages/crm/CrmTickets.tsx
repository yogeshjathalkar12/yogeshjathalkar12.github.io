import { useEffect, useState } from 'react';
import Icon from '../../components/crm/Icon';
import { Empty, Loading, Menu, MenuItem, Pill, SearchBox, Segmented, Who, type Tone } from '../../components/crm/ui';
import { supabase } from '../../lib/supabaseClient';
import { relativeTime } from '../../lib/crmHelpers';
import NewTicketModal from '../../components/crm/NewTicketModal';
import BulkImportModal from '../../components/crm/BulkImportModal';
import ExportButton from '../../components/crm/ExportButton';
import OwnerOnly from '../../components/OwnerOnly';
import { TICKETS_IMPORT_SCHEMA } from '../../lib/ticketImportSchema';
import { selectAll } from '../../lib/selectAll';
import { useSearchParams } from 'react-router-dom';
import TicketPanel from '../../components/crm/TicketPanel';
import { useColumn } from '../../hooks/useColumn';
import { useAuth } from '../../hooks/AuthContext';
import { useMemberLabels } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import { TABLE_PAGE } from '../../lib/paging';
import { type TicketView, dueLabel, inView, isOverdueTicket } from '../../lib/tickets';

const PRIORITY_TONE: Record<string, Tone> = { low: '', medium: 'info', high: 'warn', urgent: 'bad' };
const STATUSES: [string, string][] = [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']];
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function CrmTickets() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const helpdesk = useColumn('tickets', 'due_at') === true;          // 2026-11-29_h_helpdesk.sql
  const { user } = useAuth();
  const [view, setView] = useState<TicketView>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [limit, setLimit] = useState(TABLE_PAGE);
  const [params, setParams] = useSearchParams();
  const names = useMemberLabels(tickets.map((t) => t.assignee_id));

  // a notification links here with ?open=<ticket id>
  useEffect(() => {
    const wanted = params.get('open');
    if (!wanted || tickets.length === 0) return;
    if (tickets.some((t) => t.id === wanted)) setOpenId(wanted);
    setParams({}, { replace: true });
  }, [tickets, params, setParams]);

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-tickets-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    try {
      const [ticketsRes, contactsRes] = await Promise.all([
        selectAll(() => supabase
          .from('tickets')
          .select('*, contacts(id, name, companies(id, name))')
          .order('created_at', { ascending: false })),
        selectAll(() => supabase.from('contacts').select('id, name, companies(id, name)').order('name', { ascending: true })),
      ]);

      if (ticketsRes.error) throw ticketsRes.error;
      if (contactsRes.error) throw contactsRes.error;

      setTickets(ticketsRes.data || []);
      setContacts(contactsRes.data || []);
    } catch (err) {
      console.error('Failed to load tickets:', err);
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(ticketId: string, newStatus: string) {
    try {
      const { error } = await supabase
        .from('tickets')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', ticketId);

      if (error) throw error;
      fetchAll();
    } catch (err) {
      console.error('Failed to update ticket status:', err);
    }
  }

  const q = search.trim().toLowerCase();
  const filtered = tickets.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (helpdesk && !inView(t, view, user?.id)) return false;
    if (!q) return true;
    return (
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.contacts?.name || '').toLowerCase().includes(q)
    );
  });

  const exportRows = tickets.map((t) => ({
    title: t.title,
    status: t.status,
    priority: t.priority,
    category: t.category,
    contact: t.contacts?.name || '',
    created_at: t.created_at,
  }));

  if (loading) return <Loading what="tickets" />;

  return (
    <div>
      <div className="crm-bar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search tickets or contacts…" />
        {helpdesk && <Segmented label="Which tickets" value={view} onChange={setView} choices={[{ key: 'all', label: 'All' }, { key: 'mine', label: 'Mine' }, { key: 'overdue', label: 'Overdue', count: tickets.filter((t) => isOverdueTicket(t)).length, bad: true }]} />}
        <select aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">Every status</option>
          {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <div className="cx-push">
          <Menu label="More" icon="more" iconOnly>
            <OwnerOnly><MenuItem icon="upload" onClick={() => setShowImportModal(true)}>Import tickets</MenuItem></OwnerOnly>
            <ExportButton
              data={exportRows}
              columns={[
                { key: 'title', label: 'Subject' },
                { key: 'status', label: 'Status' },
                { key: 'priority', label: 'Priority' },
                { key: 'category', label: 'Category' },
                { key: 'contact', label: 'Contact' },
              ]}
              filename="support-tickets"
            />
          </Menu>
          <button type="button" className="cx-btn primary" onClick={() => setShowNewModal(true)}><Icon name="plus" />New ticket</button>
        </div>
      </div>

      <div className="vt">
        {filtered.length === 0 ? (
          <Empty title={tickets.length === 0 ? 'No tickets yet' : 'No tickets match'}>{tickets.length === 0 ? 'Log what a customer reports, so nobody has to remember it.' : 'Try another word, status or view.'}</Empty>
        ) : (
          <table>
            <thead><tr>
              <th>Subject</th><th>Contact</th><th>Priority</th><th>Category</th><th>Status</th>
              {helpdesk && <th>Handled by</th>}{helpdesk && <th>Due</th>}<th>Created</th>
            </tr></thead>
            <tbody>
              {filtered.slice(0, limit).map((t) => (
                <tr key={t.id} className={`vt-row${helpdesk ? '' : ' static'}`} tabIndex={helpdesk ? 0 : undefined} onClick={helpdesk ? () => setOpenId(t.id) : undefined}
                  onKeyDown={helpdesk ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setOpenId(t.id); } : undefined}>
                  <td className="bold"><div className="two">{t.title}{t.description && <small>{t.description}</small>}</div></td>
                  <td><div className="two">{t.contacts?.name || <span style={{ color: 'var(--dim2)' }}>—</span>}{t.contacts?.companies?.name && <small>{t.contacts.companies.name}</small>}</div></td>
                  <td><Pill tone={PRIORITY_TONE[t.priority] ?? ''}>{capital(t.priority || 'low')}</Pill></td>
                  <td className="dim">{capital(t.category || 'general')}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <select className="cx-input" aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => updateStatus(t.id, e.target.value)}>
                      {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </td>
                  {helpdesk && <td><Who name={t.assignee_id ? shortName(names[t.assignee_id]) : null} /></td>}
                  {helpdesk && <td className={isOverdueTicket(t) ? 'late' : 'dim'}>{dueLabel(t)}</td>}
                  <td className="dim">{relativeTime(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {filtered.length > limit && <button type="button" className="cx-btn" style={{ marginTop: 10 }} onClick={() => setLimit(limit + TABLE_PAGE)}>Show more ({filtered.length - limit} more)</button>}

      {/* Modals */}
      <TicketPanel ticket={tickets.find((t) => t.id === openId) || null} onClose={() => setOpenId(null)} onChanged={fetchAll} />
      <NewTicketModal open={showNewModal} contacts={contacts} onClose={() => setShowNewModal(false)} onCreated={fetchAll} />
      <BulkImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        tableName="tickets"
        schema={TICKETS_IMPORT_SCHEMA}
        onImported={fetchAll}
      />
    </div>
  );
}