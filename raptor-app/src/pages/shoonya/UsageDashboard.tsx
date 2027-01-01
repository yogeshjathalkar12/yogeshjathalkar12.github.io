// Shoonya's own page: how companies use Raptor. Only accounts in the shoonya_staff table get an answer from the database, and every opening is
// noted there. Companies only: a person is never more than a count. Not in any menu: the address is /shoonya.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import {
  agoText, beforeOf, csv, goingQuiet, MIN_SENDS, newestFirst, nowOf, rateText, replyRate, SQL_FILE, sorted, STEPS, stuck, totals, trend,
  type Company, type Dashboard, type SortKey, type Trend,
} from '../../lib/usage';
import MailHealthSection from './MailHealth';
import { planTitle } from '../../lib/plans';
import { Page, Problem, small, table, td, th } from '../../components/calls/bits';
import { Empty, Loading, Pill, SearchBox, Segmented } from '../../components/crm/ui';
import Icon from '../../components/crm/Icon';
import Modal from '../../components/crm/Modal';

const num = { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };
const n = (v: number) => v.toLocaleString();
const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' });

function Move({ t }: { t: Trend }) {
  if (!t) return null;
  return <span style={{ color: t.way === 'same' ? 'var(--dim)' : t.way === 'up' ? 'var(--green)' : 'var(--red)' }}>{t.way === 'same' ? t.text : `${t.way === 'up' ? '▲' : '▼'} ${t.text.slice(1)}`}</span>;
}

