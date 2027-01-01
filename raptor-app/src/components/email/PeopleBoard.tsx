// Email > People: everybody you can email, in one list. The CRM and the people who are only on the email list are the same list here, each person
// once, with when anyone in the company last emailed them. A campaign starts from a gap ("never emailed", "no reply"...); nothing is sent here.
// Used by both apps: `source` is where the email list lives (a web mailbox, or the PC app's own list).
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrg } from '../../hooks/OrgContext';
import { useDirectory } from '../../hooks/useDirectory';
import { useContactCategories } from '../../hooks/useContactCategories';
import { BLOCKED_WORDS, type EmailOnlyRow, type Filters, type GroupKey, type History, NO_FILTERS, type Person, cleanEmail, groups, inGroup, joinPeople, matches, pickTag, readPasted, values } from '../../lib/emailPeople';
import { CRM_AT_ONCE, type CrmPeople, addToCrm, loadCrmPeople, openStages } from '../../lib/emailPeopleData';
import { Avatar, Empty, Loading, Pill } from '../crm/ui';
import Icon from '../crm/Icon';
import Modal from '../crm/Modal';

export interface PeopleSource {
  /** The people only on the email list; null = this is not switched on yet. */
  emailOnly: () => Promise<EmailOnlyRow[] | null>;
  /** When each address was last emailed; null = not known (the database file has not been run yet). */
  history: (emails: string[]) => Promise<Record<string, History> | null>;
  /** Puts people on the email list, with a tag or none. */
  put: (tag: string | null, people: EmailOnlyRow[]) => Promise<number>;
  /** Opens the campaign form with these people chosen. */
  openCampaign: (tag: string, name: string, count: number) => void;
  /** Why people cannot be chosen for a campaign right now, or ''. */
  blocked?: string;
}
interface Loaded { crm: CrmPeople; only: EmailOnlyRow[]; history: Record<string, History>; ready: boolean }

const SHOW = 50;
const DAYS_KEY = 'raptor_people_quiet_days';
const count = (n: number) => n.toLocaleString();
const people = (n: number) => `${count(n)} ${n === 1 ? 'person' : 'people'}`;
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const savedDays = () => { try { return Math.min(365, Math.max(1, Number(localStorage.getItem(DAYS_KEY)) || 30)); } catch { return 30; } };

