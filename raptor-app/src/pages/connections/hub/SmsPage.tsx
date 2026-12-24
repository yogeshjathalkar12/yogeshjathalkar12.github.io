import { useCallback, useEffect, useMemo, useState } from 'react';
import { CHANNELS } from './channels';
import type { Connection } from './core';
import { smsApi } from './env';
import { smsInsights, named, fmtAgo, fmtNum, time } from './insights';
import { Shell, connectionsOf } from './pagekit';
import type { PageProps } from './pagekit';
import SmsSettingsPanel from './SmsSettingsPanel';
import type { EnrollResult, SmsApi, SmsDealChoice, SmsEnrollment, SmsMessage, SmsRule, SmsSequence, SmsStep } from './smsApi';
import { MAX_ENROLL, SOURCE_TEXT, TAGS, characters, dueText, groupThreads, statusText } from './smsApi';
import { Card, CopyBox, Empty, InsightList, Notice, Tile, TileRow, inputStyle, note } from './ui';
import { Pill } from '../../../components/crm/ui';

// The SMS tab under Channels: your own Twilio number, used ONE PERSON AT A TIME. An inbox of conversations, follow-up sequences you
// start for chosen deals (never for a list), keyword auto-replies, and the settings the CRM pipeline's SMS button uses. See raptor/sms/.

export const SMS_DAILY_CAP = 200;   // keep in step with DAILY_CAP in the server's connections/sms.py
const REFRESH_MS = 20000;
type Tab = 'inbox' | 'sequences' | 'rules' | 'settings' | 'overview';
const TABS: { key: Tab; label: string }[] = [
  { key: 'inbox', label: 'Inbox' }, { key: 'sequences', label: 'Follow-ups' }, { key: 'rules', label: 'Auto-replies' },
  { key: 'settings', label: 'Settings' }, { key: 'overview', label: 'Overview' },
];
const TONE = { good: 'var(--green)', warn: 'var(--amber)', dim: 'var(--dim)' };

interface Loaded {
  messages: SmsMessage[]; names: Record<string, string>; sequences: SmsSequence[]; rules: SmsRule[]; enrollments: SmsEnrollment[];
  optouts: { phone: string; created_at: string }[]; error: string | null; ready: boolean;
}
const EMPTY: Loaded = { messages: [], names: {}, sequences: [], rules: [], enrollments: [], optouts: [], error: null, ready: false };