interface Bar { day: string; value: number; note: string }
/** One row of columns; the day under the pointer (or the focus) is told in words above it. */
function Columns({ bars, label, height = 120 }: { bars: Bar[]; label: string; height?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(1, ...bars.map((b) => b.value));
  const best = bars.reduce((m, b, i) => (b.value > bars[m].value ? i : m), 0);
  const shown = at === null ? null : bars[at];
  const move = (step: number) => setAt((i) => Math.max(0, Math.min(bars.length - 1, (i ?? (step > 0 ? -1 : bars.length)) + step)));
  if (!bars.some((b) => b.value)) return <div style={small}>Nothing in this time.</div>;
  return (
    <div>
      <div style={{ ...small, minHeight: 22 }} aria-live="polite">{shown ? <><strong style={{ color: 'var(--white)' }}>{date(shown.day)}</strong> {shown.note}</> : <>Most on {date(bars[best].day)}: {bars[best].note}</>}</div>
      <div
        role="img" tabIndex={0} aria-label={`${label}. Use the left and right arrow keys to read each day.`} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1); } }}
        style={{ display: 'flex', alignItems: 'flex-end', height, borderBottom: '1px solid var(--border)' }}
      >
        {bars.map((b, i) => (
          <div key={b.day} onMouseEnter={() => setAt(i)} style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '0 1px', background: at === i ? 'var(--surface2)' : 'transparent' }}>
            <span style={{ width: '100%', maxWidth: 24, height: b.value ? `max(2px, ${(100 * b.value) / top}%)` : 0, background: 'var(--purple)', borderRadius: '4px 4px 0 0' }} />
          </div>
        ))}
      </div>
      <div style={{ ...small, display: 'flex', justifyContent: 'space-between' }}><span>{date(bars[0].day)}</span><span>{date(bars[bars.length - 1].day)}</span></div>
      <details style={{ ...small, marginTop: 6 }}>
        <summary style={{ cursor: 'pointer' }}>As a table</summary>
        <div style={{ maxHeight: 220, overflowY: 'auto' }}><table style={table}><tbody>{bars.filter((b) => b.value).map((b) => <tr key={b.day}><td style={td}>{date(b.day)}</td><td style={{ ...td, ...num }}>{b.note}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}

function OneCompany({ company: c, days, onClose }: { company: Company; days: number; onClose: () => void }) {
  const [rows, setRows] = useState<{ day: string; sent: number; answered: number; meetings: number; calls: number }[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase.rpc('usage_company', { p_org: c.id, p_days: 90 }).then(({ data, error: e }) => { if (e) setError('The days could not be loaded.'); else setRows(data?.per_day || []); });
  }, [c.id]);
  const now = nowOf(c); const was = beforeOf(c);
  const line: [string, number, number][] = [['Emails sent', now.sent, was.sent], ['Of these answered', now.answered, was.answered], ['Meetings', now.meetings, was.meetings], ['Deals won', c.won, c.won_before],
    ['Calls', now.calls, was.calls], ['Calls coached', now.coached, was.coached], ['Emails that bounced', now.bounced, was.bounced], ['Asked not to be emailed', now.opted_out, was.opted_out]];
  return (
    <Modal open width={620} title={c.name} onClose={onClose}>
      <div style={{ ...small, marginBottom: 14 }}>{planTitle(c.plan)} plan, {c.people} {c.people === 1 ? 'person' : 'people'}, with Raptor since {new Date(c.since).toLocaleDateString()}, last active {agoText(c.last_active)}{c.version ? `, version ${c.version}` : ''}.</div>
      <h3 className="cx-h3">How far they got</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px', marginBottom: 18 }}>
        {STEPS.map((s) => <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.86rem', color: c.steps[s.key] ? 'var(--white)' : 'var(--dim)' }}><Icon name={c.steps[s.key] ? 'check' : 'close'} size={14} />{s.label}{c.steps[s.key] ? '' : ': not yet'}</span>)}
      </div>
      {!c.reported && <div style={{ ...small, marginBottom: 14 }}>No PC of theirs sends counts yet (that starts with version 0.1.28), so the numbers below may be missing.</div>}
      <table style={{ ...table, marginBottom: 18 }}>
        <thead><tr><th style={th}>Last {days} days</th><th style={{ ...th, ...num }}>Now</th><th style={{ ...th, ...num }}>Before</th></tr></thead>
        <tbody>{line.map(([l, a, b]) => <tr key={l}><td style={td}>{l}</td><td style={{ ...td, ...num }}>{n(a)}</td><td style={{ ...td, ...num, color: 'var(--dim)' }}>{n(b)}</td></tr>)}</tbody>
      </table>
      <h3 className="cx-h3">Emails sent, last 90 days</h3>
      <Problem text={error} />
      {rows ? <Columns label={`Emails ${c.name} sent per day`} bars={rows.map((r) => ({ day: r.day, value: r.sent, note: `${n(r.sent)} sent, ${n(r.answered)} answered` }))} /> : !error && <Loading what="the days" rows={3} />}
    </Modal>
  );
}

function List({ title, note, items, onOpen, empty }: { title: string; note: string; items: { company: Company; why: string }[]; onOpen: (c: Company) => void; empty: string }) {
  const [all, setAll] = useState(false);
  return (
    <div className="cx-panel">
      <h3>{title}{items.length ? ` (${items.length})` : ''}</h3>
      <div style={{ ...small, marginTop: -8, marginBottom: 8 }}>{note}</div>
      {!items.length && <div style={small}>{empty}</div>}
      {items.slice(0, all ? undefined : 6).map(({ company, why }) => (
        <div key={company.id} className="cx-row" style={{ alignItems: 'baseline', gap: 10 }}>
          <button type="button" className="cx-link" onClick={() => onOpen(company)}>{company.name}</button><span style={{ ...small, marginLeft: 'auto', textAlign: 'right' }}>{why}</span>
        </div>
      ))}
      {items.length > 6 && <button type="button" className="cx-link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
    </div>
  );
}

const HEADS: { key: SortKey | null; label: string; right?: boolean }[] = [
  { key: 'name', label: 'Company' }, { key: null, label: 'Plan' }, { key: null, label: 'People', right: true }, { key: 'active', label: 'Last active' }, { key: 'sent', label: 'Emails', right: true },
  { key: 'rate', label: 'Answered', right: true }, { key: 'meetings', label: 'Meetings', right: true }, { key: 'won', label: 'Won', right: true }, { key: 'calls', label: 'Calls', right: true }, { key: null, label: 'Version' },
];

export function Shown({ data, onDays }: { data: Dashboard; onDays: (d: number) => void }) {
  const [sort, setSort] = useState<SortKey>('rate');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<Company | null>(null);
  const sum = useMemo(() => totals(data.companies, data.days), [data]);
  const rows = useMemo(() => sorted(data.companies.filter((c) => c.name.toLowerCase().includes(find.trim().toLowerCase())), sort), [data, find, sort]);
  const quiet = useMemo(() => goingQuiet(data.companies), [data]);
  const stopped = useMemo(() => stuck(data.companies), [data]);
  const versions = useMemo(() => newestFirst(data.versions), [data]);
  const fewFrom = sort === 'rate' ? rows.findIndex((c) => replyRate(nowOf(c)) === null) : -1;
  const save = () => {
    const url = URL.createObjectURL(new Blob([`\ufeff${csv(rows)}`], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = `raptor-usage-${data.generated_at.slice(0, 10)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const figure = (label: string, value: string, sub: React.ReactNode) => <div key={label}><div className="l">{label}</div><div className="n">{value}</div><div className="s">{sub}</div></div>;
  return (
    <Page>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 600 }}>How companies use Raptor</h1>
          <div style={small}>Only Shoonya's own people see this page. Companies, never people.</div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <Segmented label="Time" value={String(data.days)} onChange={(v) => onDays(Number(v))} choices={[{ key: '7', label: '7 days' }, { key: '30', label: '30 days' }, { key: '90', label: '90 days' }]} />
        </div>
      </div>

      <div className="cx-figs">
        {figure('Companies active', n(sum.active), `of ${n(sum.companies)}, ${n(sum.people)} people`)}
        {figure('Emails sent', n(sum.now.sent), <Move t={trend(sum.now.sent, sum.before.sent)} />)}
        {figure('Answered', rateText(sum.now) || 'None yet', sum.now.sent >= MIN_SENDS ? `${n(sum.now.answered)} of ${n(sum.now.sent)} emails` : null)}
        {figure('Meetings', n(sum.now.meetings), <Move t={trend(sum.now.meetings, sum.before.meetings)} />)}
        {figure('Deals won', n(sum.won), <Move t={trend(sum.won, sum.wonBefore)} />)}
        {figure('Calls', n(sum.now.calls), `${n(sum.now.coached)} coached live`)}
      </div>

      <MailHealthSection />

      <div className="cx-panel">
        <h3>Emails sent per day, all companies</h3>
        <Columns label="Emails sent per day by all companies" bars={data.per_day.map((d) => ({ day: d.day, value: d.sent, note: `${n(d.sent)} emails, ${n(d.companies)} ${d.companies === 1 ? 'company' : 'companies'} at work` }))} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '0 14px' }}>
        <List title="Going quiet" note={`Worked with Raptor in the ${data.days} days before and hardly now.`} items={quiet} onOpen={setOpen} empty="Nobody." />
        <List title="Stuck" note="Started at least three days ago and has not sent a first email." items={stopped} onOpen={setOpen} empty="Nobody." />
      </div>

      <div className="cx-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10 }}>
          <h3 className="cx-h3" style={{ margin: 0 }}>Companies, best first</h3>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <SearchBox value={find} onChange={setFind} placeholder="Find a company" />
            <button type="button" className="cx-btn" onClick={save}><Icon name="download" />Export</button>
          </div>
        </div>
        <div style={{ ...small, marginBottom: 8 }}>Answered means: of the emails that went out in this time, how many got a reply. The newest emails may still be answered. From {MIN_SENDS} emails a company is ranked.</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={table}>
            <thead><tr>{HEADS.map((h) => (
              <th key={h.label} style={{ ...th, ...(h.right ? num : {}), ...(h.label === 'Version' || h.label === 'Last active' ? { paddingLeft: 10 } : {}) }} aria-sort={sort === h.key ? (h.key === 'name' ? 'ascending' : 'descending') : undefined}>
                {h.key ? <button type="button" className="cx-link" style={{ color: sort === h.key ? 'var(--white)' : 'var(--dim)', fontWeight: 500 }} onClick={() => setSort(h.key as SortKey)}>{h.label}{sort === h.key ? (h.key === 'name' ? ' ▲' : ' ▼') : ''}</button> : h.label}
              </th>
            ))}</tr></thead>
            <tbody>
              {rows.map((c, i) => {
                const k = nowOf(c);
                return [
                  i === fewFrom ? <tr key="few"><td colSpan={HEADS.length} style={{ ...td, ...small, background: 'var(--surface2)', paddingLeft: 10 }}>Fewer than {MIN_SENDS} emails: too few to rank</td></tr> : null,
                  <tr key={c.id}>
                    <td style={td}><button type="button" className="cx-link" onClick={() => setOpen(c)}>{c.name}</button></td>
                    <td style={td}>{planTitle(c.plan)}</td><td style={{ ...td, ...num }}>{c.people}</td><td style={{ ...td, whiteSpace: 'nowrap', paddingLeft: 10 }}>{agoText(c.last_active)}</td>
                    <td style={{ ...td, ...num, whiteSpace: 'nowrap' }}>{n(k.sent)} <span style={{ fontSize: '0.78rem' }}><Move t={trend(k.sent, beforeOf(c).sent)} /></span></td>
                    <td style={{ ...td, ...num, whiteSpace: 'nowrap' }} title={k.sent ? `${k.answered} of ${k.sent} emails` : undefined}>{rateText(k) || '—'}</td>
                    <td style={{ ...td, ...num }}>{n(k.meetings)}</td><td style={{ ...td, ...num }}>{n(c.won)}</td><td style={{ ...td, ...num }}>{n(k.calls)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap', paddingLeft: 10 }}>{c.version || '—'} {c.ai === 'error' ? <Pill tone="bad">AI problem</Pill> : null}</td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
          {!rows.length && <Empty icon="search" title="No company with that name" />}
        </div>
      </div>

      <div className="cx-panel">
        <h3>Raptor on their computers</h3>
        <div style={{ ...small, marginTop: -8, marginBottom: 8 }}>PCs seen in the last 14 days.</div>
        {!versions.length ? <div style={small}>None yet.</div> : (
          <table style={{ ...table, maxWidth: 560 }}>
            <thead><tr><th style={th}>Version</th><th style={{ ...th, ...num }}>PCs</th><th style={{ ...th, ...num }}>of these Macs</th><th style={{ ...th, ...num }}>AI model ready</th><th style={{ ...th, ...num }}>AI model has a problem</th></tr></thead>
            <tbody>{versions.map((v) => <tr key={v.version}><td style={td}>{v.version}</td><td style={{ ...td, ...num }}>{v.pcs}</td><td style={{ ...td, ...num }}>{v.macs}</td><td style={{ ...td, ...num }}>{v.ai_ready}</td><td style={{ ...td, ...num }}>{v.ai_error ? <Pill tone="bad">{v.ai_error}</Pill> : 0}</td></tr>)}</tbody>
          </table>
        )}
      </div>
      <div style={{ ...small, marginBottom: 20 }}>Counts come from each company's PC app, version 0.1.28 or newer. Emails the web app sends by itself from our server are not in them. Updated {new Date(data.generated_at).toLocaleString()}.</div>
      {open && <OneCompany company={open} days={data.days} onClose={() => setOpen(null)} />}
    </Page>
  );
}

export default function UsageDashboard() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Dashboard | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'closed' | 'missing' | 'error'>('loading');
  const load = useCallback((d: number) => {
    supabase.rpc('usage_dashboard', { p_days: d }).then(({ data: got, error }) => {
      if (!error) { setData(got as Dashboard); setState('ready'); return; }
      setState(/not allowed|permission denied/i.test(error.message || '') ? 'closed' : error.code === 'PGRST202' || error.code === '42883' ? 'missing' : 'error');
    });
  }, []);
  useEffect(() => { load(days); }, [days, load]);
  if (state === 'closed') return <Page><Empty title="There is nothing here" /></Page>;
  if (state === 'missing') return <Page><Empty title="Not switched on yet">This page needs the database update {SQL_FILE}.</Empty></Page>;
  if (state === 'error') return <Page><Empty title="Could not load this page"><button type="button" className="cx-btn" onClick={() => { setState('loading'); load(days); }}>Try again</button></Empty></Page>;
  if (!data) return <Page><Loading what="the companies" /></Page>;
  return <Shown data={data} onDays={setDays} />;
}
