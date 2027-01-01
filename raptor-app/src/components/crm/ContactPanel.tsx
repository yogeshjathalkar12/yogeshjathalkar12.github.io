import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import Modal, { fieldLabelStyle, fieldInputStyle, primaryBtnStyle, ghostBtnStyle } from '../../components/crm/Modal';
import { relativeTime } from '../../lib/crmHelpers';
import Icon, { kindIcon, kindName } from './Icon';
import { Avatar, Empty, RecordTabs, Score, Segmented } from './ui';
import { toolApiBase } from '../../lib/config';
import CompanyPicker, { type PickedCompany } from './CompanyPicker';
import MoreDetails from './MoreDetails';
import { findOrCreateCompany } from '../../lib/crmContacts';
import CustomFieldsSection from './CustomFieldsSection';
import AttachmentsSection from './AttachmentsSection';
import OwnerOnly from '../OwnerOnly';
import AssigneeSelect from './AssigneeSelect';
import RecordHistory from './RecordHistory';
import TasksSection from './TasksSection';
import PrivacySection from './PrivacySection';
import { selectAll } from '../../lib/selectAll';
import { moveToBin } from '../../lib/bulk';
import { useColumn } from '../../hooks/useColumn';
import TagsEditor from './TagsEditor';
import { CategorySelect, SpeakAgain } from './ContactCategories';
import { DesktopRecordTools } from '../../lib/desktop';
import PhoneCallButton from './PhoneCallButton';

const WHATSAPP_API = toolApiBase('whatsapp');

interface ContactPanelProps {
  contact: any | null;
  interactions: any[];
  onClose: () => void;
  onChanged: () => void;
}