function useSmsData(api: SmsApi) {
  const [state, setState] = useState<Loaded>(EMPTY);
  const reload = useCallback(async () => {
    try {
      const [messages, sequences, rules, enrollments, optouts] = await Promise.all([api.messages(), api.sequences(), api.rules(), api.enrollments(), api.optouts()]);
      const names = await api.contactNames(messages.map((m) => m.contact_id || ''));
      setState({ messages, names, sequences, rules, enrollments, optouts, error: null, ready: true });
    } catch (err: any) {
      setState((s) => ({ ...s, error: err.message, ready: true }));
    }
  }, [api]);
  useEffect(() => {
    reload();
    const timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) reload(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);
  return { ...state, reload };
}


// ───────────────────────────── Inbox ─────────────────────────────

function Inbox({ api, data, numberId, canSend }: { api: SmsApi; data: Loaded & { reload: () => Promise<void> }; numberId?: string; canSend: boolean }) {
  const threads = useMemo(() => groupThreads(data.messages, data.names), [data.messages, data.names]);
  // null = nobody chosen yet. Decided once, when the texts are first read, so a new text can never move an answer being written to somebody else.
  const [chosen, setPhone] = useState<string | null>(null);
  const phone = chosen || '';
  useEffect(() => {
    if (data.ready && chosen === null) setPhone((threads.find((t) => t.waiting) || threads[0] || { phone: '' }).phone);
  }, [data.ready, chosen, threads]);
  const [text, setText] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'good' | 'warn'; text: string } | null>(null);
  const opted = useMemo(() => new Set(data.optouts.map((o) => o.phone)), [data.optouts]);
  const active = threads.find((t) => t.phone === phone) || null;
  const target = active ? active.phone : newPhone.trim();

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!target || !text.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const sent = await api.send(text.trim(), { phone: target, connectionId: numberId });
      setText('');
      setMsg({ tone: 'good', text: 'Message sent.' });
      if (!active) { setPhone(sent.phone || target); setNewPhone(''); }
      await data.reload();
    } catch (err: any) {
      setMsg({ tone: 'warn', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cx-panel hb-inbox">
      <div className="list">
        <header><h3>Conversations</h3><button type="button" className="cx-btn small" onClick={() => { setPhone(''); setMsg(null); }}>New text</button></header>
        {!data.ready ? <Empty>Loading…</Empty> : threads.length === 0 ? <Empty>No text messages yet. Replies from your contacts appear here.</Empty> : threads.map((t) => (
          <button key={t.phone} type="button" className="cx-mailrow" aria-current={t.phone === phone} onClick={() => { setPhone(t.phone); setMsg(null); }} aria-label={`Conversation with ${t.name || t.phone}`}>
            <span className="main">
              <span className="l"><span className="n">{t.name || t.phone}</span><span className="w">{fmtAgo(t.last.created_at)}</span></span>
              <span className="s"><span>{t.last.direction === 'out' ? 'You: ' : ''}{t.last.body}</span></span>
              {t.waiting || opted.has(t.phone) ? <span className="p">{t.waiting ? <Pill tone="warn">waiting for your answer</Pill> : null}{opted.has(t.phone) ? <Pill tone="bad">opted out</Pill> : null}</span> : null}
            </span>
          </button>
        ))}
      </div>

      <div className="talk">
        <header><h3>{active ? (active.name || active.phone) : 'New text message'}</h3>{active && active.name ? <span style={note}>{active.phone}</span> : null}</header>
        {active ? (
          <div className="cx-chat">
            {active.messages.map((m) => {
              const s = statusText(m);
              return (
                <div key={m.id} className={`bubble${m.direction === 'out' ? ' me' : ''}`}>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                  <div className="when" style={{ color: s.tone === 'dim' ? undefined : TONE[s.tone] }}>{s.text}{SOURCE_TEXT[m.source] ? ` · ${SOURCE_TEXT[m.source]}` : ''} · {fmtAgo(m.created_at)}</div>
                </div>
              );
            })}
          </div>
        ) : null}
        <div className="write">
          {data.error ? <Notice tone="warn">{data.error}</Notice> : null}
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          {active && opted.has(active.phone) ? <Notice tone="warn">This person opted out. Raptor will not text them again unless they text START.</Notice> : null}
          {canSend ? (
            <form onSubmit={send}>
              {!active ? (
                <label className="hb-fld">To<input aria-label="Phone number" style={inputStyle} value={newPhone} placeholder="+919876543210" onChange={(e) => setNewPhone(e.target.value)} />
                  <span style={note}>With the country code. Only text people who agreed to hear from you.</span></label>
              ) : null}
              <textarea aria-label="Message" rows={active ? 2 : 5} style={{ ...inputStyle, resize: 'vertical' }} maxLength={600} value={text} onChange={(e) => setText(e.target.value)}
                placeholder={active ? 'Write your answer…' : 'Write your message…'} />
              <div className="end"><span style={note}>{characters(text)}</span><button type="submit" className="cx-btn primary" disabled={busy || !target || !text.trim()}>{busy ? 'Sending…' : 'Send'}</button></div>
            </form>
          ) : <div style={note}>You do not have permission to send text messages.</div>}
        </div>
      </div>
    </section>
  );
}

// ───────────────────────────── Follow-ups (sequences) ─────────────────────────────

const blankStep = (): SmsStep => ({ delay_hours: 24, text: '' });

function SequenceForm({ initial, onSave, onCancel }: { initial?: SmsSequence; onSave: (name: string, steps: SmsStep[], stopOnReply: boolean) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(initial ? initial.name : '');
  const [steps, setSteps] = useState<SmsStep[]>(initial ? initial.steps : [blankStep()]);
  const [stop, setStop] = useState(initial ? initial.stop_on_reply : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (i: number, patch: Partial<SmsStep>) => setSteps((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try { await onSave(name.trim(), steps.map((s) => ({ delay_hours: Number(s.delay_hours) || 0, text: s.text.trim() })), stop); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} style={{ maxWidth: 620 }}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <label style={{ display: 'block', fontSize: 12, color: 'var(--white)', marginBottom: 5 }} htmlFor="seq-name">Name</label>
      <input id="seq-name" style={{ ...inputStyle, marginBottom: 12 }} value={name} maxLength={80} placeholder="Gentle follow-up" onChange={(e) => setName(e.target.value)} />
      {steps.map((s, i) => (
        <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.5, color: 'var(--white)' }}>Text {i + 1}</strong>
            <span style={note}>{i === 0 ? 'Send' : 'Then wait'}</span>
            <input aria-label={`Hours before text ${i + 1}`} type="number" min={0} max={720} style={{ ...inputStyle, width: 90 }} value={s.delay_hours} onChange={(e) => change(i, { delay_hours: Number(e.target.value) })} />
            <span style={note}>hours{i === 0 ? ' after the person is added' : ''}</span>
            {steps.length > 1 ? <button type="button" className="cx-btn" style={{ marginLeft: 'auto' }} onClick={() => setSteps((list) => list.filter((_x, k) => k !== i))}>Remove</button> : null}
          </div>
          <textarea aria-label={`Text ${i + 1}`} rows={2} style={{ ...inputStyle, resize: 'vertical' }} maxLength={480} value={s.text} placeholder="Hi {{first_name}}, just checking you saw my earlier note…" onChange={(e) => change(i, { text: e.target.value })} />
          <div style={note}>{characters(s.text)}</div>
        </div>
      ))}
      <div style={{ ...note, marginBottom: 10 }}>Tags: {TAGS.map((t) => `{{${t}}}`).join('  ')}</div>
      {steps.length < 6 ? <button type="button" className="cx-btn" style={{ marginBottom: 12 }} onClick={() => setSteps((list) => [...list, blankStep()])}>Add another text</button> : null}
      <label style={{ display: 'flex', gap: 8, fontSize: 13, color: 'var(--white)', marginBottom: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={stop} onChange={(e) => setStop(e.target.checked)} style={{ marginTop: 3 }} />
        <span>Stop as soon as the person replies <span style={note}>(recommended)</span></span>
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="cx-btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="cx-btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save follow-up'}</button>
      </div>
    </form>
  );
}

function EnrollPicker({ api, sequence, onDone }: { api: SmsApi; sequence: SmsSequence; onDone: () => Promise<void> }) {
  const [deals, setDeals] = useState<SmsDealChoice[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<EnrollResult[] | null>(null);
  useEffect(() => { api.dealChoices().then(setDeals).catch((err) => { setError(err.message); setDeals([]); }); }, [api]);
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length >= MAX_ENROLL ? list : [...list, id]));
  async function go() {
    setBusy(true);
    setError(null);
    try {
      const out = await api.enroll(sequence.id, picked);
      setResults(out.results);
      setPicked([]);
      await onDone();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  }
  const title = (d: SmsDealChoice) => d.name || d.title;
  return (
    <div>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {deals === null ? <Empty>Loading deals…</Empty> : deals.length === 0 ? <Empty>No deal has a contact with a phone number yet.</Empty> : (
        <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
          {deals.map((d) => (
            <label key={d.id} style={{ display: 'flex', gap: 9, padding: '7px 10px', borderTop: '1px solid var(--border)', cursor: 'pointer', fontSize: 13, color: 'var(--white)' }}>
              <input type="checkbox" checked={picked.includes(d.id)} onChange={() => toggle(d.id)} aria-label={`Choose ${title(d)}`} />
              <span>{title(d)}<span style={note}> · {d.company || d.title} · {d.phone}</span></span>
            </label>
          ))}
        </div>
      )}
      <div style={{ ...note, margin: '8px 0' }}>Choose up to {MAX_ENROLL} people. Texts go to people you pick, not to a list. {picked.length} chosen.</div>
      <button type="button" className="cx-btn primary" disabled={busy || picked.length === 0} onClick={go}>{busy ? 'Adding…' : `Start this follow-up for ${picked.length}`}</button>
      {results ? (
        <div style={{ marginTop: 10 }}>
          {results.map((r) => <div key={r.deal_id} style={{ ...note, color: r.result === 'enrolled' ? TONE.good : TONE.warn }}>{(deals || []).find((d) => d.id === r.deal_id)?.name || r.deal_id}: {r.result === 'enrolled' ? 'added' : r.reason}</div>)}
        </div>
      ) : null}
    </div>
  );
}

function Sequences({ api, data, canManage }: { api: SmsApi; data: Loaded & { reload: () => Promise<void> }; canManage: boolean }) {
  const [editing, setEditing] = useState<SmsSequence | 'new' | null>(null);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const counts = (id: string) => data.enrollments.filter((e) => e.sequence_id === id && e.status === 'active').length;
  const run = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); await data.reload(); } catch (err: any) { setError(err.message); } };

  if (editing) {
    return (
      <Card title={editing === 'new' ? 'New follow-up' : 'Change follow-up'}>
        <SequenceForm initial={editing === 'new' ? undefined : editing} onCancel={() => setEditing(null)}
          onSave={async (name, steps, stop) => {
            if (editing === 'new') await api.createSequence(name, steps, stop);
            else await api.updateSequence(editing.id, { name, steps, stop_on_reply: stop });
            setEditing(null);
            await data.reload();
          }} />
      </Card>
    );
  }
  const active = data.enrollments.filter((e) => e.status === 'active');
  return (
    <div>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <Card title="Follow-ups" right={canManage ? <button type="button" className="cx-btn primary" onClick={() => setEditing('new')}>New follow-up</button> : undefined}>
        {data.sequences.length === 0 ? <Empty>No follow-up yet. A follow-up is a short series of texts that goes to people you choose, and stops by itself when they answer.</Empty> : data.sequences.map((q) => (
          <div key={q.id} className="hb-item">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--white)', fontSize: 14 }}>{q.name}</strong>
              <span style={note}>{q.steps.length} text{q.steps.length === 1 ? '' : 's'} · {counts(q.id)} in progress{q.is_active ? '' : ' · switched off'}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="cx-btn small" onClick={() => setEnrolling(enrolling === q.id ? null : q.id)} disabled={!q.is_active}>Choose people</button>
                {canManage ? <>
                  <button type="button" className="cx-btn small" onClick={() => setEditing(q)}>Edit</button>
                  <button type="button" className="cx-btn small" onClick={() => run(() => api.updateSequence(q.id, { is_active: !q.is_active }))}>{q.is_active ? 'Switch off' : 'Switch on'}</button>
                  <button type="button" className="cx-btn small danger" onClick={() => { if (window.confirm(`Delete “${q.name}”? People in it stop receiving texts.`)) run(() => api.deleteSequence(q.id)); }}>Delete</button>
                </> : null}
              </span>
            </div>
            <ol style={{ ...note, margin: '6px 0 0 18px', padding: 0 }}>
              {q.steps.map((s, i) => <li key={i}>{i === 0 ? 'After' : 'Then after'} {s.delay_hours} h: {s.text}</li>)}
            </ol>
            {enrolling === q.id ? <div style={{ marginTop: 10 }}><EnrollPicker api={api} sequence={q} onDone={data.reload} /></div> : null}
          </div>
        ))}
      </Card>
      <div>
        <Card title="In progress">
          {active.length === 0 ? <Empty>Nobody is in a follow-up right now.</Empty> : active.slice(0, 40).map((e) => {
            const q = data.sequences.find((s) => s.id === e.sequence_id);
            return (
              <div key={e.id} className="hb-item line">
                <span>{e.phone}</span>
                <span style={note}>{q ? q.name : 'Follow-up'} · text {Math.min(e.step + 1, q ? q.steps.length : e.step + 1)} {dueText(e.next_at)}</span>
                <button type="button" className="cx-btn" style={{ marginLeft: 'auto' }} onClick={() => run(() => api.stopEnrollment(e.id))}>Stop</button>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}

// ───────────────────────────── Auto-replies ─────────────────────────────

function Rules({ api, data, canManage }: { api: SmsApi; data: Loaded & { reload: () => Promise<void> }; canManage: boolean }) {
  const [keyword, setKeyword] = useState('');
  const [reply, setReply] = useState('');
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => { setError(null); setBusy(true); try { await fn(); await data.reload(); } catch (err: any) { setError(err.message); } finally { setBusy(false); } };
  return (
    <div>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <Card title="Answer incoming texts automatically">
        <div style={{ ...note, marginBottom: 10 }}>When someone texts a word you listed, Raptor answers once. The same person gets at most one automatic answer per 10 minutes and three a day. STOP and START are handled by Raptor itself.</div>
        {data.rules.length === 0 ? <Empty>No rule yet.</Empty> : data.rules.map((r) => (
          <div key={r.id} className="hb-item line">
            <div style={{ flex: '1 1 260px' }}>
              <div style={{ fontSize: 13.5, color: 'var(--white)' }}>When a text {r.match_type === 'exact' ? 'is exactly' : 'contains'} “{r.keyword}”{r.is_active ? '' : ' (switched off)'}</div>
              <div style={note}>Answer: {r.reply_text}</div>
            </div>
            {canManage ? <>
              <button type="button" className="cx-btn small" onClick={() => run(() => api.updateRule(r.id, { is_active: !r.is_active }))}>{r.is_active ? 'Switch off' : 'Switch on'}</button>
              <button type="button" className="cx-btn small danger" onClick={() => run(() => api.deleteRule(r.id))}>Delete</button>
            </> : null}
          </div>
        ))}
      </Card>
      {canManage ? (
        <div>
          <Card title="New rule">
            <form style={{ maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api.createRule(keyword.trim(), reply.trim(), exact ? 'exact' : 'contains'); setKeyword(''); setReply(''); }); }}>
              <input aria-label="Keyword" style={{ ...inputStyle, marginBottom: 8 }} value={keyword} maxLength={60} placeholder="Keyword, for example price" onChange={(e) => setKeyword(e.target.value)} />
              <label style={{ display: 'flex', gap: 8, ...note, marginBottom: 8, cursor: 'pointer' }}><input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} /> Only when the whole text is this word</label>
              <textarea aria-label="Answer" rows={3} style={{ ...inputStyle, resize: 'vertical' }} maxLength={480} value={reply} placeholder="Our plans start at Rs 999 a month. Want me to call you today?" onChange={(e) => setReply(e.target.value)} />
              <div style={{ ...note, margin: '4px 0 8px' }}>{characters(reply)}</div>
              <button type="submit" className="cx-btn primary" disabled={busy || !keyword.trim() || !reply.trim()}>Add rule</button>
            </form>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

// ───────────────────────────── Settings, webhook, opt-outs ─────────────────────────────

function Webhook({ api, connectionId }: { api: SmsApi; connectionId: string }) {
  const [info, setInfo] = useState<{ url: string; configured: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.webhook(connectionId).then(setInfo).catch((err) => setError(err.message)); }, [api, connectionId]);
  async function setup() {
    setBusy(true);
    setError(null);
    try { setInfo(await api.setupWebhook(connectionId)); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <Card title="Receiving replies">
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? (
        <>
          {info.configured
            ? <Notice tone="good">Replies and STOP messages reach Raptor.</Notice>
            : <Notice tone="warn">Raptor is not receiving replies yet. Press the button, or paste the address below into your Twilio number’s “A message comes in” webhook (HTTP POST).</Notice>}
          <CopyBox label="Your incoming-message address" text={info.url} />
          <div style={{ marginTop: 10 }}><button type="button" className="cx-btn" disabled={busy} onClick={setup}>{busy ? 'Setting up…' : info.configured ? 'Set it up again' : 'Set it up for me'}</button></div>
        </>
      ) : error ? null : <Empty>Loading…</Empty>}
    </Card>
  );
}

function OptOuts({ api, data, canSend }: { api: SmsApi; data: Loaded & { reload: () => Promise<void> }; canSend: boolean }) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await api.addOptOut(phone.trim()); setPhone(''); await data.reload(); } catch (err: any) { setError(err.message); }
  }
  return (
    <Card title="People who must not be texted">
      <div style={{ ...note, marginBottom: 8 }}>Anyone who texts STOP lands here and is never texted again. They can come back only by texting START themselves.</div>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {data.optouts.length === 0 ? <Empty>Nobody has opted out.</Empty> : <div style={{ ...note, color: 'var(--white)' }}>{data.optouts.slice(0, 30).map((o) => o.phone).join(' · ')}</div>}
      {canSend ? (
        <form onSubmit={add} style={{ display: 'flex', gap: 8, marginTop: 10, maxWidth: 420 }}>
          <input aria-label="Number to block" style={inputStyle} value={phone} placeholder="+919876543210" onChange={(e) => setPhone(e.target.value)} />
          <button type="submit" className="cx-btn" disabled={!phone.trim()}>Add</button>
        </form>
      ) : null}
    </Card>
  );
}

// ───────────────────────────── the tab ─────────────────────────────

export function SmsWorkspace({ api, numbers, signals, canManage }: { api: SmsApi; numbers: Connection[]; signals: PageProps['data']['signals'][string]; canManage: boolean }) {
  const [tab, setTab] = useState<Tab>('inbox');
  const data = useSmsData(api);
  const connected = numbers.filter((c) => c.status === 'connected');
  const sent = named(signals, 'sms_sent');
  const received = named(signals, 'sms_received');
  const today = sent.filter((s) => time(s) >= new Date().setUTCHours(0, 0, 0, 0)).length;
  const week = sent.filter((s) => time(s) > Date.now() - 7 * 86400000).length;
  const waiting = groupThreads(data.messages, data.names).filter((t) => t.waiting).length;
  const replies = received.filter((s) => time(s) > Date.now() - 7 * 86400000).length;

  return (
    <div>
      <div role="tablist" aria-label="SMS sections" className="cx-tabs hb-tabs">
        {TABS.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} type="button" onClick={() => setTab(t.key)}>{t.label}</button>)}
      </div>
      {tab === 'inbox' || tab === 'overview' ? (
        <TileRow>
          <Tile label="Waiting for your answer" value={fmtNum(waiting)} tone={waiting ? 'warn' : undefined} />
          <Tile label="Sent today" value={`${fmtNum(today)} / ${SMS_DAILY_CAP}`} sub={today >= SMS_DAILY_CAP * 0.8 ? 'Close to the daily limit' : undefined} tone="warn" />
          <Tile label="Sent, last 7 days" value={fmtNum(week)} />
          <Tile label="Replies, last 7 days" value={fmtNum(replies)} />
        </TileRow>
      ) : null}
      {data.error && tab !== 'inbox' ? <Notice tone="warn">{data.error}</Notice> : null}
      {tab === 'inbox' ? <Inbox api={api} data={data} numberId={connected[0] ? connected[0].id : undefined} canSend={connected.length > 0} /> : null}
      {tab === 'sequences' ? <Sequences api={api} data={data} canManage={canManage} /> : null}
      {tab === 'rules' ? <Rules api={api} data={data} canManage={canManage} /> : null}
      {tab === 'settings' ? (
        <div>
          <Card title="How the pipeline texts"><SmsSettingsPanel api={api} onSaved={data.reload} /></Card>
          {connected[0] ? <Webhook api={api} connectionId={connected[0].id} /> : null}
          <OptOuts api={api} data={data} canSend={connected.length > 0} />
        </div>
      ) : null}
      {tab === 'overview' ? (
        <div>
          <Card title="What this tells you"><InsightList items={smsInsights(signals, SMS_DAILY_CAP)} /></Card>
          <div>
            <Card title="Messages sent">
              {sent.length === 0 ? <Empty>Nothing sent yet.</Empty> : sent.slice(0, 15).map((s) => (
                <div key={s.occurred_at + (s.entity && s.entity.sid)} className="hb-item">
                  <div style={note}>To {(s.entity && s.entity.to) || ''} · {fmtAgo(s.occurred_at)}</div>
                  <div style={{ color: 'var(--white)', whiteSpace: 'pre-wrap' }}>{s.text_value}</div>
                </div>
              ))}
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function SmsPage(props: PageProps & { top?: boolean }) {
  const channel = CHANNELS.find((c) => c.key === 'sms')!;
  const numbers = connectionsOf(props.data, channel);
  return (
    <Shell channel={channel} props={props} top={props.top}>
      <div>
        <SmsWorkspace api={smsApi} numbers={numbers} signals={props.data.signals.sms || []} canManage={props.canManage} />
      </div>
    </Shell>
  );
}
