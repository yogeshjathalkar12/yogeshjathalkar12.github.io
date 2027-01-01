import AddCrmContacts from '../../components/AddCrmContacts';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import WaTemplatePicker, { type PickerItem } from '../../components/whatsapp/WaTemplatePicker';
import { META_APPROVAL_STEPS, META_GROUPS, META_TEMPLATES, metaDetail, metaCopies } from '../../lib/waTemplates';
import TemplateMedia from '../../components/whatsapp/TemplateMedia';
import { KIND_WORDS, type HeaderMedia } from '../../lib/waTemplateMedia';
import TemplateSelect from '../../components/whatsapp/TemplateSelect';
import WaTest from '../../components/whatsapp/WaTest';
import Ask from '../../components/Ask';
import { templateProblem, type ApprovedTemplate } from '../../lib/waTemplateList';
import { broadcastFigures, countAgreed, figuresText, peopleText, removeFromWhatsApp, type BroadcastFigures } from '../../lib/waScreens';
import { toolApiBase } from '../../lib/config';

const WHATSAPP_API = toolApiBase('whatsapp');
const STATUS: Record<string, string> = { draft: 'Not sent', sending: 'Sending', paused: 'Paused', done: 'Finished' };
// Why Send did nothing just now, in plain words.
const HELD: Record<string, string> = {
  outside_business_hours: 'Nothing sent yet: it is outside this number’s sending hours. Press Send again inside them.',
  daily_cap_reached: 'Nothing more sent: today’s limit for this number is reached.',
  locked_by_another_run: 'This broadcast is being sent right now.',
  no_pending_recipients: 'Everybody has it already.',
};

