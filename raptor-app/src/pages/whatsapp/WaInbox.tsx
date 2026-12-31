import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { toolApiBase } from '../../lib/config';
import { selectAll } from '../../lib/selectAll';
import { relativeTime } from '../../lib/crmHelpers';
import { shortName } from '../../lib/team';
import { CHAT_COLUMNS, FOLDERS, type Chat, type ChatMessage, type Folder, type Suggestion, chatName, chatState, dueAt, inFolder, kindOf, mapLink, matchesChat, sortChats, thread, waRequest, windowLeft } from '../../lib/waChat';
import { useAuth } from '../../hooks/AuthContext';
import { useOrg } from '../../hooks/OrgContext';
import { useDirectory } from '../../hooks/useDirectory';
import { useColumn } from '../../hooks/useColumn';
import { useContactCategories } from '../../hooks/useContactCategories';
import Icon from '../../components/crm/Icon';
import Modal from '../../components/crm/Modal';
import { Avatar, Empty, Loading, Menu, MenuItem, Pill, SearchBox, Segmented, useFillHeight } from '../../components/crm/ui';
import ChatFile from '../../components/whatsapp/ChatFile';
import InboxSettings from '../../components/whatsapp/InboxSettings';
import SendNow, { type SendNowBody } from '../../components/whatsapp/SendNow';

// WhatsApp > Inbox: one inbox for the company. You see the chats that are yours, your team's or your contacts' (the database decides,
// db/migrations/2026-12-31_b_whatsapp_daily.sql). Nothing is sent without somebody pressing Send.
const API = toolApiBase('whatsapp');

