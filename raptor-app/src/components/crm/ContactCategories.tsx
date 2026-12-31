import { useId, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useOrg } from '../../hooks/OrgContext';
import { categoriesChanged, useContactCategories } from '../../hooks/useContactCategories';
import { type ContactCategory, TONES, categoryProblem, nextTone, rhythmChoices, toneColour } from '../../lib/contactCategories';
import Icon from './Icon';
import Modal, { fieldLabelStyle } from './Modal';

export const CategoryDot = ({ tone }: { tone?: string | null }) => <span aria-hidden="true" style={{ flex: 'none', width: 9, height: 9, borderRadius: 5, background: toneColour(tone) }} />;
export const CategoryName = ({ category }: { category?: ContactCategory }) => (category
  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><CategoryDot tone={category.tone} />{category.name}</span> : null);

/** The row above the list: All, each category, No category, and the button to change them. */
export function CategoryTabs({ categories, value, counts, onChange, onManage }: {
  categories: ContactCategory[]; value: string; counts?: Record<string, number>; onChange: (choice: string) => void; onManage?: () => void;
}) {
  const tab = (key: string, label: string, tone?: string) => (
    <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} style={{ flex: 'none' }}>
      {tone && <CategoryDot tone={tone} />}{label}{counts && <span className="n">{counts[key] || 0}</span>}
    </button>
  );
  if (!categories.length && !onManage) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
      {categories.length > 0 && (
        <div className="cx-seg" role="group" aria-label="Category" style={{ maxWidth: '100%', minWidth: 0, overflowX: 'auto' }}>
          {tab('all', 'All')}{categories.map((c) => tab(c.id, c.name, c.tone))}{tab('none', 'No category')}
        </div>
      )}
      {onManage && <button type="button" className="cx-btn plain small" style={{ flex: 'none' }} onClick={onManage}><Icon name={categories.length ? 'edit' : 'plus'} />{categories.length ? 'Edit categories' : 'Sort contacts into categories'}</button>}
    </div>
  );
}

/** The category of one contact. Saved at once. */
export function CategorySelect({ contactId, value, onChanged }: { contactId: string; value: string | null | undefined; onChanged: () => void }) {
  const { installed, categories } = useContactCategories();
  const { can } = useOrg();
  const [error, setError] = useState('');
  const id = useId();
  if (!installed || !categories.length) return null;
  async function save(next: string) {
    setError('');
    const { data, error: failed } = await supabase.from('contacts').update({ category_id: next || null }).eq('id', contactId).select('id');
    if (failed || !data?.length) setError(failed?.message || 'You cannot change this contact.');
    else onChanged();
  }
  return (
    <div className="cx-sec">
      <label style={fieldLabelStyle} htmlFor={id}>Category</label>
      <select id={id} className="cx-input" style={{ width: '100%', marginBottom: 12 }} disabled={!can('edit')} value={value || ''} onChange={(e) => save(e.target.value)}>
        <option value="">No category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {error && <div className="cx-error">{error}</div>}
    </div>
  );
}

/** When to speak to this contact again: their own rhythm and one chosen day. Saved at once. */
export function SpeakAgain({ contact, onChanged }: { contact: { id: string; category_id?: string | null; next_contact_on?: string | null; contact_every?: number | null }; onChanged: () => void }) {
  const { rhythm, categories } = useContactCategories();
  const { can } = useOrg();
  const [error, setError] = useState('');
  const id = useId();
  if (!rhythm) return null;
  const usual = categories.find((c) => c.id === contact.category_id);
  async function save(change: { next_contact_on?: string | null; contact_every?: number | null }) {
    setError('');
    const { data, error: failed } = await supabase.from('contacts').update(change).eq('id', contact.id).select('id');
    if (failed || !data?.length) setError(failed?.message || 'You cannot change this contact.');
    else onChanged();
  }
  const own = contact.contact_every;
  return (
    <div className="cx-sec">
      <label style={fieldLabelStyle} htmlFor={id}>How often to speak</label>
      <select id={id} className="cx-input" style={{ width: '100%', marginBottom: 12 }} disabled={!can('edit')} value={own ?? ''} onChange={(e) => save({ contact_every: e.target.value === '' ? null : Number(e.target.value) })}>
        <option value="">{usual?.every_days ? `Same as ${usual.name} (every ${usual.every_days} days)` : 'No reminders'}</option>
        {usual?.every_days || own === 0 ? <option value={0}>Never remind me</option> : null}
        {rhythmChoices(own).filter(([n]) => n).map(([n, l]) => <option key={l} value={n!}>{l}</option>)}
      </select>
      <label style={fieldLabelStyle} htmlFor={`${id}d`}>Speak again on</label>
      <input id={`${id}d`} type="date" className="cx-input" style={{ width: '100%', marginBottom: 12 }} disabled={!can('edit')} key={contact.next_contact_on || ''} defaultValue={contact.next_contact_on || ''}
        onBlur={(e) => { if (e.target.value !== (contact.next_contact_on || '')) save({ next_contact_on: e.target.value || null }); }} />
      {error && <div className="cx-error">{error}</div>}
    </div>
  );
}

