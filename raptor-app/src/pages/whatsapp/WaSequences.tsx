import AddCrmContacts from '../../components/AddCrmContacts';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import TemplateMedia from '../../components/whatsapp/TemplateMedia';
import type { HeaderMedia } from '../../lib/waTemplateMedia';
import TemplateSelect from '../../components/whatsapp/TemplateSelect';
import Ask from '../../components/Ask';
import SequencePeople from '../../components/SequencePeople';
import { templateProblem, type ApprovedTemplate } from '../../lib/waTemplateList';
import { broadcastFigures, countAgreed, peopleText, removeFromWhatsApp } from '../../lib/waScreens';
import { selectAll } from '../../lib/selectAll';
import { waitText } from '../../lib/mixedSequences';
import { KIND_WORDS } from '../../lib/waTemplateMedia';
import { toolApiBase } from '../../lib/config';
import WaTemplatePicker, { type PickerItem } from '../../components/whatsapp/WaTemplatePicker';
import { META_APPROVAL_STEPS, WA_SEQUENCES, sequenceCopies, sequenceDetail, sequenceSteps } from '../../lib/waTemplates';

const WHATSAPP_API = toolApiBase('whatsapp');

interface Step { template_name: string; template_language: string; delay_hours: number; media?: HeaderMedia | null; uses_name?: boolean; template?: ApprovedTemplate }