export default function ContactPanel({ contact, interactions, onClose, onChanged }: ContactPanelProps) {
  const [status, setStatus] = useState(contact?.status || 'cold');
  const [activityType, setActivityType] = useState('note');
  const [content, setContent] = useState('');
  const hasBin = useColumn('contacts', 'deleted_at');
  const [history, setHistory] = useState<{ id: string | null; rows: any[] }>({ id: null, rows: [] });
  useEffect(() => {
    const id = contact?.id;
    if (!id) return undefined;
    let current = true;
    selectAll(() => supabase.from('interactions').select('*').eq('contact_id', id).order('created_at', { ascending: false }))
      .then(({ data }) => { if (current && data) setHistory({ id, rows: data }); });
    return () => { current = false; };
  }, [contact?.id, interactions]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- Edit mode: name/email/phone/company were previously read-only here
  // (only `status` had an input) - "edit everything, add things that
  // weren't added, like mail or a number" was the explicit ask. ---
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const hasJobTitle = useColumn('contacts', 'job_title');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCompany, setEditCompany] = useState<PickedCompany>({ id: null, name: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // --- WhatsApp thread state ---
  const [waLinks, setWaLinks] = useState<any[]>([]); // whatsapp_contacts rows linked to this CRM contact (one per connected number)
  const [waAccountId, setWaAccountId] = useState<string>('');
  const [waEvents, setWaEvents] = useState<any[]>([]);
  const [waLoading, setWaLoading] = useState(false);
  const [waReply, setWaReply] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(contact?.status || 'cold');
    setEditing(false);
    setEditError(null);
    if (contact) {
      fetchWaLinks();
    } else {
      setWaLinks([]);
      setWaEvents([]);
      setWaAccountId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id]);

  function startEditing() {
    setEditName(contact?.name || '');
    setEditJobTitle(contact.job_title || '');
    setEditEmail(contact?.email || '');
    setEditPhone(contact?.phone || '');
    setEditCompany({ id: contact?.companies?.name ? contact.company_id || null : null, name: contact?.companies?.name || '' });
    setEditError(null);
    setEditing(true);
  }

  async function handleDelete() {
    if (!confirm(hasBin ? `Delete ${contact.name}? It stays in the recycle bin for 30 days.` : `Delete ${contact.name}? This cannot be undone.`)) return;
    try {
      if (await moveToBin(supabase, 'contacts', [contact.id])) { onChanged(); onClose(); return; }
      // THE FIX (2026-10-01): deleting a contact used to surface a raw
      // Postgres foreign-key-violation error (e.g. "...violates foreign
      // key constraint calls_contact_id_fkey on table calls") the moment
      // that contact had ANY call logged, deal attached, reminder,
      // automation run, or WhatsApp thread - six different tables
      // reference contacts.id, and Postgres rejects the delete rather
      // than leave any of them dangling. None of those records are
      // actually meant to disappear with the contact (call history, deal
      // history, etc. should survive) - just unlinked from a contact that
      // no longer exists, same "keep the record, drop the specific link"
      // spirit as deleting a Campaign elsewhere in this CRM. All six
      // columns are nullable, so this is safe.
      await Promise.all([
        supabase.from('deals').update({ contact_id: null }).eq('contact_id', contact.id),
        supabase.from('reminders').update({ contact_id: null }).eq('contact_id', contact.id),
        supabase.from('automation_runs').update({ contact_id: null }).eq('contact_id', contact.id),
        supabase.from('interactions').update({ contact_id: null }).eq('contact_id', contact.id),
        supabase.from('calls').update({ contact_id: null }).eq('contact_id', contact.id),
        supabase.from('whatsapp_contacts').update({ crm_contact_id: null }).eq('crm_contact_id', contact.id),
        supabase.from('whatsapp_conversations').update({ crm_contact_id: null }).eq('crm_contact_id', contact.id),
      ]);

      const { error: deleteErr } = await supabase.from('contacts').delete().eq('id', contact.id);
      if (deleteErr) throw deleteErr;
      onChanged();
      onClose();
    } catch (err: any) {
      console.error('Failed to delete contact:', err);
      alert(err.message || 'Could not delete this contact.');
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError('Name is required.');
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      const companyId = editCompany.id ?? await findOrCreateCompany(editCompany.name);
      const { error: updateErr } = await supabase
        .from('contacts')
        .update({
          name: trimmedName,
          email: editEmail.trim() || null,
          phone: editPhone.trim() || null,
          company_id: companyId,
          ...(hasJobTitle ? { job_title: editJobTitle.trim() || null } : {}),
        })
        .eq('id', contact.id);
      if (updateErr) throw updateErr;
      onChanged();
      setEditing(false);
    } catch (err: any) {
      console.error('Failed to update contact:', err);
      setEditError(err.message || 'Could not save those changes.');
    } finally {
      setEditSaving(false);
    }
  }

  useEffect(() => {
    if (!waAccountId || !contact?.phone) {
      setWaEvents([]);
      return;
    }
    fetchWaEvents(waAccountId, contact.phone);

    const channel = supabase
      .channel(`wa-thread-${contact.id}-${waAccountId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'whatsapp_events', filter: `account_id=eq.${waAccountId}` },
        (payload: any) => {
          if (payload.new.contact_phone === contact.phone) {
            setWaEvents((prev) => [...prev, payload.new]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waAccountId, contact?.phone]);

  async function fetchWaLinks() {
    if (!contact?.phone) {
      setWaLinks([]);
      return;
    }
    try {
      const { data } = await supabase
        .from('whatsapp_contacts')
        .select('id, account_id, phone, whatsapp_accounts(id, label)')
        .eq('crm_contact_id', contact.id);
      setWaLinks(data || []);
      setWaAccountId(data && data.length > 0 ? data[0].account_id : '');
    } catch (err) {
      console.error('Failed to load WhatsApp link:', err);
    }
  }

  async function fetchWaEvents(accountId: string, phone: string) {
    setWaLoading(true);
    try {
      const { data } = await supabase
        .from('whatsapp_events')
        .select('*')
        .eq('account_id', accountId)
        .eq('contact_phone', phone)
        .order('created_at', { ascending: true })
        .limit(200);
      setWaEvents(data || []);
    } catch (err) {
      console.error('Failed to load WhatsApp thread:', err);
    } finally {
      setWaLoading(false);
    }
  }

  async function handleSendWaReply(e: React.FormEvent) {
    e.preventDefault();
    if (!waReply.trim() || !waAccountId || !contact?.phone) return;
    setWaSending(true);
    setWaError(null);
    try {
      const session = await requireSession();
      const resp = await fetch(`${WHATSAPP_API}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ account_id: waAccountId, phone: contact.phone, text: waReply.trim() }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not send message.');
      }
      setWaReply('');
    } catch (err: any) {
      setWaError(err.message || 'Could not send — the 24-hour reply window with this contact may have closed.');
    } finally {
      setWaSending(false);
    }
  }

  if (!contact) return null;

  // `interactions` (the newest activity of everyone) changing is the sign to read this contact's own history again
  const contactActivity = history.id === contact.id ? history.rows : interactions.filter((i) => i.contact_id === contact.id);
  const waMessages = waEvents.filter((e) => e.event_type === 'sent' || e.event_type === 'received');

  async function handleStatusChange(newStatus: string) {
    setStatus(newStatus);
    try {
      const { error: updateErr } = await supabase.from('contacts').update({ status: newStatus }).eq('id', contact.id);
      if (updateErr) throw updateErr;
      onChanged();
    } catch (err: any) {
      console.error('Failed to update status:', err);
      setError(err.message || 'Could not update status.');
    }
  }

  async function handleLogActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('interactions').insert({
        contact_id: contact.id,
        type: activityType,
        content: content.trim(),
      });
      if (insertErr) throw insertErr;

      await supabase.from('contacts').update({ last_interaction_at: new Date().toISOString() }).eq('id', contact.id);

      setContent('');
      onChanged();
    } catch (err: any) {
      console.error('Failed to log activity:', err);
      setError(err.message || 'Could not save that.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={!!contact} onClose={onClose} title={contact.name || 'Contact'} width={940} side>
      <div className="cx-rec-head">
        <div className="top">
          <Avatar name={contact.name} size={46} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{contact.name}</h2>
            <div className="sub">{[contact.job_title, contact.companies?.name || 'No company'].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div className="cx-facts">
          <div><div className="l">Email</div><div className="v">{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : 'Not known'}</div></div>
          <div><div className="l">Phone</div><div className="v">{contact.phone || 'Not known'}</div></div>
          <div><div className="l">Last contact</div><div className="v">{contact.last_interaction_at ? relativeTime(contact.last_interaction_at) : 'Never'}</div></div>
          {contact.lead_score !== null && contact.lead_score !== undefined && <div><div className="l">Lead score</div><div className="v"><Score value={contact.lead_score} /></div></div>}
        </div>
        <div className="acts">
          <Segmented label="Status" value={status} onChange={handleStatusChange} choices={[{ key: 'cold', label: 'Cold' }, { key: 'active', label: 'Active' }, { key: 'hot', label: 'Hot' }]} />
          <PhoneCallButton contactId={contact.id} hasPhone={!!contact.phone} style={{ fontSize: '0.82rem', padding: '0.42rem 0.8rem' }} />
          {contact.phone && <Link className="cx-btn" style={{ textDecoration: 'none' }} to={`/whatsapp/inbox?contact=${contact.id}`}><Icon name="whatsapp" />WhatsApp chat</Link>}
          {!editing && <OwnerOnly permission="edit"><button type="button" className="cx-btn" onClick={startEditing}><Icon name="edit" />Edit</button></OwnerOnly>}
          <OwnerOnly permission="delete"><button type="button" className="cx-btn plain danger" onClick={handleDelete}><Icon name="trash" />Delete</button></OwnerOnly>
        </div>
      </div>

      <div className="cx-rec">
        <aside>
          {editing && (
            <form onSubmit={handleSaveEdit} style={{ marginBottom: '1.4rem' }}>
              <h4>Edit contact</h4>
              <label style={fieldLabelStyle}>Name</label>
              <input style={fieldInputStyle} value={editName} onChange={(e) => setEditName(e.target.value)} required autoFocus placeholder="e.g. Jane Doe" />
              <label style={fieldLabelStyle}>Email</label>
              <input style={fieldInputStyle} type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="jane@acme.com" />
              <label style={fieldLabelStyle}>Phone</label>
              <input style={fieldInputStyle} value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="+1 555 000 0000" />
              {hasJobTitle && (
                <>
                  <label style={fieldLabelStyle}>Job title</label>
                  <input style={fieldInputStyle} value={editJobTitle} maxLength={160} onChange={(e) => setEditJobTitle(e.target.value)} />
                </>
              )}
              <label style={fieldLabelStyle}>Company</label>
              <CompanyPicker value={editCompany} onChange={setEditCompany} />
              {editError && <div className="cx-error">{editError}</div>}
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button type="button" style={ghostBtnStyle} onClick={() => setEditing(false)} disabled={editSaving}>Cancel</button>
                <button type="submit" style={primaryBtnStyle} disabled={editSaving}>{editSaving ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          )}
          <div className="cx-sec"><AssigneeSelect table="contacts" recordId={contact.id} value={contact.assignee_id ?? null} onChanged={onChanged} /></div>
          <CategorySelect contactId={contact.id} value={contact.category_id} onChanged={onChanged} />
          <SpeakAgain contact={contact} onChanged={onChanged} />
          <TagsEditor table="contacts" recordId={contact.id} tags={contact.tags} onChanged={onChanged} />
          <MoreDetails table="contacts" record={contact} onChanged={onChanged} />
          <CustomFieldsSection entityType="contact" entity={contact} onChanged={onChanged} />
          <PrivacySection contactId={contact.id} contactName={contact.name || ''} onErased={() => { onChanged(); onClose(); }} />
        </aside>
        <div className="side">
          <RecordTabs tabs={[
            { key: 'activity', label: 'Activity', count: contactActivity.length, content: (
              <div>
                <form onSubmit={handleLogActivity} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <select className="cx-input" aria-label="Kind of activity" value={activityType} onChange={(e) => setActivityType(e.target.value)}>
                    <option value="note">Note</option>
                    <option value="email">Email</option>
                    <option value="call">Call</option>
                    <option value="meeting">Meeting</option>
                  </select>
                  <input className="cx-input" style={{ flex: 1, minWidth: 0 }} aria-label="What happened" placeholder="What happened?" value={content} onChange={(e) => setContent(e.target.value)} />
                  <button type="submit" className="cx-btn primary" disabled={saving || !content.trim()}>{saving ? 'Adding…' : 'Add'}</button>
                </form>
                {error && <div className="cx-error">{error}</div>}
                {contactActivity.length === 0 ? <Empty icon="history" title="Nothing recorded yet">Notes, calls and messages with this person show here.</Empty> : (
                  <div className="cx-time">{contactActivity.map((i) => (
                    <div key={i.id} className="cx-ev">
                      <span className="cx-dot"><Icon name={kindIcon(i.type)} size={15} /></span>
                      <div className="main"><div className="x" dir="auto">{i.content}</div><div className="m">{kindName(i.type)} · {relativeTime(i.created_at)}</div></div>
                    </div>
                  ))}</div>
                )}
                <DesktopRecordTools kind="contact" record={contact} onChanged={onChanged} />
              </div>
            ) },
            { key: 'tasks', label: 'Tasks', content: <TasksSection contactId={contact.id} /> },
            { key: 'whatsapp', label: 'WhatsApp', count: waMessages.length, content: (
              <div>
                {waLinks.length > 1 && (
                  <select className="cx-input" aria-label="WhatsApp number" style={{ marginBottom: 12 }} value={waAccountId} onChange={(e) => setWaAccountId(e.target.value)}>
                    {waLinks.map((l) => <option key={l.account_id} value={l.account_id}>{l.whatsapp_accounts?.label || l.account_id}</option>)}
                  </select>
                )}
                {!contact.phone ? <Empty icon="whatsapp" title="No phone number">Add one to use WhatsApp with this person.</Empty>
                  : waLinks.length === 0 ? <Empty icon="whatsapp" title="No WhatsApp conversation yet">Connect a number under WhatsApp, Connection. Messages with this person then show here.</Empty> : (
                    <>
                      <div className="cx-chat">
                        {waLoading ? <div className="cx-empty">Loading…</div> : waMessages.length === 0 ? <div className="cx-empty">No messages yet.</div> : waMessages.map((e) => (
                          <div key={e.id} className={`bubble${e.direction === 'inbound' ? '' : ' me'}`}>
                            <div dir="auto">{e.body_text || <em>Template message</em>}</div>
                            <div className="when">{relativeTime(e.created_at)}</div>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleSendWaReply} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                        <input className="cx-input" style={{ flex: 1, minWidth: 0 }} aria-label="Reply on WhatsApp" placeholder="Reply on WhatsApp…" value={waReply} onChange={(e) => setWaReply(e.target.value)} />
                        <button type="submit" className="cx-btn primary" disabled={waSending || !waReply.trim()}>{waSending ? 'Sending…' : 'Send'}</button>
                      </form>
                      {waError && <div className="cx-error">{waError}</div>}
                      <p className="cx-note">You can write freely for 24 hours after their last message.</p>
                    </>
                  )}
              </div>
            ) },
            { key: 'files', label: 'Files', content: <AttachmentsSection entityType="contact" entityId={contact.id} /> },
            { key: 'history', label: 'Changes', content: <RecordHistory table="contacts" recordId={contact.id} refreshKey={[contact.updated_at, contact.assignee_id, contact.status, contact.name, contact.email, contact.phone, contact.company_id].join('|')} /> },
          ]} />
        </div>
      </div>
    </Modal>
  );
}
