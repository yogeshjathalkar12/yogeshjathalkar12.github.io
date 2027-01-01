import AddCrmContacts from '../../components/AddCrmContacts';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import TemplateMedia from '../../components/whatsapp/TemplateMedia';
import type { HeaderMedia } from '../../lib/waTemplateMedia';
import { toolApiBase } from '../../lib/config';
import WaTemplatePicker, { type PickerItem } from '../../components/whatsapp/WaTemplatePicker';
import { META_APPROVAL_STEPS, WA_SEQUENCES, sequenceCopies, sequenceDetail, sequenceSteps } from '../../lib/waTemplates';

const WHATSAPP_API = toolApiBase('whatsapp');

interface Step { template_name: string; template_language: string; delay_hours: number; media?: HeaderMedia | null }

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
      setError('Name and every step\'s template name are required.');
      return;
    }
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
      })).map((row, i) => (steps.some((s) => s.media) ? { ...row, header_media: steps[i].media || null } : row));
      const { error: stepErr } = await supabase.from('whatsapp_sequence_steps').insert(stepRows);
      if (stepErr) throw stepErr;

      setName('');
      setSteps([{ template_name: '', template_language: 'en_US', delay_hours: 0 }]);
      fetchSequences();
    } catch (err: any) {
      setError(err.message || 'Could not create sequence.');
    } finally {
      setCreating(false);
    }
  }

  async function handleEnroll(sequenceId: string) {
    const tag = (enrollTag[sequenceId] || '').trim();
    setEnrolling(sequenceId);
    try {
      let query = supabase.from('whatsapp_contacts').select('id').eq('account_id', accountId);
      if (tag) query = query.contains('tags', [tag]);
      const { data: contacts } = await query;
      const contactIds = (contacts || []).map((c) => c.id);
      if (contactIds.length === 0) { alert('Nobody is in this number’s list yet. Use “Add my CRM contacts” above, or check the tag.'); return; }

      const session = await requireSession();
      const resp = await fetch(`${WHATSAPP_API}/sequences/${sequenceId}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ contact_ids: contactIds }),
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) { alert(out.detail || 'Could not add them to the sequence.'); return; }
      alert(`Added ${out.enrolled || 0} to the sequence.${out.already_enrolled ? ` ${out.already_enrolled} were already in it.` : ''}${out.not_confirmed ? ` ${out.not_confirmed} were left out because nobody confirmed they agreed: use “Add my CRM contacts” first.` : ''}`);
      fetchSequences();
    } catch (err) {
      console.error('Failed to enroll contacts:', err);
    } finally {
      setEnrolling(null);
    }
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
          note: 'Sequence messages cannot contain variables such as a name, so these are written without them. Only message people who agreed to hear from you.',
        }}
      />
      {notice && <div style={{ color: 'var(--green, #3ecf8e)', fontSize: '0.78rem', marginBottom: '1rem', maxWidth: '100%' }}>{notice}</div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New Drip Sequence</div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Sequence name" value={name} onChange={(e) => setName(e.target.value)} />
          {steps.map((step, idx) => (
            <div key={idx}>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--dim)', width: 50 }}>Step {idx + 1}</span>
              <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Template name" value={step.template_name} onChange={(e) => updateStep(idx, { template_name: e.target.value })} />
              {idx > 0 && (
                <input style={{ ...fieldInputStyle, marginBottom: 0, width: 100 }} type="number" placeholder="hrs wait" value={step.delay_hours} onChange={(e) => updateStep(idx, { delay_hours: Number(e.target.value) })} />
              )}
              {steps.length > 1 && <button type="button" onClick={() => removeStep(idx)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}>✕</button>}
            </div>
            <TemplateMedia value={step.media || null} onChange={(m) => updateStep(idx, { media: m })} onBusy={setAdding} />
            </div>
          ))}
          <button type="button" onClick={addStep} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.4rem', alignSelf: 'flex-start' }}>
            + Add step
          </button>
          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={creating || adding}>{creating ? 'Creating…' : 'Create Sequence'}</button>
        </form>
      </div>

      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Sequences</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {sequences.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No sequences yet.</div>
        ) : (
          sequences.map((s) => {
            const active = (s.whatsapp_sequence_enrollments || []).filter((e: any) => e.status === 'active').length;
            return (
              <div key={s.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>{s.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>{(s.whatsapp_sequence_steps || []).length} steps · {active} active enrollments</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <input
                    style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }}
                    placeholder="Enroll by tag (blank = all contacts)"
                    value={enrollTag[s.id] || ''}
                    onChange={(e) => setEnrollTag((prev) => ({ ...prev, [s.id]: e.target.value }))}
                  />
                  <button
                    onClick={() => handleEnroll(s.id)}
                    disabled={enrolling === s.id}
                    style={{ background: 'var(--grad)', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', textTransform: 'none' }}
                  >
                    {enrolling === s.id ? 'Enrolling…' : 'Enroll'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
