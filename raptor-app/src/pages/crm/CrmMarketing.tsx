import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/crm/Icon';
import { Empty, Loading } from '../../components/crm/ui';
import { fieldInputStyle, fieldLabelStyle } from '../../components/crm/Modal';
import { supabase } from '../../lib/supabaseClient';
import AudienceSegmentModal from '../../components/crm/AudienceSegmentModal';
import { selectAll } from '../../lib/selectAll';

export default function CrmMarketing() {
  const [segments, setSegments] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSegmentModal, setShowSegmentModal] = useState(false);

  // Email Dispatcher State
  const [selectedSegment, setSelectedSegment] = useState<string>('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchSuccess, setDispatchSuccess] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [segRes, conRes] = await Promise.all([
        supabase.from('audience_lists').select('*').order('created_at', { ascending: false }),
        selectAll(() => supabase.from('contacts').select('*')),
      ]);

      if (segRes.error) throw segRes.error;
      if (conRes.error) throw conRes.error;

      setSegments(segRes.data || []);
      setContacts(conRes.data || []);
    } catch (err) {
      console.error('Failed to load marketing data:', err);
    } finally {
      setLoading(false);
    }
  }

  function getSegmentRecipientCount(filterRules: any) {
    if (!filterRules) return contacts.length;
    return contacts.filter((c) => {
      if (filterRules.status && filterRules.status !== 'all' && c.status !== filterRules.status) return false;
      if (filterRules.min_score && (c.lead_score || 0) < filterRules.min_score) return false;
      return true;
    }).length;
  }

  async function handleDispatchEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSegment || !emailSubject.trim() || !emailBody.trim()) return;

    setDispatching(true);
    setDispatchSuccess(false);

    try {
      // Only a record: nothing on this screen sends an email, and the words on it say so.
      const { error } = await supabase.from('campaign_emails').insert({
        audience_list_id: selectedSegment,
        subject: emailSubject,
        body_template: emailBody,
        status: 'sent',
        sent_at: new Date().toISOString(),
      });

      if (error) throw error;

      setDispatchSuccess(true);
      setEmailSubject('');
      setEmailBody('');
    } catch (err) {
      console.error('Failed to dispatch campaign:', err);
    } finally {
      setDispatching(false);
    }
  }

  if (loading) return <Loading what="audience lists" />;

  return (
    <div>
      <div className="crm-bar">
        <p className="cx-lead" style={{ margin: 0 }}>Audience lists are groups of contacts that keep themselves up to date.</p>
        <div className="cx-push"><button type="button" className="cx-btn primary" onClick={() => setShowSegmentModal(true)}><Icon name="plus" />New audience list</button></div>
      </div>

      <div className="cx-two">
        <div className="cx-panel">
          <h3>Audience lists</h3>
          {segments.length === 0 ? <Empty icon="users" title="No lists yet">A list picks contacts by status or lead score.</Empty> : segments.map((s) => {
            const count = getSegmentRecipientCount(s.filter_rules);
            return (
              <div key={s.id} className="cx-row">
                <span className="cx-dot"><Icon name="users" size={15} /></span>
                <div className="main"><div className="t">{s.name}</div>{s.description && <div className="d">{s.description}</div>}</div>
                <span className="r">{count} contact{count === 1 ? '' : 's'}</span>
              </div>
            );
          })}
        </div>

        <div className="cx-panel">
          <h3 style={{ marginBottom: 4 }}>Note an email to a list</h3>
          <p className="cx-note">This keeps a record that a mail went to a list. It does not send anything: send it from <Link to="/email" className="cx-link" style={{ font: 'inherit' }}>Email</Link>.</p>
          <form onSubmit={handleDispatchEmail}>
            <label style={fieldLabelStyle} htmlFor="mk-list">Audience list</label>
            <select id="mk-list" style={fieldInputStyle} value={selectedSegment} onChange={(e) => setSelectedSegment(e.target.value)} required>
              <option value="">Choose a list</option>
              {segments.map((s) => <option key={s.id} value={s.id}>{s.name} ({getSegmentRecipientCount(s.filter_rules)} contacts)</option>)}
            </select>
            <label style={fieldLabelStyle} htmlFor="mk-subject">Subject</label>
            <input id="mk-subject" style={fieldInputStyle} value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} required />
            <label style={fieldLabelStyle} htmlFor="mk-body">Message</label>
            <textarea id="mk-body" style={{ ...fieldInputStyle, minHeight: 120, resize: 'vertical' }} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} required />
            {dispatchSuccess && <p className="cx-note" role="status" style={{ color: 'var(--green)' }}>Saved in the record.</p>}
            <button type="submit" className="cx-btn primary" disabled={dispatching}>{dispatching ? 'Saving…' : 'Save the record'}</button>
          </form>
        </div>
      </div>

      <AudienceSegmentModal open={showSegmentModal} onClose={() => setShowSegmentModal(false)} onCreated={fetchData} />
    </div>
  );
}