function Tones({ value, onPick, name }: { value: string; onPick: (tone: string) => void; name: string }) {
  return (
    <span role="group" aria-label={`Colour of ${name || 'the new category'}`} style={{ display: 'inline-flex', gap: 4 }}>
      {TONES.map(([tone, label, colour]) => (
        <button key={tone} type="button" aria-label={label} title={label} aria-pressed={tone === value} onClick={() => onPick(tone)}
          style={{ width: 24, height: 24, minHeight: 0, padding: 0, borderRadius: 12, border: `2px solid ${tone === value ? 'var(--white)' : 'transparent'}`, background: 'none', boxShadow: 'none', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: colour }} />
        </button>
      ))}
    </span>
  );
}

/** Add, rename, recolour and delete the company's categories. */
export function CategoriesModal({ open, categories, counts, onClose, onChanged }: {
  open: boolean; categories: ContactCategory[]; counts?: Record<string, number>; onClose: () => void; onChanged: () => void;
}) {
  const { rhythm } = useContactCategories();
  const [name, setName] = useState('');
  const [tone, setTone] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});      // what is being typed over an existing name
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const colour = tone || nextTone(categories);

  async function run(work: () => PromiseLike<{ data: any; error: any }>, after?: () => void) {
    setBusy(true); setError('');
    const { data, error: failed } = await work();
    setBusy(false);
    if (failed) return setError(failed.code === '23505' ? 'There is already a category with that name.' : failed.message);
    if (!data?.length) return setError('Only the person who made this category, an owner or an admin can change it.');
    after?.();
    categoriesChanged();
    return onChanged();
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    const problem = categoryProblem(name, categories);
    if (problem) { setError(problem); return; }
    run(() => supabase.from('contact_categories').insert({ name: name.trim().replace(/\s+/g, ' '), tone: colour, sort_order: categories.length }).select('id'), () => { setName(''); setTone(''); });
  }
  function rename(c: ContactCategory) {
    const next = (names[c.id] ?? c.name).trim().replace(/\s+/g, ' ');
    if (next === c.name) return;
    const problem = categoryProblem(next, categories, c.id);
    if (problem) { setError(problem); return; }
    run(() => supabase.from('contact_categories').update({ name: next }).eq('id', c.id).select('id'), () => setNames(({ [c.id]: _gone, ...rest }) => rest));
  }
  function remove(c: ContactCategory) {
    const n = counts?.[c.id] || 0;
    if (!window.confirm(`Delete the category ${c.name}? ${n ? `Its ${n} ${n === 1 ? 'contact is' : 'contacts are'} kept, in no category.` : 'No contact is deleted.'}`)) return;
    run(() => supabase.from('contact_categories').delete().eq('id', c.id).select('id'));
  }
  return (
    <Modal open={open} onClose={() => { setError(''); setNames({}); onClose(); }} title="Contact categories" width={rhythm ? 680 : 560}>
      <p style={{ margin: '0 0 14px', color: 'var(--dim)', fontSize: '0.86rem' }}>Everyone in your company uses the same categories.{rhythm && ' Choose how often to speak to each: people show up under Today when it is time.'}</p>
      {categories.map((c) => (
        <div key={c.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
          <input className="cx-input" aria-label={`Name of ${c.name}`} style={{ flex: '1 1 150px', minWidth: 0 }} maxLength={40} value={names[c.id] ?? c.name} onChange={(e) => setNames({ ...names, [c.id]: e.target.value })}
            onBlur={() => rename(c)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          <Tones name={c.name} value={c.tone} onPick={(t) => { if (t !== c.tone) run(() => supabase.from('contact_categories').update({ tone: t }).eq('id', c.id).select('id')); }} />
          {rhythm && (
            <select className="cx-input" aria-label={`How often to speak to ${c.name}`} disabled={busy} value={c.every_days || ''} onChange={(e) => run(() => supabase.from('contact_categories').update({ every_days: Number(e.target.value) || null }).eq('id', c.id).select('id'))}>
              {rhythmChoices(c.every_days).map(([n, l]) => <option key={l} value={n || ''}>{l}</option>)}
            </select>
          )}
          <button type="button" className="cx-btn plain icon danger" disabled={busy} aria-label={`Delete ${c.name}`} title="Delete" onClick={() => remove(c)}><Icon name="trash" /></button>
        </div>
      ))}
      <form onSubmit={add} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 14 }}>
        <input className="cx-input" aria-label="New category" placeholder="New category, for example Customer" style={{ flex: '1 1 150px', minWidth: 0 }} maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} />
        <Tones name="" value={colour} onPick={setTone} />
        <button type="submit" className="cx-btn primary" disabled={busy || !name.trim()}>Add</button>
      </form>
      {error && <div role="alert" className="cx-error" style={{ marginTop: 10 }}>{error}</div>}
    </Modal>
  );
}
