import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/AuthContext';
import { useOrg } from '../../hooks/OrgContext';
import { useColumn } from '../../hooks/useColumn';
import { useContactCategories } from '../../hooks/useContactCategories';
import { type DayData, type DayPerson, RESULTS, againAfter, againChoices, loadPeopleToday, peopleToday, saveResult } from '../../lib/contactToday';
import { CategoriesModal, CategoryName } from '../../components/crm/ContactCategories';
import PhoneCallButton from '../../components/crm/PhoneCallButton';
import Icon from '../../components/crm/Icon';
import { Avatar, Empty, Loading } from '../../components/crm/ui';

// CRM > Today > People to contact (lib/contactToday.ts): who waits for an answer, who you planned to speak to, who has been quiet for too long.

const waLink = (phone?: string | null) => (/^\s*(\+|00)/.test(phone || '') ? `https://wa.me/${phone!.replace(/\D/g, '').replace(/^00/, '')}` : null);

/** "How did it go?": what happened, a note, and when to speak again. */
function Result({ person, channel, onSaved, onClose }: { person: DayPerson; channel: string; onSaved: () => void; onClose: () => void }) {
  const [result, setResult] = useState(channel === 'call' ? '' : 'sent');
  const [again, setAgain] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const choices = againChoices(person.every);
  async function save() {
    setBusy(true); setError('');
    try { await saveResult(supabase, person.contact!.id, channel, result, note, choices.find((c) => c.key === again)?.date || null); onSaved(); } catch (e: any) { setError(e.message); setBusy(false); }
  }
  return (
    <div className="td-result">
      <div className="cx-seg" role="group" aria-label="How did it go?">
        {RESULTS.map((r) => <button key={r.key} type="button" aria-pressed={result === r.key} onClick={() => { setResult(r.key); setAgain(againAfter(r.key)); }}>{r.label}</button>)}
      </div>
      <input className="cx-input" aria-label="Note" placeholder="Anything to remember?" style={{ flex: '1 1 180px', minWidth: 0 }} value={note} onChange={(e) => setNote(e.target.value)} />
      <select className="cx-input" aria-label="Speak again" value={again} onChange={(e) => setAgain(e.target.value)}>{choices.map((c) => <option key={c.key} value={c.key}>{c.key ? `Speak again: ${c.label}` : c.label}</option>)}</select>
      <button type="button" className="cx-btn primary small" disabled={busy || !result} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" className="cx-btn plain small" onClick={onClose}>Cancel</button>
      {error && <div role="alert" className="cx-error" style={{ flexBasis: '100%', margin: 0 }}>{error}</div>}
    </div>
  );
}

export default function CrmToday() {
  const { user } = useAuth();
  const { can } = useOrg();
  const ready = useColumn('contacts', 'next_contact_on');
  const { categories } = useContactCategories();
  const [data, setData] = useState<DayData | null>(null);
  const [error, setError] = useState('');
  const [managing, setManaging] = useState(false);
  const [open, setOpen] = useState<{ key: string; channel: string } | null>(null);
  const me = user?.id || null;

  const load = useCallback(async () => {
    if (!me) return;
    try { setData(await loadPeopleToday(supabase, me)); setError(''); } catch (e: any) { setError(e.message || 'Could not load the list.'); }
  }, [me]);
  useEffect(() => {
    if (!ready) return undefined;
    load();
    const back = () => { if (document.visibilityState === 'visible') load(); };          // back from the call or from WhatsApp
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [ready, load]);
  const { people, more } = useMemo(() => (data ? peopleToday({ ...data, me }) : { people: [], more: 0 }), [data, me]);

  if (ready === false) return <Empty icon="phone" title="This list is not switched on yet">The database file 2026-12-31_b_whatsapp_daily.sql has to be run first.</Empty>;
  if (!data) return error ? <div role="alert" className="cx-error">{error}</div> : <Loading rows={6} what="people" />;
  const rhythm = data.rhythms.some((r) => r.every_days);
  const settings = can('edit') && <button type="button" className="cx-btn plain small" onClick={() => setManaging(true)}><Icon name="clock" />How often to speak</button>;
  return (
    <div>
      <div className="crm-bar">
        <span className="cx-totals" style={{ margin: 0 }}><span><b>{people.length}</b> to contact{data.done ? <> · <b>{data.done}</b> spoken to today</> : null}</span></span>
        <span style={{ flex: 1 }} />{settings}
      </div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      {people.length === 0 && (
        <div className="cx-list"><Empty icon="check" title={data.done ? 'Everybody for today is done' : 'Nobody to contact today'}>
          {rhythm ? 'People come back here when they write to you, or when it is time to speak again.' : 'Set how often you want to speak to customers, contractors or vendors, and they show up here when it is time.'}
        </Empty></div>
      )}
      {people.length > 0 && (
        <div className="cx-list">
          {people.map((p) => {
            const wa = waLink(p.contact?.phone);
            const ask = (channel: string) => setOpen({ key: p.key, channel });
            return (
              <div key={p.key} className={`td-row ${p.kind}`}>
                <Avatar name={p.name} size={38} />
                <div className="who">
                  <div className="t">{p.contact ? <Link to={`/crm/contacts?open=${p.contact.id}`}>{p.name}</Link> : p.name}
                    {p.contact?.category_id && <span className="c"><CategoryName category={categories.find((c) => c.id === p.contact!.category_id)} /></span>}</div>
                  <div className="d">{p.contact?.companies?.name ? `${p.contact.companies.name} · ` : ''}<span className={p.kind === 'reply' ? 'late' : ''}>{p.why}</span></div>
                  {p.chat?.last_message_preview && <div className="q" dir="auto">{p.chat.last_message_preview}</div>}
                </div>
                <div className="acts">
                  {p.chat ? <Link className="cx-btn primary small" to={`/whatsapp/inbox?open=${p.chat.id}`}><Icon name="whatsapp" size={14} />Answer</Link> : (
                    <>
                      {p.contact?.phone && <a className="cx-btn small" href={`tel:${p.contact.phone.replace(/[^\d+]/g, '')}`} onClick={() => ask('call')}><Icon name="phone" size={14} />Call</a>}
                      {p.contact && <PhoneCallButton contactId={p.contact.id} hasPhone={!!p.contact.phone} />}
                      {wa && <a className="cx-btn small" href={wa} target="_blank" rel="noopener noreferrer" onClick={() => ask('whatsapp')}><Icon name="whatsapp" size={14} />WhatsApp</a>}
                      {p.contact?.email && <a className="cx-btn small" href={`mailto:${p.contact.email}`} onClick={() => ask('email')}><Icon name="mail" size={14} />Email</a>}
                      {can('edit') && <button type="button" className="cx-btn plain icon small" aria-label={`Done with ${p.name}`} title="Done" onClick={() => ask('call')}><Icon name="check" size={15} /></button>}
                    </>
                  )}
                </div>
                {open?.key === p.key && p.contact && can('edit') && <Result key={open.channel} person={p} channel={open.channel} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} />}
              </div>
            );
          })}
        </div>
      )}
      {more > 0 && <p className="cx-note">{more} more {more === 1 ? 'person is' : 'people are'} due. They come up as you work through these.</p>}
      <CategoriesModal open={managing} categories={categories} onClose={() => { setManaging(false); load(); }} onChanged={load} />
    </div>
  );
}
