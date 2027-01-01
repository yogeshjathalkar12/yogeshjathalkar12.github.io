import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useColumn } from '../../hooks/useColumn';
import Modal, { fieldLabelStyle, fieldInputStyle, primaryBtnStyle, ghostBtnStyle } from './Modal';
import CompanyPicker, { type PickedCompany } from './CompanyPicker';
import { supabase } from '../../lib/supabaseClient';
import type { ContactCategory } from '../../lib/contactCategories';
import { findOrCreateCompany, findOrCreateContact } from '../../lib/crmContacts';

const STATUS_OPTIONS = ['cold', 'active', 'hot'];

interface NewContactModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  categories?: ContactCategory[];
  /** the category being looked at: a new contact starts in it */
  category?: string;
  /** opened from a company's window: the company is filled in */
  company?: { id: string; name: string };
}

export default function NewContactModal({ open, onClose, onCreated, categories = [], category, company: startsWith }: NewContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const noCompany = (): PickedCompany => (startsWith ? { id: startsWith.id, name: startsWith.name } : { id: null, name: '' });
  const [company, setCompany] = useState<PickedCompany>(noCompany);
  const [otherCompany, setOtherCompany] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const hasJobTitle = useColumn('contacts', 'job_title');
  const [picked, setPicked] = useState<string | null>(null);
  const categoryId = picked ?? (categories.some((c) => c.id === category) ? category! : '');
  const [status, setStatus] = useState('cold');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchedExisting, setMatchedExisting] = useState<any | null>(null);

  function reset() {
    setName(''); setEmail(''); setPhone(''); setCompany(noCompany()); setOtherCompany(false); setJobTitle(''); setStatus('cold'); setPicked(null);
    setError(null); setMatchedExisting(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const companyId = company.id ?? await findOrCreateCompany(company.name);
      const { contact, created } = await findOrCreateContact({ name, email, phone, companyId, status });
      // a new contact takes the title typed; one already on file only gets it if it had none
      if (hasJobTitle && jobTitle.trim() && (created || !contact.job_title)) {
        const { error: titleErr } = await supabase.from('contacts').update({ job_title: jobTitle.trim() }).eq('id', contact.id);
        if (titleErr) throw titleErr;
      }

      if (categoryId && (created || !contact.category_id)) {
        const { error: categoryErr } = await supabase.from('contacts').update({ category_id: categoryId }).eq('id', contact.id);
        if (categoryErr) throw categoryErr;
      }

      onCreated();

      if (created) {
        reset();
        onClose();
      } else {
        // Don't silently create a duplicate — tell the user we found (and,
        // if anything was missing, updated) their existing record instead.
        setOtherCompany(!!companyId && contact.company_id !== companyId);
        setMatchedExisting(contact);
      }
    } catch (err: any) {
      console.error('Failed to create contact:', err);
      setError(err.message || 'Could not save the contact.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title={matchedExisting ? 'Already on File' : 'New contact'}>
      {matchedExisting ? (
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--dim)', marginBottom: '1.4rem' }}>
            <strong style={{ color: 'var(--white)' }}>{matchedExisting.name}</strong> already exists as a
            contact — we linked to that record instead of creating a duplicate.
            {otherCompany && <> They are filed under another company, and that was not changed. <Link className="cx-link" to={`/crm/contacts?open=${matchedExisting.id}`}>Open the contact</Link> to change it.</>}
          </div>
          <button type="button" style={primaryBtnStyle} onClick={handleClose}>Got it</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <label style={fieldLabelStyle}>Name</label>
          <input style={fieldInputStyle} value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Jane Doe" />

          <label style={fieldLabelStyle}>Email</label>
          <input style={fieldInputStyle} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@acme.com" />

          <label style={fieldLabelStyle}>Phone</label>
          <input style={fieldInputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 000 0000" />

          {hasJobTitle && (

            <>

              <label style={fieldLabelStyle}>Job title</label>

              <input style={fieldInputStyle} value={jobTitle} maxLength={160} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Head of Purchasing" />

            </>

          )}

          <label style={fieldLabelStyle}>Company</label>
          <CompanyPicker value={company} onChange={setCompany} />

          {categories.length > 0 && (
            <>
              <label style={fieldLabelStyle}>Category</label>
              <select style={fieldInputStyle} aria-label="Category" value={categoryId} onChange={(e) => setPicked(e.target.value)}>
                <option value="">No category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </>
          )}

          <label style={fieldLabelStyle}>Status</label>
          <select style={fieldInputStyle} value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          {error && <div style={{ color: 'var(--red)', fontSize: '0.8rem', marginBottom: '1rem' }}>{error}</div>}

          <div style={{ display: 'flex', gap: '0.7rem', marginTop: '0.4rem' }}>
            <button type="button" style={ghostBtnStyle} onClick={handleClose} disabled={saving}>Cancel</button>
            <button type="submit" style={primaryBtnStyle} disabled={saving}>{saving ? 'Saving…' : 'Save Contact'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}