export default function PeopleBoard({ source, extra }: { source: PeopleSource; extra?: ReactNode }) {
  const { can } = useOrg();
  const { byId } = useDirectory();
  const { categories } = useContactCategories();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [group, setGroup] = useState<GroupKey>('can');
  const [days, setDays] = useState(savedDays);
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(SHOW);
  const [busy, setBusy] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [crm, only] = await Promise.all([loadCrmPeople(), source.emailOnly()]);
      const emails = [...crm.contacts.map((c) => cleanEmail(c.email)), ...(only || []).map((r) => cleanEmail(r.email))];
      const history = await source.history(emails);
      setData({ crm, only: only || [], history: history || {}, ready: only !== null && history !== null });
      setError('');
    } catch (e: any) { setError(e.message || 'Could not load the people.'); }
  }, [source]);
  useEffect(() => { load(); }, [load]);

  const now = useMemo(() => Date.now(), [data]);       // eslint-disable-line
  const all = useMemo(() => (data ? joinPeople(data.crm.contacts, data.crm.deals, openStages(data.crm.stages), data.only, data.history, localDay(new Date())) : []), [data]);
  const kept = useMemo(() => all.filter((p) => matches(p, f)), [all, f]);
  const list = useMemo(() => groups(days).map((g) => ({ ...g, people: kept.filter((p) => inGroup(p, g.key, days, now)) })), [kept, days, now]);
  const choices = useMemo(() => ({ tags: values(all, (p) => p.tags), cities: values(all, (p) => p.city), owners: values(all, (p) => p.owner), stages: values(all, (p) => p.stages) }), [all]);
  useEffect(() => { setShown(SHOW); setPicked(new Set()); }, [group, f, days]);

  if (!data) return error ? <div role="alert" className="cx-error">{error} <button type="button" className="cx-btn small" onClick={load}>Try again</button></div> : <Loading rows={7} what="people" />;

  const current = list.find((g) => g.key === group)!;
  const rows = current.people;
  const chosen = picked.size ? rows.filter((p) => picked.has(p.key)) : rows;
  const outside = chosen.filter((p) => !p.inCrm);
  const inCrm = all.filter((p) => p.inCrm).length;
  const set = (change: Partial<Filters>) => setF((x) => ({ ...x, ...change }));
  const filtered = JSON.stringify(f) !== JSON.stringify(NO_FILTERS);
  const saveDays = (n: number) => { const d = Math.min(365, Math.max(1, Math.floor(n) || 1)); setDays(d); try { localStorage.setItem(DAYS_KEY, String(d)); } catch { /* private window */ } };
  const flip = (key: string) => setPicked((old) => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next; });

  async function startCampaign() {
    setBusy('campaign'); setError('');
    try {
      const tag = pickTag(current.label, new Date());
      await source.put(tag, chosen.map((p) => ({ email: p.email, first_name: p.first_name, last_name: p.last_name, company: p.company, city: p.city })));
      source.openCampaign(tag, current.label, chosen.length);
    } catch (e: any) { setError(e.message || 'Could not choose these people.'); }
    setBusy('');
  }
  async function toCrm() {
    setBusy('crm'); setError(''); setNote('');
    try {
      const { added, known } = await addToCrm(outside);
      setNote(`${people(added)} added to your CRM.${known ? ` ${count(known)} ${known === 1 ? 'was' : 'were'} there already.` : ''}${outside.length > CRM_AT_ONCE ? ` ${CRM_AT_ONCE} go in at a time: press it again for the rest.` : ''}`);
    } catch (e: any) { setError(e.message || 'Could not add them.'); }
    await load();
    setPicked(new Set());
    setBusy('');
  }

  const choice = (label: string, value: string, options: [string, string][], change: (v: string) => void) => options.length > 0 && (
    <select className="cx-input" style={{ width: 'auto', maxWidth: 190 }} aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      <option value="">{label}: any</option>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
  const stageName = (key: string) => data.crm.stages.find((s) => s.key === key)?.label || key;

  return (
    <div className="hub people" data-testid="email-people">
      <div className="crm-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        <span className="cx-totals" style={{ margin: 0 }}>
          <span><b>{count(all.length)}</b> people</span><span><b>{count(inCrm)}</b> in your CRM</span><span><b>{count(all.length - inCrm)}</b> email only</span>
        </span>
        <span style={{ flex: 1 }} />
        {extra}
        <button type="button" className="cx-btn" onClick={() => { setNote(''); setAdding(true); }} disabled={!data.ready || !!source.blocked}><Icon name="plus" />Add people</button>
      </div>
      {!data.ready && <p className="cx-note" role="status">When people were last emailed is not known yet, so the gaps are not shown. A database update (2027-01-02_a_email_people.sql) has to be run once.</p>}
      {source.blocked && <p className="cx-note" role="status">{source.blocked}</p>}
      {error && <div role="alert" className="cx-error">{error}</div>}
      {note && <p className="cx-note" role="status">{note}</p>}

      <div className="pp-groups" role="group" aria-label="Groups of people">
        {list.filter((g) => data.ready || g.key === 'can' || g.key === 'noemail').map((g) => (
          <button key={g.key} type="button" className="pp-group" aria-pressed={g.key === group} onClick={() => setGroup(g.key)}>
            <b>{count(g.people.length)}</b><span>{g.label}</span><small>{g.hint}</small>
          </button>
        ))}
      </div>

      <div className="crm-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '14px 0 10px' }}>
        <input className="cx-input" style={{ width: 210 }} placeholder="Search name, email, company" aria-label="Search people" value={f.words} onChange={(e) => set({ words: e.target.value })} />
        <div className="cx-seg" role="group" aria-label="Which people">
          {([['all', 'Everyone'], ['crm', 'In CRM'], ['only', 'Email only']] as const).map(([k, text]) => <button key={k} type="button" aria-pressed={f.where === k} onClick={() => set({ where: k })}>{text}</button>)}
        </div>
        {choice('Tag', f.tag, choices.tags.map((t) => [t, t]), (tag) => set({ tag }))}
        {choice('Category', f.category, categories.length ? [...categories.map((c): [string, string] => [c.id, c.name]), ['none', 'No category']] : [], (category) => set({ category }))}
        {choice('Deal stage', f.stage, choices.stages.map((s) => [s, stageName(s)]), (stage) => set({ stage }))}
        {choice('Owner', f.owner, choices.owners.filter((o) => byId[o]).map((o) => [o, byId[o].is_me ? 'Me' : byId[o].email]), (owner) => set({ owner }))}
        {choice('City', f.city, choices.cities.map((c) => [c, c]), (city) => set({ city }))}
        {filtered && <button type="button" className="cx-btn plain small" onClick={() => setF(NO_FILTERS)}>Clear</button>}
        <span style={{ flex: 1 }} />
        <label className="pp-days">Quiet means <input className="cx-input" type="number" min={1} max={365} style={{ width: 70 }} value={days} onChange={(e) => saveDays(Number(e.target.value))} aria-label="Days without an email" /> days</label>
      </div>

      <div className="pp-head">
        <div><strong>{current.label}</strong><span>{picked.size ? `${count(chosen.length)} of ${count(rows.length)} ticked` : people(rows.length)}</span></div>
        <div className="pp-acts">
          {outside.length > 0 && can('create') && <button type="button" className="cx-btn" disabled={!!busy} onClick={toCrm}>{busy === 'crm' ? 'Adding…' : `Add ${count(outside.length)} to CRM`}</button>}
          {current.campaign && data.ready && <button type="button" className="cx-btn primary" disabled={!!busy || chosen.length === 0 || !!source.blocked} onClick={startCampaign}>
            {busy === 'campaign' ? 'Opening…' : `Create campaign for ${people(chosen.length)}`}</button>}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="cx-list"><Empty icon="users" title={filtered ? 'Nobody matches these filters' : 'Nobody here right now'}>
          {all.length === 0 ? 'Add contacts in the CRM, or press Add people for people you only want to email.' : current.hint}</Empty></div>
      ) : (
        <div className="vt">
          <table>
            <thead><tr>
              <th className="tick"><input type="checkbox" aria-label="Tick everyone in this group" checked={picked.size > 0 && picked.size === rows.length} onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((p) => p.key)) : new Set())} /></th>
              <th>Name</th><th>Email</th><th>Company</th><th>Where</th><th>{group === 'blocked' ? 'Why' : 'Last emailed'}</th>{group !== 'blocked' && <th>Last reply</th>}
            </tr></thead>
            <tbody>
              {rows.slice(0, shown).map((p) => (
                <tr key={p.key} className={picked.has(p.key) ? 'vt-row picked' : 'vt-row'} onClick={() => flip(p.key)}>
                  <td className="tick"><input type="checkbox" aria-label={`Tick ${p.name}`} checked={picked.has(p.key)} onClick={(e) => e.stopPropagation()} onChange={() => flip(p.key)} /></td>
                  <td><span className="cx-who"><Avatar name={p.name} size={24} />{p.contactId ? <Link to={`/crm/contacts?open=${p.contactId}`} onClick={(e) => e.stopPropagation()}>{p.name}</Link> : <span>{p.name}</span>}</span></td>
                  <td>{p.email || <span className="dim">None</span>}</td>
                  <td className="dim">{p.company}</td>
                  <td>{p.inCrm ? <Pill tone="accent">CRM</Pill> : <Pill>Email only</Pill>}</td>
                  {group === 'blocked' ? <td>{BLOCKED_WORDS[p.blocked]}{p.blocked === 'waiting' && p.next ? `, ${when(p.next)}` : ''}</td>
                    : <><td className="dim">{data.ready ? when(p.sent) || 'Never' : ''}</td><td className="dim">{when(p.replied)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > shown && <div className="vt-pages"><button type="button" className="cx-btn small" onClick={() => setShown(shown + 200)}>Show more ({count(rows.length - shown)})</button></div>}
      <p className="cx-note" style={{ marginTop: 12 }}>One person can be in several groups. Creating a campaign sends nothing: you write it first and press Send yourself. People who asked to stop or whose address bounced are never included.</p>
      <AddPeople open={adding} source={source} known={all} onClose={() => setAdding(false)} onAdded={(text) => { setAdding(false); setNote(text); load(); }} />
    </div>
  );
}

/** People to email without putting them in the CRM. */
function AddPeople({ open, source, known, onClose, onAdded }: { open: boolean; source: PeopleSource; known: Person[]; onClose: () => void; onAdded: (text: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const read = useMemo(() => readPasted(text), [text]);
  const have = useMemo(() => new Set(known.map((p) => p.email)), [known]);
  const fresh = read.people.filter((p) => !have.has(p.email));
  const here = read.people.length - fresh.length;
  async function save() {
    setBusy(true); setError('');
    try {
      await source.put(null, fresh);
      setText('');
      onAdded(`${people(fresh.length)} added for email only. They are not in your CRM: tick them and press "Add to CRM" when one is worth keeping.`);
    } catch (e: any) { setError(e.message || 'Could not add them.'); }
    setBusy(false);
  }
  return (
    <Modal open={open} onClose={onClose} title="Add people for email only" width={560}>
      <p className="cx-note">They show up in this list and can get campaigns, but stay out of your CRM until you add them. One person a line: name, email, company.</p>
      <textarea className="cx-input" rows={9} style={{ width: '100%' }} aria-label="People to add" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Asha Rao, asha@acme.com, Acme\nravi@example.com'} />
      <p className="cx-note" role="status" style={{ marginTop: 8 }}>
        {text.trim() ? `${people(fresh.length)} to add.${here ? ` ${count(here)} ${here === 1 ? 'is' : 'are'} here already.` : ''}${read.bad.length ? ` No address found in ${count(read.bad.length)} ${read.bad.length === 1 ? 'line' : 'lines'}, for example "${read.bad[0]}".` : ''}` : 'Paste a list, or type one person.'}
      </p>
      {error && <div role="alert" className="cx-error">{error}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="cx-btn" onClick={onClose}>Cancel</button>
        <button type="button" className="cx-btn primary" disabled={busy || fresh.length === 0} onClick={save}>{busy ? 'Adding…' : `Add ${fresh.length || ''}`}</button>
      </div>
    </Modal>
  );
}
