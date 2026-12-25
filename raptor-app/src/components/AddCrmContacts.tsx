// Puts CRM contacts into the list an email campaign or a WhatsApp broadcast sends to. The contacts are read here, with the person's own
// sign-in (so they only get the ones they are allowed to see), and posted to the sending account's list.
import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { selectAll } from '../lib/selectAll';

const BATCH = 2000;

export default function AddCrmContacts({ channel, apiBase, accountId, onAdded }: {
  channel: 'email' | 'whatsapp'; apiBase: string; accountId: string; onAdded?: () => void;
}) {
  const [tag, setTag] = useState('');
  const [code, setCode] = useState('91');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null);
  const whatsapp = channel === 'whatsapp';

  async function add() {
    setBusy(true);
    setMessage(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not signed in.');
      const { data, error } = await selectAll(() => {
        const q = supabase.from('contacts').select('id, name, first_name, last_name, email, phone, tags, companies(name)');
        return tag.trim() ? q.contains('tags', [tag.trim()]) : q;
      });
      if (error) throw new Error(error.message);
      const people = (data || []).filter((c: any) => (whatsapp ? c.phone : c.email)).map((c: any) => {
        const words = String(c.name || '').trim().split(/\s+/);
        const who = { first_name: c.first_name || words[0] || '', last_name: c.last_name || words.slice(1).join(' '), tags: c.tags || [] };
        return whatsapp ? { ...who, phone: c.phone, crm_contact_id: c.id } : { ...who, email: c.email, company: c.companies?.name || '' };
      });
      if (people.length === 0) throw new Error(`No CRM contact${tag.trim() ? ' with that tag' : ''} has ${whatsapp ? 'a phone number' : 'an email address'}.`);

      let added = 0, confirmed = 0, already = 0, unusable = 0;
      for (let i = 0; i < people.length; i += BATCH) {
        const resp = await fetch(`${apiBase}/accounts/${accountId}/contacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ contacts: people.slice(i, i + BATCH), ...(whatsapp ? { consent, country_code: code } : {}) }),
        });
        const body = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(body.detail || `Could not add the contacts (${resp.status}).`);
        added += body.added || 0;
        confirmed += body.confirmed || 0;
        already += body.already_there || 0;
        unusable += (body.without_usable_email || 0) + (body.without_usable_phone || 0);
      }
      setMessage({ good: true, text: `Added ${added}.${confirmed ? ` Marked ${confirmed} already listed as agreed.` : ''} ${already} needed no change.${unusable ? ` ${unusable} had no usable ${whatsapp ? 'phone number' : 'email address'}.` : ''}` });
      onAdded?.();
    } catch (err: any) {
      setMessage({ good: false, text: err.message || 'Could not add the contacts.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '1rem 1.2rem', marginBottom: '1.2rem' }}>
      <div style={{ fontWeight: 650, marginBottom: '0.3rem' }}>Who can you send to?</div>
      <div style={{ fontSize: '0.78rem', color: 'var(--dim)', marginBottom: '0.7rem' }}>
        {whatsapp ? 'Broadcasts and sequences go to this number’s own list.' : 'Campaigns go to this mailbox’s own list.'} Add people from your CRM first.
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="cx-input" style={{ width: 220 }} placeholder="Only this CRM tag (optional)" value={tag} onChange={(e) => setTag(e.target.value)} />
        {whatsapp && <input className="cx-input" style={{ width: 90 }} aria-label="Country code for numbers without one" title="Country code for numbers without one" value={code} onChange={(e) => setCode(e.target.value)} />}
        <button type="button" className="cx-btn primary" onClick={add} disabled={busy || !accountId || (whatsapp && !consent)}>
          {busy ? 'Adding…' : 'Add my CRM contacts'}
        </button>
      </div>
      {whatsapp && (
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.78rem', color: 'var(--dim)', marginTop: '0.6rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          These people agreed to receive WhatsApp messages from us
        </label>
      )}
      {message && <div style={{ fontSize: '0.78rem', marginTop: '0.6rem', color: message.good ? 'var(--green, #3ecf8e)' : 'var(--red)' }}>{message.text}</div>}
    </div>
  );
}