export default function WaSequences() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [sequences, setSequences] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [steps, setSteps] = useState<Step[]>([{ template_name: '', template_language: 'en_US', delay_hours: 0 }]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [enrollTag, setEnrollTag] = useState<Record<string, string>>({});
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [ready, setReady] = useState(false);                                  // delete, taking a person out and the first name need the database file
  const [ask, setAsk] = useState<{ id: string; what: 'everyone' | 'delete' } | null>(null);
  const [listSize, setListSize] = useState<number | null>(null);
  const [told, setTold] = useState<Record<string, { ok: boolean; text: string }>>({});
  const tell = (id: string, ok: boolean, text: string) => setTold((t) => ({ ...t, [id]: { ok, text } }));
  useEffect(() => { if (accountId) broadcastFigures(accountId).then((f) => setReady(f !== null), () => undefined); }, [accountId]);

  useEffect(() => { fetchAccounts(); }, []);
  useEffect(() => { if (accountId) fetchSequences(); }, [accountId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('whatsapp_accounts').select('*');
    setAccounts(data || []);
    if (data && data.length > 0) setAccountId(data[0].id);
    setLoading(false);
  }

  async function fetchSequences() {
    const { data } = await supabase
      .from('whatsapp_sequences')
      .select('*, whatsapp_sequence_steps(*), whatsapp_sequence_enrollments(status)')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });
    setSequences(data || []);
  }

  // A template fills the name and every step with the exact names Meta approved them under.
  function applySequence(id: string) {
    const t = WA_SEQUENCES.find((x) => x.id === id);
    if (!t) return;
    setError(null);
    setName(t.name);
    setSteps(sequenceSteps(t).map((s) => ({ template_name: s.template.meta_name, template_language: s.template.language as string, delay_hours: s.delay_hours })));
    setNotice('Filled in below. Each message must first be submitted to Meta and show as Approved in WhatsApp Manager, under the names shown in the preview.');
  }

  const pickerItems: PickerItem[] = WA_SEQUENCES.map((t) => ({
    id: t.id, category: t.group, name: t.name, when: t.when, badge: `${t.steps.length} messages · needs Meta approval`,
    detail: sequenceDetail(t), copy: sequenceCopies(t),
  }));

  function updateStep(idx: number, patch: Partial<Step>) {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }
  function addStep() { setSteps((prev) => [...prev, { template_name: '', template_language: 'en_US', delay_hours: 24 }]); }
  function removeStep(idx: number) { setSteps((prev) => prev.filter((_, i) => i !== idx)); }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || steps.some((s) => !s.template_name.trim())) {
      setError('Give it a name and choose a template for every step.');
      return;
    }
    const wrong = steps.map((s, i) => [i + 1, templateProblem(s.template, !!s.media) || (s.uses_name && !ready ? 'A template with a blank needs a database update first.' : '')] as const).find(([, w]) => w);
    if (wrong) { setError(`Step ${wrong[0]}: ${wrong[1]}`); return; }
    if (steps.some((s, i) => i > 0 && !(s.delay_hours >= 0))) { setError('Type how many hours each step waits.'); return; }
    setCreating(true);
    setError(null);
    try {
      const { data: seq, error: seqErr } = await supabase.from('whatsapp_sequences').insert({ account_id: accountId, name: name.trim() }).select().single();
      if (seqErr) throw seqErr;

      const stepRows = steps.map((s, i) => ({
        sequence_id: seq.id,
        step_order: i,
        delay_hours: i === 0 ? 0 : s.delay_hours,
        template_name: s.template_name.trim(),
        template_language: s.template_language.trim() || 'en_US',
        ...(steps.some((x) => x.uses_name) ? { uses_name: !!s.uses_name } : {}),
      })).map((row, i) => (steps.some((s) => s.media) ? { ...row, header_media: steps[i].media || null } : row));
      const { error: stepErr } = await supabase.from('whatsapp_sequence_steps').insert(stepRows);
      if (stepErr) {
        await supabase.from('whatsapp_sequences').delete().eq('id', seq.id);        // never a sequence without its messages
        throw stepErr;
      }

      setName('');
      setSteps([{ template_name: '', template_language: 'en_US', delay_hours: 0 }]);
      fetchSequences();
    } catch (err: any) {
      setError(err.message || 'Could not create sequence.');
    } finally {
      setCreating(false);
    }
  }

  async function handleEnroll(sequenceId: string, sure = false) {
    const tag = (enrollTag[sequenceId] || '').trim();
    if (!tag && !sure) { setAsk({ id: sequenceId, what: 'everyone' }); setListSize(null); countAgreed(accountId, '').then(setListSize); return; }
    setAsk(null);
    setEnrolling(sequenceId);
    try {
      const { data: contacts, error: failed } = await selectAll<{ id: string }>(() => {
        const query = supabase.from('whatsapp_contacts').select('id').eq('account_id', accountId);
        return tag ? query.contains('tags', [tag]) : query;
      });
      if (failed) throw new Error('The list could not be read. Try again.');
      const contactIds = (contacts || []).map((c) => c.id);
      if (contactIds.length === 0) { tell(sequenceId, false, tag ? `Nobody on this number’s list has the tag “${tag}”.` : 'Nobody is on this number’s list yet. Use “Add my CRM contacts” above.'); return; }

      const session = await requireSession();
      const sum = { enrolled: 0, already_enrolled: 0, not_confirmed: 0 };
      for (let i = 0; i < contactIds.length; i += 5000) {                       // the server takes 5,000 at a time
        const resp = await fetch(`${WHATSAPP_API}/sequences/${sequenceId}/enroll`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ contact_ids: contactIds.slice(i, i + 5000) }),
        });
        const out = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(out.detail || 'Could not add them to the sequence.');
        for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += out[k] || 0;
      }
      tell(sequenceId, true, `Added ${sum.enrolled}.${sum.already_enrolled ? ` ${sum.already_enrolled} were already in it.` : ''}${sum.not_confirmed ? ` ${sum.not_confirmed} were left out because nobody confirmed they agreed: use “Add my CRM contacts” to confirm them.` : ''}`);
      fetchSequences();
    } catch (err: any) {
      tell(sequenceId, false, err.message || 'Could not reach the server. Try again in a minute.');
    } finally {
      setEnrolling(null);
    }
  }

  async function handlePause(s: any) {
    const { error: failed } = await supabase.from('whatsapp_sequences').update({ status: s.status === 'paused' ? 'active' : 'paused' }).eq('id', s.id);
    tell(s.id, !failed, failed ? 'Could not save that. Try again.' : s.status === 'paused' ? 'It goes on. Messages that were waiting follow in the next minutes, inside your sending hours.' : 'Paused. Nobody gets the next message until you press Go on.');
    fetchSequences();
  }

  async function handleDelete(id: string) {
    setAsk(null);
    const problem = await removeFromWhatsApp('sequence', id);
    if (problem) tell(id, false, problem);
    fetchSequences();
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
        intro="Ready-made drip sequences for follow-ups, onboarding and win-backs. Each message must be approved by Meta first: copy the texts, submit them, then use the sequence."
        items={pickerItems}
        categories={['Follow-ups', 'Customers']}
        actionLabel="Use this sequence"
        onUse={applySequence}
        guide={{
          title: 'How to get the messages approved by Meta',
          steps: META_APPROVAL_STEPS,
          note: 'These are written without blanks. A template of your own may have one blank, for the first name. Only message people who agreed to hear from you.',
        }}
      />
      {notice && <div style={{ color: 'var(--green, #3ecf8e)', fontSize: '0.78rem', marginBottom: '1rem', maxWidth: '100%' }}>{notice}</div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New sequence</div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Sequence name" value={name} onChange={(e) => setName(e.target.value)} />
          {steps.map((step, idx) => (
            <div key={idx} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.86rem' }}>Message {idx + 1}</strong>
                {idx === 0 ? <span style={{ fontSize: '0.84rem', color: 'var(--dim)' }}>goes out as soon as somebody is added</span> : (
                  <label style={{ fontSize: '0.84rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    waits <input style={{ ...fieldInputStyle, marginBottom: 0, width: 84 }} type="number" min={0} value={Number.isNaN(step.delay_hours) ? '' : step.delay_hours} onChange={(e) => updateStep(idx, { delay_hours: e.target.value === '' ? NaN : Number(e.target.value) })} /> hours after the one before
                  </label>
                )}
                {steps.length > 1 && <button type="button" className="cx-btn small" onClick={() => removeStep(idx)}>Remove</button>}
              </div>
              <TemplateSelect accountId={accountId} name={step.template_name} language={step.template_language}
                onChange={(n, l, t) => updateStep(idx, { template_name: n, template_language: l, template: t, ...(t ? { uses_name: t.variables === 1 } : {}) })} />
              {ready && !step.template && !!step.template_name && <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem', color: 'var(--dim)', marginBottom: '0.8rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={!!step.uses_name} onChange={(e) => updateStep(idx, { uses_name: e.target.checked })} /> The template has one blank, {'{{1}}'}: fill in the first name</label>}
              <TemplateMedia value={step.media || null} onChange={(m) => updateStep(idx, { media: m })} onBusy={setAdding} />
            </div>
          ))}
          <button type="button" onClick={addStep} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.4rem', alignSelf: 'flex-start' }}>
            + Add a message
          </button>
          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={creating || adding}>{creating ? 'Creating…' : 'Create sequence'}</button>
        </form>
      </div>

      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Sequences</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {sequences.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No sequences yet.</div>
        ) : (
          sequences.map((s) => {
            const people = s.whatsapp_sequence_enrollments || [];
            const count = (status: string) => people.filter((e: any) => e.status === status).length;
            const messages = [...(s.whatsapp_sequence_steps || [])].sort((a: any, b: any) => a.step_order - b.step_order);
            const paused = s.status === 'paused';
            return (
              <div key={s.id} data-testid="wa-sequence" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.8rem', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--white)' }}>{s.name}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--dim)' }}>{paused ? 'Paused' : 'Running'}: {count('active')} in it now, {count('completed')} finished, {count('stopped')} stopped</div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="button" className="cx-btn" onClick={() => handlePause(s)}>{paused ? 'Go on' : 'Pause'}</button>
                    {ready && <button type="button" className="cx-btn" onClick={() => setAsk({ id: s.id, what: 'delete' })}>Delete</button>}
                  </div>
                </div>
                <ol style={{ margin: '0 0 0.8rem', paddingLeft: '1.2rem', fontSize: '0.84rem', color: 'var(--dim)', lineHeight: 1.7 }}>
                  {messages.map((m: any, i: number) => <li key={m.id}>{m.template_name} ({m.template_language}){m.header_media ? `, with a ${KIND_WORDS[m.header_media.kind as HeaderMedia['kind']] || 'file'}` : ''}, {i === 0 ? 'at once' : waitText(m.delay_hours)}</li>)}
                </ol>
                {ask?.id === s.id && ask?.what === 'delete' ? (
                  <Ask label="Delete this sequence?" yes="Delete" onYes={() => handleDelete(s.id)} onNo={() => setAsk(null)}>
                    Delete “{s.name}”? {count('active') ? `The ${count('active')} in it now get no more messages from it. ` : ''}Messages already sent stay in the chats.
                  </Ask>
                ) : ask?.id === s.id ? (
                  <Ask label="Add everyone?" yes="Add everyone" no="Do not add" onYes={() => handleEnroll(s.id, true)} onNo={() => setAsk(null)}>
                    <b>This adds {peopleText(listSize)}.</b> The first message goes out within minutes{paused ? ' once you press Go on' : ''}. Type a tag to add fewer.
                  </Ask>
                ) : (
                  <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <input aria-label="Tag of the people to add" style={{ ...fieldInputStyle, marginBottom: 0, flex: '1 1 180px' }} placeholder="Tag of the people to add (empty = everyone)"
                      value={enrollTag[s.id] || ''} onChange={(e) => setEnrollTag((prev) => ({ ...prev, [s.id]: e.target.value }))} />
                    <button type="button" className="cx-btn primary" disabled={enrolling === s.id} onClick={() => handleEnroll(s.id)}>{enrolling === s.id ? 'Adding…' : 'Add people'}</button>
                  </div>
                )}
                {told[s.id] && <div role="status" style={{ marginTop: '0.6rem', fontSize: '0.84rem', color: told[s.id].ok ? 'var(--dim)' : 'var(--red)' }}>{told[s.id].text}</div>}
                {people.length > 0 && <div style={{ marginTop: '0.8rem' }}><SequencePeople channel="whatsapp" sequenceId={s.id} steps={messages.length} onChanged={fetchSequences} /></div>}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