/** A number that is not in the CRM yet: a name (and a category) and it is a contact, with this chat already on it. */
function AddContact({ chat, onAdded }: { chat: Chat; onAdded: () => void }) {
  const { categories } = useContactCategories();
  const [name, setName] = useState(chat.wa_name || '');
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const { error: failed } = await supabase.from('contacts').insert({ name: name.trim(), phone: `+${chat.contact_phone}`, ...(category ? { category_id: category } : {}) });
    setBusy(false);
    if (failed) setError(failed.message); else onAdded();
  }
  return (
    <form className="wa-strip" onSubmit={add}>
      <span>Not in your CRM yet.</span>
      <input className="cx-input" aria-label="Name" placeholder="Name" style={{ flex: '1 1 130px', minWidth: 0 }} maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      {categories.length > 0 && (
        <select className="cx-input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">No category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <button type="submit" className="cx-btn small" disabled={busy || !name.trim()}><Icon name="plus" size={14} />Add contact</button>
      {error && <span role="alert" style={{ color: 'var(--red)' }}>{error}</span>}
    </form>
  );
}

function Conversation({ chat, numberLabel, onBack, onChanged, onTemplate }: { chat: Chat; numberLabel: string; onBack: () => void; onChanged: () => void; onTemplate: () => void }) {
  const { user } = useAuth();
  const { can } = useOrg();
  const { entries } = useDirectory();
  const [events, setEvents] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [hint, setHint] = useState<Suggestion | null>(null);
  const [step, setStep] = useState({ title: '', day: '' });
  const [stepDone, setStepDone] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data, error: failed } = await selectAll<ChatMessage>(() => supabase.from('whatsapp_events').select('id, direction, event_type, body_text, created_at, provider_message_id, message_type, sent_by, media').eq('conversation_id', chat.id).order('created_at', { ascending: true }));
    if (failed) setError(failed.message); else setEvents(data || []);
  }, [chat.id]);
  useEffect(() => {
    load();
    const channel = supabase.channel(`wa-chat-${chat.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whatsapp_events', filter: `conversation_id=eq.${chat.id}` }, load).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chat.id, load]);
  const act = useCallback(async (action: string, person?: string) => {
    setError('');
    const { error: failed } = await supabase.rpc('wa_conversation_action', { p_id: chat.id, p_action: action, p_person: person || null });
    if (failed) setError(failed.message); else onChanged();
  }, [chat.id, onChanged]);
  useEffect(() => { if (chat.unread_count > 0) act('read'); }, [chat.id, chat.unread_count, act]);

  const lines = useMemo(() => thread(events || []), [events]);
  // the newest message stays in view: also when a photo has loaded or the suggestion takes some of the room
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const toEnd = () => { el.scrollTop = el.scrollHeight; };
    toEnd();
    const watch = new ResizeObserver(toEnd);
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, [lines.length]);
  const allowed = windowLeft(chat);
  const who = entries.find((e) => e.user_id === chat.assigned_agent_id);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy('send'); setError('');
    try {
      await waRequest(supabase, API, '/reply', { account_id: chat.account_id, phone: chat.contact_phone, text: text.trim() });
      setText(''); setHint((h) => (h?.next_step && !stepDone ? h : null));
      load(); onChanged();
    } catch (err: any) { setError(err.message); }
    setBusy('');
  }
  async function suggest() {
    setBusy('suggest'); setError('');
    try {
      const s: Suggestion = await waRequest(supabase, API, '/suggest', { conversation_id: chat.id });
      setHint(s); setStepDone(false); setStep({ title: s.next_step || '', day: s.due || '' });
      if (s.reply && !text.trim()) setText(s.reply);
    } catch (err: any) { setError(err.message); }
    setBusy('');
  }
  async function addStep() {
    setError('');
    const { error: failed } = await supabase.from('tasks').insert({ title: step.title.trim().slice(0, 200), notes: `From the WhatsApp chat: ${hint?.summary || ''}`.slice(0, 500), due_at: dueAt(step.day || null), contact_id: chat.crm_contact_id, assignee_id: user?.id });
    if (failed) setError(failed.message); else setStepDone(true);
  }

  return (
    <section className="wa-chat" aria-label={`Chat with ${chatName(chat)}`}>
      <header>
        <button type="button" className="cx-btn plain icon wa-back" aria-label="Back to the list" onClick={onBack}><span style={{ transform: 'rotate(180deg)', display: 'grid' }}><Icon name="right" /></span></button>
        <Avatar name={chatName(chat)} size={36} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="t">{chat.crm_contact_id ? <Link to={`/crm/contacts?open=${chat.crm_contact_id}`}>{chatName(chat)}</Link> : chatName(chat)}</div>
          <div className="d">+{chat.contact_phone}{numberLabel ? ` · to ${numberLabel}` : ''}{who ? ` · with ${who.is_me ? 'you' : shortName(who.email)}` : ''}</div>
        </div>
        {chat.status === 'resolved'
          ? <button type="button" className="cx-btn small" onClick={() => act('reopen')}>Open again</button>
          : <button type="button" className="cx-btn small" onClick={() => act('resolve')}><Icon name="check" size={14} />{chat.status === 'waiting' ? 'No answer needed' : 'Done'}</button>}
        <Menu label="Hand over" icon="users" small>
          {entries.map((e) => <MenuItem key={e.user_id} side={e.user_id === chat.assigned_agent_id ? <Icon name="check" size={14} /> : undefined} onClick={() => act('assign', e.user_id)}>{shortName(e.email)}{e.is_me ? ' (you)' : ''}</MenuItem>)}
        </Menu>
      </header>
      {!chat.crm_contact_id && /^\d+$/.test(chat.contact_phone) && can('create') && <AddContact key={chat.id} chat={chat} onAdded={onChanged} />}
      <div className="wa-lines" ref={scroller}><div className="in">
        {!events && <Loading rows={4} what="messages" />}
        {events && lines.length === 0 && <Empty icon="message" title="No messages kept">Messages show here from the day the number was connected.</Empty>}
        {lines.map(({ message: m, day, status }) => {
          const kind = kindOf(m);
          const map = mapLink(m);
          const file = !!m.media?.id;
          return (
            <div key={m.id} style={{ display: 'contents' }}>
              {day && <div className="wa-day">{day}</div>}
              <div className={`wa-msg${m.direction === 'inbound' ? '' : ' us'}`}>
                {file && <ChatFile message={m} />}
                {!file && kind && <div className="wa-kind">{kind}</div>}
                {m.body_text && !(file && m.body_text === m.media?.name) && <div className="x" dir="auto">{map ? <a href={map} target="_blank" rel="noopener noreferrer">{m.body_text}</a> : m.body_text}</div>}
                {!file && !kind && !m.body_text && <div className="x" style={{ fontStyle: 'italic' }}>A template message</div>}
                <div className="wa-meta">{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{status && ` · ${status}`}{m.event_type === 'sent_app' && ' · from the phone'}</div>
              </div>
            </div>
          );
        })}
      </div></div>
      {hint && (
        <div className="wa-hint">
          <button type="button" className="cx-btn plain icon small" style={{ float: 'right' }} aria-label="Close the suggestion" onClick={() => setHint(null)}><Icon name="close" size={14} /></button>
          <div><b>{hint.summary}</b></div>
          {hint.reply && <div className="d">A reply is written below. Read it, change it, then send it.</div>}
          {hint.note && <div className="d">{hint.note}</div>}
          {hint.next_step && can('create') && (stepDone ? <div className="d"><Icon name="check" size={14} /> Task added</div> : (
            <div className="wa-step">
              <input className="cx-input" aria-label="Next step" style={{ flex: '1 1 180px', minWidth: 0 }} maxLength={200} value={step.title} onChange={(e) => setStep({ ...step, title: e.target.value })} />
              <input className="cx-input" type="date" aria-label="Day" value={step.day} onChange={(e) => setStep({ ...step, day: e.target.value })} />
              <button type="button" className="cx-btn small" disabled={!step.title.trim()} onClick={addStep}><Icon name="plus" size={14} />Add task</button>
            </div>
          ))}
        </div>
      )}
      {error && <div role="alert" className="cx-error" style={{ margin: '0 14px 10px' }}>{error}</div>}
      {allowed && !allowed.open ? (
        <div className="wa-strip bottom"><span style={{ flex: 1 }}>{allowed.text}</span><button type="button" className="cx-btn small" onClick={onTemplate}>Send a template</button></div>
      ) : (
        <form className="wa-write" onSubmit={send}>
          <textarea className="cx-input" aria-label="Your answer" placeholder="Write an answer" rows={text.length > 90 || text.includes('\n') ? 4 : 2} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e); }} />
          <div className="row">
            <button type="button" className="cx-btn small" disabled={!!busy} onClick={suggest}><Icon name="spark" size={14} />{busy === 'suggest' ? 'Reading the chat…' : 'Suggest a reply'}</button>
            <span className="d" style={{ flex: 1 }}>{allowed?.text}</span>
            <button type="submit" className="cx-btn primary" disabled={!text.trim() || !!busy}><Icon name="send" size={15} />{busy === 'send' ? 'Sending…' : 'Send'}</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function WaInbox() {
  const { user } = useAuth();
  const org = useOrg();
  const ready = useColumn('whatsapp_conversations', 'waiting_since');
  const [params, setParams] = useSearchParams();
  const [numbers, setNumbers] = useState<{ id: string; label: string }[] | null>(null);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [folder, setFolder] = useState<Folder>('waiting');
  const [words, setWords] = useState('');
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(false);
  const [sending, setSending] = useState<{ account: string; phone?: string } | null>(null);
  const { box, height } = useFillHeight(420);
  const me = user?.id || '';
  const openId = params.get('open') || '';
  const contactId = params.get('contact') || '';

  const load = useCallback(async () => {
    const { data, error: failed } = await selectAll<any>(() => supabase.from('whatsapp_conversations').select(CHAT_COLUMNS).order('last_message_at', { ascending: false }));
    if (failed) setError(failed.message); else { setError(''); setChats(data as Chat[]); }
  }, []);
  useEffect(() => {
    if (!ready) return undefined;
    Promise.resolve(supabase.rpc('wa_numbers')).then(({ data }) => setNumbers(data || []));
    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase.channel('wa-inbox').on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversations' }, () => { clearTimeout(timer); timer = setTimeout(load, 400); }).subscribe();
    const clock = setInterval(load, 60000);                       // "waiting 5 min" keeps counting, also when the live line is down
    return () => { clearTimeout(timer); clearInterval(clock); supabase.removeChannel(channel); };
  }, [ready, load]);

  const open = (id: string) => setParams(id ? { open: id } : {}, { replace: true });
  const active = chats?.find((c) => (openId ? c.id === openId : !!contactId && c.crm_contact_id === contactId));
  const list = useMemo(() => sortChats((chats || []).filter((c) => inFolder(c, folder, me) && matchesChat(c, words)), folder), [chats, folder, me, words]);

  if (ready === false) return <Empty icon="message" title="The WhatsApp inbox is not switched on yet">The database file 2026-12-31_b_whatsapp_daily.sql has to be run first.</Empty>;
  if (!chats || !numbers) return error ? <div role="alert" className="cx-error">{error}</div> : <Loading rows={6} what="chats" />;
  if (!numbers.length && !chats.length) return <Empty icon="message" title="No WhatsApp number connected yet"><Link className="cx-link" to="/whatsapp/setup">Connect your business number</Link></Empty>;

  async function sendNow(body: SendNowBody) { await waRequest(supabase, API, '/send-now', body); load(); }
  const label = (id: string) => (numbers.length > 1 ? numbers.find((n) => n.id === id)?.label || '' : '');
  return (
    <div>
      <div className="crm-bar">
        <Segmented label="Show" value={folder} onChange={setFolder} choices={FOLDERS.map(([key, l]) => ({ key, label: l, count: key === 'done' ? undefined : chats.filter((c) => inFolder(c, key, me)).length, bad: key === 'waiting' }))} />
        <SearchBox value={words} onChange={setWords} placeholder="Search name, number or message…" />
        <span style={{ flex: 1 }} />
        {numbers.length > 0 && <button type="button" className="cx-btn" onClick={() => setSending({ account: numbers[0].id })}><Icon name="edit" />New message</button>}
        {(org.isOwner || org.isAdmin) && <button type="button" className="cx-btn plain icon" aria-label="Inbox settings" title="Inbox settings" onClick={() => setSettings(true)}><Icon name="settings" /></button>}
      </div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      <div className={`wa-box${active ? ' one' : ''}`} ref={box} style={{ height }}>
        <div className="wa-list">
          {list.length === 0 && <Empty icon="check" title={words ? 'Nothing found' : folder === 'waiting' ? 'Nobody is waiting for an answer' : 'Nothing here'} />}
          {list.map((c) => {
            const state = chatState(c);
            return (
              <button key={c.id} type="button" className={`wa-row${active?.id === c.id ? ' on' : ''}`} onClick={() => open(c.id)}>
                <Avatar name={chatName(c)} size={36} />
                <span className="main">
                  <span className="top"><b>{chatName(c)}</b><i>{relativeTime(c.last_message_at)}</i></span>
                  <span className="p">{c.last_message_preview || 'Template message'}</span>
                  <span className="st"><Pill tone={state.tone}>{state.text}</Pill>{c.unread_count > 0 && <span className="n">{c.unread_count}</span>}</span>
                </span>
              </button>
            );
          })}
        </div>
        {active ? <Conversation key={active.id} chat={active} numberLabel={label(active.account_id)} onBack={() => open('')} onChanged={load} onTemplate={() => setSending({ account: active.account_id, phone: active.contact_phone })} />
          : <div className="wa-chat none"><Empty icon="message" title={openId || contactId ? 'This chat is not here' : 'Choose a chat'}>{openId ? 'It may belong to somebody else now.' : contactId ? 'This contact has not written on WhatsApp yet.' : null}</Empty></div>}
      </div>
      {settings && <InboxSettings onClose={() => setSettings(false)} />}
      {sending && (
        <Modal open onClose={() => setSending(null)} title="Send a WhatsApp message" width={520}>
          {numbers.length > 1 && !sending.phone && (
            <select className="cx-input" aria-label="Send from" style={{ width: '100%', marginBottom: 12 }} value={sending.account} onChange={(e) => setSending({ account: e.target.value })}>{numbers.map((n) => <option key={n.id} value={n.id}>From {n.label}</option>)}</select>
          )}
          <SendNow accountId={sending.account} phone={sending.phone} onSend={sendNow} />
        </Modal>
      )}
    </div>
  );
}