export default function WaBroadcasts() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateLanguage, setTemplateLanguage] = useState('en_US');
  const [audienceTag, setAudienceTag] = useState('');
  const [usesName, setUsesName] = useState(false);
  const [media, setMedia] = useState<HeaderMedia | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);      // about the list below, not about the form
  const [template, setTemplate] = useState<ApprovedTemplate | undefined>();
  const [figures, setFigures] = useState<Record<string, BroadcastFigures> | null>(null);      // null: the database does not count them yet
  const [ask, setAsk] = useState<{ id: string; what: 'everyone' | 'delete' } | null>(null);
  const [listSize, setListSize] = useState<number | null>(null);
  const [sending, setSending] = useState('');

  useEffect(() => { fetchAccounts(); }, []);

  useEffect(() => {
    if (accountId) {
      fetchBroadcasts();
      const channel = supabase
        .channel(`wa-broadcasts-${accountId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_broadcasts', filter: `account_id=eq.${accountId}` }, fetchBroadcasts)
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [accountId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('whatsapp_accounts').select('*');
    setAccounts(data || []);
    if (data && data.length > 0) setAccountId(data[0].id);
    setLoading(false);
  }

  async function fetchBroadcasts() {
    const { data } = await supabase
      .from('whatsapp_broadcasts')
      .select('*, whatsapp_broadcast_recipients(status)')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });
    setBroadcasts(data || []);
    try { setFigures(await broadcastFigures(accountId)); } catch { /* the last figures stay */ }
  }
  // Delivered, read and answered arrive after the sending: looked at again every half minute while the page is open.
  useEffect(() => {
    if (!accountId) return undefined;
    const t = setInterval(() => { if (!document.hidden) fetchBroadcasts(); }, 30_000);
    return () => clearInterval(t);
  }, [accountId]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (accountId) { setListSize(null); countAgreed(accountId, '').then(setListSize); } }, [accountId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !templateName.trim()) {
      setError('Give it a name and choose an approved template.');
      return;
    }
    const wrong = templateProblem(template, !!media);
    if (wrong) { setError(wrong); return; }
    setCreating(true);
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('whatsapp_broadcasts').insert({
        account_id: accountId,
        name: name.trim(),
        template_name: templateName.trim(),
        template_language: templateLanguage.trim() || 'en_US',
        audience_tag: audienceTag.trim() || null,
        template_params_use_name: usesName,
        ...(media ? { header_media: media } : {}),
      });
      if (insertErr) throw insertErr;
      setName(''); setTemplateName(''); setAudienceTag(''); setUsesName(false); setMedia(null); setNotice(null); setTemplate(undefined);
      fetchBroadcasts();
    } catch (err: any) {
      setError(err.message || 'Could not create broadcast.');
    } finally {
      setCreating(false);
    }
  }

  // A template fills the form with the exact name Meta approved it under.
  function applyTemplate(id: string) {
    const t = META_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setError(null);
    setName(t.name);
    setTemplate(undefined);
    setTemplateName(t.meta_name);
    setTemplateLanguage(t.language);
    setUsesName(t.uses_name);
    setNotice('Filled in below. This only works once you have submitted the template to Meta and it shows as Approved in WhatsApp Manager.');
  }

  const pickerItems: PickerItem[] = META_TEMPLATES.map((t) => ({
    id: t.id, category: t.group, name: t.name, when: t.when,
    badge: `${t.category === 'MARKETING' ? 'Marketing' : 'Utility'} · needs Meta approval`, detail: metaDetail(t), copy: metaCopies(t),
  }));

  async function handleSend(b: any, sure = false) {
    const begun = (b.whatsapp_broadcast_recipients || []).length > 0;
    if (!sure && !begun && !(b.audience_tag || '').trim()) { setAsk({ id: b.id, what: 'everyone' }); countAgreed(accountId, '').then(setListSize); return; }
    setAsk(null);
    setSending(b.id);
    try {
      const session = await requireSession();
      const resp = await fetch(`${WHATSAPP_API}/broadcasts/${b.id}/send`, { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) setListError(out.detail || `The broadcast could not be sent (${resp.status}).`);
      else setListError(HELD[out.skipped] || (out.failed ? `${out.failed} message${out.failed === 1 ? '' : 's'} failed. Check the template and its picture, video or PDF in WhatsApp Manager.` : null));
      fetchBroadcasts();
    } catch {
      setListError('Could not reach the server. Try again in a minute.');
    } finally {
      setSending('');
    }
  }

  async function handlePause(b: any) {
    const { error: failed } = await supabase.from('whatsapp_broadcasts').update({ status: 'paused' }).eq('id', b.id).eq('status', 'sending');
    setListError(failed ? 'Could not pause it. Try again.' : null);
    fetchBroadcasts();
  }

  async function handleDelete(id: string) {
    setAsk(null);
    setListError(await removeFromWhatsApp('broadcast', id) || null);
    fetchBroadcasts();
  }

  function stats(b: any) {
    const recipients = b.whatsapp_broadcast_recipients || [];
    const sent = recipients.filter((r: any) => r.status === 'sent').length;
    const failed = recipients.filter((r: any) => r.status === 'failed').length;
    return { total: recipients.length, sent, failed };
  }

  if (loading) return <div style={{ padding: '2rem', color: 'var(--dim)' }}>Loading…</div>;
  if (accounts.length === 0) {
    return <div style={{ padding: '2rem', color: 'var(--dim)', fontSize: '0.8rem' }}>Connect a WhatsApp number first.</div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.4rem' }}>
        <select style={{ ...fieldInputStyle, marginBottom: 0, width: 240 }} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (<option key={a.id} value={a.id}>{a.label}</option>))}
        </select>
      </div>

      <AddCrmContacts channel="whatsapp" apiBase={WHATSAPP_API} accountId={accountId} />

      <WaTemplatePicker
        intro="Ready-made messages for offers, launches, invitations, follow-ups and reminders. Meta must approve a message before you can broadcast it: copy the text, submit it, then come back."
        items={pickerItems}
        categories={META_GROUPS}
        actionLabel="Use this template"
        onUse={applyTemplate}
        guide={{
          title: 'How to get a message approved by Meta',
          steps: META_APPROVAL_STEPS,
          note: 'Only message people who agreed to hear from you on WhatsApp. Anyone who replies STOP is removed automatically.',
        }}
      />
      {notice && <div style={{ color: 'var(--green, #3ecf8e)', fontSize: '0.78rem', marginBottom: '1rem', maxWidth: '100%' }}>{notice}</div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New broadcast</div>
        <div style={{ fontSize: '0.72rem', color: 'var(--dim)', marginBottom: '0.8rem' }}>
          Meta only allows an approved template here. People who have not written to you in the last 24 hours cannot be sent free text.
        </div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Broadcast name" value={name} onChange={(e) => setName(e.target.value)} />
          <TemplateSelect accountId={accountId} name={templateName} language={templateLanguage}
            onChange={(n, l, t) => { setTemplateName(n); setTemplateLanguage(l); setTemplate(t); if (t) setUsesName(t.variables === 1); }} />
          {!template && !!templateName && <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem', color: 'var(--dim)', cursor: 'pointer' }}>
            <input type="checkbox" checked={usesName} onChange={(e) => setUsesName(e.target.checked)} />
            The template has one blank, {'{{1}}'}: fill in each person&rsquo;s first name
          </label>}
          {template?.variables === 1 && <div style={{ fontSize: '0.84rem', color: 'var(--dim)' }}>The blank is filled in with each person&rsquo;s first name.</div>}
          <TemplateMedia value={media} onChange={setMedia} onBusy={setAdding} />
          <input style={fieldInputStyle} aria-label="Tag" placeholder="Only people with this tag (optional)" value={audienceTag} onChange={(e) => setAudienceTag(e.target.value)} />
          {!audienceTag.trim() && (
            <div data-testid="everyone-note" style={{ fontSize: '0.84rem', border: '1px solid var(--amber, #b7791f)', borderRadius: 8, padding: '0.6rem 0.8rem' }}>
              <b>No tag chosen: this goes to {peopleText(listSize)}.</b> Type a tag to send to fewer.
            </div>
          )}
          {templateName && <WaTest accountId={accountId} name={templateName} language={templateLanguage} usesName={usesName} media={media} />}
          {error && <div style={{ color: 'var(--red)', fontSize: '0.84rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={creating || adding}>
            {creating ? 'Creating…' : 'Create broadcast'}
          </button>
        </form>
      </div>

      {listError && <div role="alert" style={{ color: 'var(--red)', fontSize: '0.84rem', marginBottom: '0.8rem' }}>{listError}</div>}
      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Broadcasts</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {broadcasts.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No broadcasts yet.</div>
        ) : (
          broadcasts.map((b) => {
            const { total, sent, failed } = stats(b);
            const counted = figures ? figuresText(figures[b.id]) : total > 0 ? `${sent} of ${total} sent${failed ? `, ${failed} failed` : ''}` : 'not sent yet';
            return (
              <div key={b.id} data-testid="broadcast" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.8rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--white)' }}>{b.name}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.6 }}>
                      {counted === 'not sent yet' ? 'Not sent yet' : `${STATUS[b.status] || b.status}: ${counted}`}
                      <div>{b.template_name}{b.header_media ? `, with a ${KIND_WORDS[b.header_media.kind as HeaderMedia['kind']] || 'file'}` : ''}. {b.audience_tag ? `To people tagged “${b.audience_tag}”` : 'To everyone who agreed'}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {b.status !== 'done' && <button type="button" className={`cx-btn${b.status === 'sending' ? '' : ' primary'}`} disabled={sending === b.id} onClick={() => handleSend(b)}>{sending === b.id ? 'Sending…' : b.status === 'paused' ? 'Go on' : b.status === 'sending' ? 'Send the next 5 now' : 'Send'}</button>}
                    {figures && b.status === 'sending' && <button type="button" className="cx-btn" onClick={() => handlePause(b)}>Pause</button>}
                    {figures && <button type="button" className="cx-btn" onClick={() => setAsk({ id: b.id, what: 'delete' })}>Delete</button>}
                  </div>
                </div>
                {ask?.id === b.id && ask?.what === 'everyone' && (
                  <Ask label="Send to everyone?" yes="Send to everyone" no="Do not send" onYes={() => handleSend(b, true)} onNo={() => setAsk(null)}>
                    <b>This goes to {peopleText(listSize)}.</b> No tag was chosen for it. A message cannot be taken back once it is sent.
                  </Ask>
                )}
                {ask?.id === b.id && ask?.what === 'delete' && (
                  <Ask label="Delete this broadcast?" yes="Delete" onYes={() => handleDelete(b.id)} onNo={() => setAsk(null)}>
                    Delete “{b.name}” and its figures? {b.status === 'sending' || b.status === 'paused' ? 'The people still waiting will not get it. ' : ''}Messages already sent stay in the chats.
                  </Ask>
                )}
              </div>
            );
          })
        )}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--dim)', marginTop: '0.8rem', lineHeight: 1.6 }}>
        Send sends the first 5 at once. The rest follow by themselves in small groups, inside your sending hours and the daily limit of the number.
        {figures && ' “Answered” counts people who wrote to you within 7 days. Somebody who switched off read receipts is never counted as read.'}
      </div>
    </div>
  );
}
