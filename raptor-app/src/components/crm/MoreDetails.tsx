import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useOrg } from '../../hooks/OrgContext';
import { DETAIL_KINDS, type DetailKind, type MoreDetail, addDetail, readMore, removeDetail, webAddress } from '../../lib/moreDetails';
import { fieldInputStyle } from './Modal';
import Icon from './Icon';

// More emails, phones, addresses and websites on a company or contact, each with a name of its own ("Accounts", "Pune office") if wanted.

const shownAs = (d: MoreDetail) => {
  if (d.kind === 'email') return <a href={`mailto:${d.value}`}>{d.value}</a>;
  const site = d.kind === 'website' ? webAddress(d.value) : '';
  return site ? <a href={site} target="_blank" rel="noreferrer noopener">{d.value}</a> : <>{d.value}</>;
};

export default function MoreDetails({ table, record, onChanged }: { table: 'companies' | 'contacts'; record: any; onChanged: () => void }) {
  const { can } = useOrg();
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<DetailKind>('email');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setAdding(false); setLabel(''); setValue(''); setError(''); }, [record.id]);

  // the record is read again first: somebody else may have changed it since this window opened
  async function write(change: (fresh: any) => Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError('');
    try {
      const fresh = await supabase.from(table).select('*').eq('id', record.id).maybeSingle();
      if (fresh.error) throw fresh.error;
      if (!fresh.data) throw new Error('This record is no longer there.');
      const { data, error: failed } = await supabase.from(table).update(change(fresh.data)).eq('id', record.id).select('id');
      if (failed) throw failed;
      if (!(data || []).length) throw new Error('You cannot change this record.');
      onChanged();
      return true;
    } catch (e: any) {
      setError(e.message || 'That could not be saved.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await write((fresh) => addDetail(table, fresh, { kind, label, value }))) { setKind('email'); setLabel(''); setValue(''); setAdding(false); }
  }

  const list = readMore(record.custom_fields);
  const edit = can('edit');
  const chosen = DETAIL_KINDS.find((k) => k.key === kind)!;
  const box = { ...fieldInputStyle, marginBottom: 0 } as const;
  if (!list.length && !edit) return null;
  return (
    <div className="cx-more-details">
      {DETAIL_KINDS.flatMap((k) => list.filter((d) => d.kind === k.key).map((d, i) => (
        <div key={`${d.kind}${d.label}${d.value}${i}`} className="line">
          <div className="main"><div className="l">{d.label || k.label}</div><div className="v">{shownAs(d)}</div></div>
          {edit && <button type="button" className="cx-btn plain icon" disabled={saving} aria-label={`Remove ${d.value}`} title="Remove"
            onClick={() => { if (confirm(`Remove ${d.value}?`)) write((fresh) => removeDetail(fresh, d)); }}><Icon name="close" size={13} /></button>}
        </div>
      )))}
      {edit && !adding && <button type="button" className="cx-btn" onClick={() => setAdding(true)}><Icon name="plus" />Add email, phone, address or website</button>}
      {adding && (
        <form onSubmit={add}>
          <div className="cx-seg" role="group" aria-label="What to add">
            {DETAIL_KINDS.map((k) => <button key={k.key} type="button" aria-pressed={kind === k.key} onClick={() => { setKind(k.key); setError(''); }}>{k.label}</button>)}
          </div>
          <input style={box} value={value} onChange={(e) => setValue(e.target.value)} placeholder={chosen.placeholder} aria-label={chosen.label} autoFocus />
          <input style={box} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Name it, if you like: Accounts, Pune office" aria-label="Name for it" />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="cx-btn primary" disabled={saving || !value.trim()}>{saving ? 'Saving…' : 'Add'}</button>
            <button type="button" className="cx-btn plain" disabled={saving} onClick={() => { setAdding(false); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}
      {error && <div className="cx-error">{error}</div>}
    </div>
  );
}
