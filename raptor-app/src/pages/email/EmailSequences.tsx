import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import AttachFiles from '../../components/email/AttachFiles';
import type { RelayFile } from '../../lib/relayAttachments';
import { toolApiBase } from '../../lib/config';
import EmailBodyEditor, { blocksFromTemplate, blocksToHtml } from '../../components/email/EmailBodyEditor';
import { DaysSetting, NewDays } from '../../components/email/DaysBetween';
import { cleanDays, daysColumn } from '../../lib/daysBetween';
import BestTime from '../../components/email/BestTime';
import SendTest from '../../components/email/SendTest';
import SequencePeople from '../../components/SequencePeople';
import OtherStepFields, { EMPTY_STEP, otherStepProblem, otherStepRow, type OtherStep } from '../../components/email/OtherStep';
import { KIND_WORDS } from '../../lib/waTemplateMedia';
import { STEP_KINDS, kindOf, mixedReady, stepTitle, waitText, type StepKind } from '../../lib/mixedSequences';
import EmailTemplatePicker from '../../components/email/EmailTemplatePicker';
import SaveAsTemplate from '../../components/SaveAsTemplate';
import { useSavedTemplates } from '../../hooks/useSavedTemplates';
import { useOrg } from '../../hooks/OrgContext';
import { supabase as savedSupabase } from '../../lib/supabaseClient';
import { emailFromRow, htmlToBlocks, saveTemplate, sequenceFromRow } from '../../lib/savedTemplates';
import { findPlaceholders, type EmailTemplate, type SequenceTemplate, type TemplateBlock } from '../../lib/emailTemplates';

const EMAIL_API = toolApiBase('email');

const BRANCH_CONDITIONS = [
  { value: 'opened', label: 'Opened this step' },
  { value: 'not_opened', label: "Didn't open this step" },
  { value: 'clicked', label: 'Clicked a link in this step' },
  { value: 'not_clicked', label: "Didn't click a link in this step" },
];

export default function EmailSequences() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [sequences, setSequences] = useState<any[]>([]);
  const [sequenceId, setSequenceId] = useState('');
  const [steps, setSteps] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [newSequenceName, setNewSequenceName] = useState('');
  const [days, setDays] = useState<string | null>(null);      // null = the mailbox's usual number
  const account = accounts.find((a) => a.id === accountId);
  const [creatingSequence, setCreatingSequence] = useState(false);

  const [stepSubject, setStepSubject] = useState('');
  const [stepBodyHtml, setStepBodyHtml] = useState('');
  const [stepDelayHours, setStepDelayHours] = useState('24');
  const [stepIsTransactional, setStepIsTransactional] = useState(false);
  const [addingStep, setAddingStep] = useState(false);
  const [mixed, setMixed] = useState(false);                  // WhatsApp and call steps, stop when they answer, best time: after the database file
  const [stepKind, setStepKind] = useState<StepKind>('email');
  const [other, setOther] = useState<OtherStep>(EMPTY_STEP);
  const [fileBusy, setFileBusy] = useState(false);
  useEffect(() => { mixedReady().then(setMixed); }, []);
  const [stepFiles, setStepFiles] = useState<RelayFile[]>([]);

  // Branch editor — open for at most one step at a time
  const [branchEditorStepId, setBranchEditorStepId] = useState<string | null>(null);
  const [branchWaitHours, setBranchWaitHours] = useState('24');
  const [branchRules, setBranchRules] = useState<{ condition: string; next_step_id: string }[]>([]);
  const [savingBranch, setSavingBranch] = useState(false);

  const [enrollEmails, setEnrollEmails] = useState('');
  const [enrollTag, setEnrollTag] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [templateBlocks, setTemplateBlocks] = useState<TemplateBlock[] | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    if (accountId) fetchSequences();
  }, [accountId]);

  useEffect(() => {
    if (sequenceId) {
      fetchSteps();
      setEnrollResult(null);
      const channel = supabase
        .channel(`email-sequence-${sequenceId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'email_sequence_steps', filter: `sequence_id=eq.${sequenceId}` }, fetchSteps)
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    } else {
      setSteps([]);
    }
  }, [sequenceId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('email_accounts').select('*');
    setAccounts(data || []);
    if (data && data.length > 0) setAccountId(data[0].id);
    setLoading(false);
  }

  async function fetchSequences(keepOpen = '') {
    const { data } = await supabase
      .from('email_sequences')
      .select('*, email_sequence_enrollments(status)')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });
    setSequences(data || []);
    setSequenceId(keepOpen || (data && data.length > 0 ? data[0].id : ''));
  }

  async function fetchSteps() {
    const { data } = await supabase
      .from('email_sequence_steps')
      .select('*')
      .eq('sequence_id', sequenceId)
      .order('step_order', { ascending: true });
    setSteps(data || []);
    fetchBranches(data || []);
  }

  async function fetchBranches(currentSteps: any[]) {
    if (currentSteps.length === 0) {
      setBranches([]);
      return;
    }
    const { data } = await supabase
      .from('email_sequence_step_branches')
      .select('*')
      .in('step_id', currentSteps.map((s) => s.id));
    setBranches(data || []);
  }

  function enrollmentCounts(seq: any) {
    const enrollments = seq.email_sequence_enrollments || [];
    return {
      active: enrollments.filter((e: any) => e.status === 'active').length,
      completed: enrollments.filter((e: any) => e.status === 'completed').length,
      stopped: enrollments.filter((e: any) => e.status === 'stopped').length,
    };
  }

  async function handleCreateSequence(e: React.FormEvent) {
    e.preventDefault();
    if (!newSequenceName.trim()) return;
    if (days !== null && cleanDays(days) === null) { setError('Type a number of days to wait, or 0 for no wait.'); return; }
    setCreatingSequence(true);
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('email_sequences').insert({
        account_id: accountId,
        name: newSequenceName.trim(),
        ...daysColumn(account, days),
      });
      if (insertErr) throw insertErr;
      setNewSequenceName('');
      setDays(null);
      fetchSequences();
    } catch (err: any) {
      setError(err.message || 'Could not create sequence.');
    } finally {
      setCreatingSequence(false);
    }
  }

  async function handleToggleSequenceStatus(seq: any) {
    await supabase.from('email_sequences').update({ status: seq.status === 'active' ? 'paused' : 'active' }).eq('id', seq.id);
    fetchSequences();
  }

  async function handleDeleteSequence(id: string) {
    if (!confirm('Delete this sequence and all its steps? Enrollment history stays in your event log.')) return;
    await supabase.from('email_sequence_steps').delete().eq('sequence_id', id);
    await supabase.from('email_sequences').delete().eq('id', id);
    if (sequenceId === id) setSequenceId('');
    fetchSequences();
  }

  const { can } = useOrg();
  const savedEmails = useSavedTemplates('email');
  const mineEmails = savedEmails.rows.map(emailFromRow).filter((t): t is NonNullable<typeof t> => !!t);
  async function saveAsTemplate(name: string, description: string) {
    const { blocks, lossy } = htmlToBlocks(stepBodyHtml);
    await saveTemplate(savedSupabase, { kind: 'email', name, description, content: { subject: stepSubject.trim(), blocks } });
    await savedEmails.reload();
    return lossy ? 'Images and custom HTML are not kept in templates; the text and buttons are.' : undefined;
  }
  const savedSequences = useSavedTemplates('email_sequence');
  const mineSequences = savedSequences.rows.map(sequenceFromRow).filter((t): t is NonNullable<typeof t> => !!t);

  // Saves a whole existing sequence (its emails and waits) so the team can start new ones from it.
  async function saveSequenceAsTemplate(name: string, description: string) {
    if (steps.length === 0) throw new Error('Add at least one email to the sequence first.');
    let lossyAny = false;
    const emails = steps.filter((s) => kindOf(s) === 'email');
    if (emails.length === 0) throw new Error('A template keeps the emails of a sequence, and this one has none.');
    const converted = [...emails].sort((a, b) => a.step_order - b.step_order).map((s) => {
      const { blocks, lossy } = htmlToBlocks(s.body_html || '');
      lossyAny = lossyAny || lossy;
      return { delay_hours: s.delay_hours, subject: s.subject, blocks };
    });
    await saveTemplate(savedSupabase, { kind: 'email_sequence', name, description, content: { steps: converted } });
    await savedSequences.reload();
    const left = steps.length - emails.length;
    return [lossyAny ? 'Images and custom HTML are not kept in templates; the text and buttons are.' : '', left ? `${left} WhatsApp or call ${left === 1 ? 'step was' : 'steps were'} left out: a template keeps the emails.` : ''].filter(Boolean).join(' ') || undefined;
  }

  async function saveSwitch(patch: { stop_on_reply?: boolean; best_time?: boolean }) {
    const { error: failed } = await supabase.from('email_sequences').update(patch).eq('id', sequenceId);
    setError(failed ? 'Could not save that. Try again.' : null);
    fetchSequences(sequenceId);
  }

  // A single ready-made email becomes the next step's content (needs a sequence to be open).
  function applySingleTemplate(t: EmailTemplate) {
    if (!sequenceId) {
      setError('Open or create a sequence first, then add this email as a step.');
      return;
    }
    setError(null);
    setStepKind('email');
    setStepSubject(t.subject);
    setStepIsTransactional(false);
    setTemplateBlocks(t.blocks);
    setFormResetKey((k) => k + 1);
    setNotice('Template loaded into "Add Step" below. Fill in the parts in [square brackets], then add it.');
  }

  // A whole ready-made sequence: creates it with all its steps. It starts PAUSED so nothing can go out before it is reviewed.
  async function applySequenceTemplate(t: SequenceTemplate) {
    setError(null);
    setNotice(null);
    try {
      const { data: seq, error: seqErr } = await supabase
        .from('email_sequences').insert({ account_id: accountId, name: t.name, status: 'paused' }).select().single();
      if (seqErr) throw seqErr;
      const rows = t.steps.map((s, i) => ({
        sequence_id: seq.id,
        step_order: i + 1,
        delay_hours: s.delay_hours,
        subject: s.subject,
        body_html: blocksToHtml(blocksFromTemplate(s.blocks, true)),
        is_transactional: false,
      }));
      const { error: stepErr } = await supabase.from('email_sequence_steps').insert(rows);
      if (stepErr) {
        await supabase.from('email_sequences').delete().eq('id', seq.id);   // never leave a half-built sequence behind
        throw stepErr;
      }
      await fetchSequences();
      setSequenceId(seq.id);
      setNotice(`"${t.name}" was created and is paused. Open each email, fill in the parts in [square brackets], then resume the sequence.`);
    } catch (err: any) {
      setError(err.message || 'Could not create the sequence from the template.');
    }
  }

  async function handleAddStep(e: React.FormEvent) {
    e.preventDefault();
    const isEmail = stepKind === 'email';
    if (isEmail && (!stepSubject.trim() || !stepBodyHtml.trim())) {
      setError('Fill in the subject and body.');
      return;
    }
    if (isEmail && !stepIsTransactional && !stepBodyHtml.includes('{{unsubscribe_url}}')) {
      setError('This email needs an unsubscribe link: {{unsubscribe_url}}. Only a receipt or a similar service message may go without one.');
      return;
    }
    const missing = otherStepProblem(stepKind, other);
    if (missing) { setError(missing); return; }
    const blanks = isEmail ? findPlaceholders(`${stepSubject} ${stepBodyHtml}`) : [];
    if (blanks.length > 0) {
      setError(`Fill in these parts before adding the step: ${blanks.slice(0, 5).join(', ')}.`);
      return;
    }
    const delay = parseInt(stepDelayHours, 10);
    if (Number.isNaN(delay) || delay < 0) {
      setError('Delay must be a number of hours, 0 or more.');
      return;
    }
    setAddingStep(true);
    setError(null);
    try {
      const nextOrder = steps.length > 0 ? Math.max(...steps.map((s) => s.step_order)) + 1 : 1;
      const { error: insertErr } = await supabase.from('email_sequence_steps').insert({
        sequence_id: sequenceId,
        step_order: nextOrder,
        delay_hours: delay,
        ...(isEmail ? {
          subject: stepSubject.trim(),
          body_html: stepBodyHtml,
          is_transactional: stepIsTransactional,
          ...(stepFiles.length ? { attachments: stepFiles } : {}),
        } : otherStepRow(stepKind, other)),
      });
      if (insertErr) throw insertErr;
      setOther({ ...EMPTY_STEP, wa_account_id: other.wa_account_id });
      if (!isEmail) { setStepDelayHours('24'); setNotice(null); fetchSteps(); return; }        // a half-written email stays in the form
      setStepFiles([]);
      setStepSubject('');
      setStepDelayHours('24');
      setStepIsTransactional(false);
      setTemplateBlocks(undefined);
      setNotice(null);
      setFormResetKey((k) => k + 1);
      fetchSteps();
    } catch (err: any) {
      setError(err.message || 'Could not add step.');
    } finally {
      setAddingStep(false);
    }
  }

  async function handleDeleteStep(id: string) {
    if (!confirm('Delete this step? People who have not had it yet go on with the steps after it. If people are in the sequence right now, pause it first.')) return;
    await supabase.from('email_sequence_steps').delete().eq('id', id);
    fetchSteps();
  }

  function openBranchEditor(step: any) {
    setBranchEditorStepId(step.id);
    setBranchWaitHours(step.branch_wait_hours != null ? String(step.branch_wait_hours) : '24');
    const existing = branches.filter((b) => b.step_id === step.id);
    setBranchRules(
      existing.length > 0
        ? existing.map((b) => ({ condition: b.condition, next_step_id: b.next_step_id || '' }))
        : [{ condition: 'opened', next_step_id: '' }, { condition: 'not_opened', next_step_id: '' }]
    );
  }

  function closeBranchEditor() {
    setBranchEditorStepId(null);
    setBranchRules([]);
  }

  function updateBranchRule(index: number, patch: Partial<{ condition: string; next_step_id: string }>) {
    setBranchRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function addBranchRule() {
    setBranchRules((prev) => [...prev, { condition: 'opened', next_step_id: '' }]);
  }

  function removeBranchRule(index: number) {
    setBranchRules((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveBranch() {
    if (!branchEditorStepId) return;
    const wait = parseInt(branchWaitHours, 10);
    if (Number.isNaN(wait) || wait < 1) {
      setError('Branch wait time must be at least 1 hour.');
      return;
    }
    const completeRules = branchRules.filter((r) => r.condition);
    if (completeRules.length === 0) {
      setError('Add at least one branch rule, or use "Remove branch" instead.');
      return;
    }
    setSavingBranch(true);
    setError(null);
    try {
      const { error: stepErr } = await supabase
        .from('email_sequence_steps')
        .update({ branch_wait_hours: wait })
        .eq('id', branchEditorStepId);
      if (stepErr) throw stepErr;

      await supabase.from('email_sequence_step_branches').delete().eq('step_id', branchEditorStepId);
      const { error: insertErr } = await supabase.from('email_sequence_step_branches').insert(
        completeRules.map((r) => ({
          step_id: branchEditorStepId,
          condition: r.condition,
          next_step_id: r.next_step_id || null,  // null = ends the sequence
        }))
      );
      if (insertErr) throw insertErr;

      closeBranchEditor();
      fetchSteps();
    } catch (err: any) {
      setError(err.message || 'Could not save the branch.');
    } finally {
      setSavingBranch(false);
    }
  }

  async function handleRemoveBranch(stepId: string) {
    if (!confirm('Remove branching from this step? It will go back to advancing to the next step in order.')) return;
    await supabase.from('email_sequence_steps').update({ branch_wait_hours: null }).eq('id', stepId);
    await supabase.from('email_sequence_step_branches').delete().eq('step_id', stepId);
    if (branchEditorStepId === stepId) closeBranchEditor();
    fetchSteps();
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    const contact_emails = enrollEmails
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const audience_tag = enrollTag.trim();
    if (contact_emails.length === 0 && !audience_tag) {
      setError('Enter at least one email or an audience tag.');
      return;
    }
    if (steps.length === 0) {
      setError('Add at least one step before enrolling anyone.');
      return;
    }
    const noNumber = steps.filter((s) => kindOf(s) === 'whatsapp' && !s.wa_account_id);
    if (noNumber.length > 0) {
      setError(`The WhatsApp number of step ${noNumber.map((s) => s.step_order).join(', ')} is no longer connected. Delete that step and add it again.`);
      return;
    }
    const unfinished = steps.filter((s) => findPlaceholders(`${s.subject || ''} ${s.body_html || ''}`).length > 0);
    if (unfinished.length > 0) {
      setError(`Step ${unfinished.map((s) => s.step_order).join(', ')} still ${unfinished.length === 1 ? 'has' : 'have'} blanks in [square brackets]. Fill them in before enrolling anyone.`);
      return;
    }
    setEnrolling(true);
    setError(null);
    setEnrollResult(null);
    try {
      const session = await requireSession();
      const resp = await fetch(`${EMAIL_API}/sequences/${sequenceId}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ contact_emails, audience_tag: audience_tag || undefined }),
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.detail || `Could not add them (${resp.status}).`);
      setEnrollResult(`Added ${body.enrolled}.${body.skipped ? ` ${body.skipped} left out: already in it.` : ''}`);
      setEnrollEmails('');
      setEnrollTag('');
      fetchSequences();
    } catch (err: any) {
      setError(err.message || 'Could not add them.');
    } finally {
      setEnrolling(false);
    }
  }

  if (loading) return <div style={{ padding: '2rem', color: 'var(--dim)' }}>Loading…</div>;

  if (accounts.length === 0) {
    return <div style={{ padding: '2rem', color: 'var(--dim)', fontSize: '0.8rem' }}>Connect a sending account first.</div>;
  }

  const currentSequence = sequences.find((s) => s.id === sequenceId);

  return (
    <div>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.4rem' }}>
        <select style={{ ...fieldInputStyle, marginBottom: 0, width: 240 }} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.label}</option>
          ))}
        </select>
        {sequences.length > 0 && (
          <select style={{ ...fieldInputStyle, marginBottom: 0, width: 280 }} value={sequenceId} onChange={(e) => setSequenceId(e.target.value)}>
            {sequences.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.4rem', maxWidth: 900 }}>
        {mixed ? 'Each step can be an email, a WhatsApp message or a call, and waits the time you set after the one before it. ' : 'Each email waits the number of hours you set after the one before it. '}
        Every email needs an unsubscribe link unless it is a service message such as a receipt. An email can also branch: wait, then go to a different step, or end, depending on whether it was opened or clicked.
      </div>

      <div style={{ maxWidth: '100%' }}>
        <EmailTemplatePicker singles sequences onUseSingle={applySingleTemplate} onUseSequence={applySequenceTemplate} mine={{ singles: mineEmails, sequences: mineSequences }}
          onDeleteMine={can('delete') ? (id) => (id.startsWith('saved:') && mineSequences.some((t) => t.id === id) ? savedSequences.remove(id) : savedEmails.remove(id)) : undefined}
          editor={{ canCreate: can('create'), canEdit: can('edit'), onSave: (input, mode, savedId) => (input.kind === 'email_sequence' ? savedSequences : savedEmails).persist(input, mode, savedId) }} />
      </div>
      {notice && <div style={{ color: 'var(--green, #3ecf8e)', fontSize: '0.78rem', marginBottom: '1rem', maxWidth: '100%' }}>{notice}</div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New Sequence</div>
        <form onSubmit={handleCreateSequence} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', gap: '0.8rem' }}>
          <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Sequence name (e.g. New subscriber nurture)" value={newSequenceName} onChange={(e) => setNewSequenceName(e.target.value)} />
          <button type="submit" style={{ ...primaryBtnStyle, width: 'auto', padding: '0.6rem 1.2rem' }} disabled={creatingSequence}>
            {creatingSequence ? 'Creating…' : 'Create'}
          </button>
          </div>
          <NewDays account={account} kind="sequence" value={days} onChange={setDays} />
        </form>
      </div>

      {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem', marginBottom: '1rem' }}>{error}</div>}

      {sequences.length === 0 ? (
        <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No sequences yet — create one above.</div>
      ) : currentSequence ? (
        <>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem', marginBottom: '1.6rem', maxWidth: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>{currentSequence.name}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>
                {currentSequence.status} · {steps.length} step{steps.length !== 1 ? 's' : ''}
                {(() => {
                  const c = enrollmentCounts(currentSequence);
                  return c.active + c.completed + c.stopped > 0
                    ? ` · ${c.active} active, ${c.completed} completed${c.stopped ? `, ${c.stopped} stopped` : ''}`
                    : '';
                })()}
              </div>
              <DaysSetting key={currentSequence.id} account={account} kind="sequence" row={currentSequence} onSaved={() => fetchSequences(currentSequence.id)} />
              {mixed && (
                <div style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.86rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={currentSequence.stop_on_reply !== false} onChange={(e) => saveSwitch({ stop_on_reply: e.target.checked })} />
                    Stop for a person as soon as they answer, by email or WhatsApp
                  </label>
                  <BestTime checked={!!currentSequence.best_time} onChange={(on) => saveSwitch({ best_time: on })} />
                  <SequencePeople key={currentSequence.id} channel="email" sequenceId={currentSequence.id} steps={steps.length} onChanged={() => fetchSequences(currentSequence.id)} />
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={() => handleToggleSequenceStatus(currentSequence)}
                style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
              >
                {currentSequence.status === 'active' ? 'Pause' : 'Activate'}
              </button>
              <button
                onClick={() => handleDeleteSequence(currentSequence.id)}
                style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
              >
                Delete
              </button>
            </div>
          </div>
          {can('create') && (
            <div style={{ marginTop: '-1rem', marginBottom: '1.4rem' }}>
              <SaveAsTemplate label="Save this sequence as team template" onSave={saveSequenceAsTemplate} defaultName={currentSequence.name} disabledReason={steps.length === 0 ? 'Add at least one email first.' : undefined} />
            </div>
          )}

          <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Steps</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.6rem', alignItems: 'start', marginBottom: '1.4rem' }}>
            {steps.length === 0 ? (
              <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No steps yet — add one below.</div>
            ) : (
              steps.map((s) => {
                const stepBranches = branches.filter((b) => b.step_id === s.id);
                const hasBranch = s.branch_wait_hours != null && stepBranches.length > 0;
                return (
                  <div key={s.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.8rem 1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--white)' }}>
                          Step {s.step_order}: {stepTitle(s)}
                          {s.is_transactional && <span style={{ color: 'var(--purple)', fontSize: '0.68rem', marginLeft: '0.5rem' }}>service message</span>}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>
                          {s.step_order === steps[0].step_order ? (s.delay_hours ? `${waitText(s.delay_hours).replace('after ', '')} after they are added` : 'as soon as they are added') : s.delay_hours ? `${waitText(s.delay_hours).replace('after ', '')} after the step before` : 'right after the step before'}
                        </div>
                        {s.call_note && <div style={{ fontSize: '0.78rem', color: 'var(--dim)', whiteSpace: 'pre-wrap' }}>{s.call_note}</div>}
                        {s.wa_media && <div style={{ fontSize: '0.78rem', color: 'var(--dim)' }}>With a {KIND_WORDS[s.wa_media.kind as 'image'] || 'file'}: {s.wa_media.name}</div>}
                        {kindOf(s) === 'whatsapp' && !s.wa_account_id && <div style={{ fontSize: '0.78rem', color: 'var(--red)' }}>Its WhatsApp number is no longer connected: nobody gets this message.</div>}
                        {s.attachments?.length ? <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>Files: {s.attachments.map((a: any) => a.name).join(', ')}</div> : null}
                        {hasBranch && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--purple)', marginTop: '0.3rem' }}>
                            Branches {s.branch_wait_hours}h later: {stepBranches.map((b) => {
                              const label = BRANCH_CONDITIONS.find((c) => c.value === b.condition)?.label || b.condition;
                              const target = b.next_step_id ? steps.find((st) => st.id === b.next_step_id) : null;
                              return `${label} → ${target ? `Step ${target.step_order}` : 'End sequence'}`;
                            }).join(' · ')}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                        {kindOf(s) === 'email' && <button
                          onClick={() => (branchEditorStepId === s.id ? closeBranchEditor() : openBranchEditor(s))}
                          style={{ background: 'transparent', border: '1px solid var(--border)', color: hasBranch ? 'var(--purple)' : 'var(--dim)', padding: '0.3rem 0.7rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem' }}
                        >
                          {hasBranch ? 'Edit branch' : 'Branch'}
                        </button>}
                        {hasBranch && (
                          <button
                            onClick={() => handleRemoveBranch(s.id)}
                            style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.3rem 0.7rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem' }}
                          >
                            Remove branch
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteStep(s.id)}
                          style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.3rem 0.7rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem' }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {branchEditorStepId === s.id && (
                      <div style={{ marginTop: '0.8rem', paddingTop: '0.8rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        <label style={{ fontSize: '0.72rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          Wait
                          <input
                            type="number"
                            min={1}
                            style={{ ...fieldInputStyle, marginBottom: 0, width: 70 }}
                            value={branchWaitHours}
                            onChange={(e) => setBranchWaitHours(e.target.value)}
                          />
                          hours after this step sends, then decide what's next based on how it was received.
                        </label>

                        {branchRules.map((rule, i) => (
                          <div key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <select
                              style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }}
                              value={rule.condition}
                              onChange={(e) => updateBranchRule(i, { condition: e.target.value })}
                            >
                              {BRANCH_CONDITIONS.map((c) => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                              ))}
                            </select>
                            <span style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>→</span>
                            <select
                              style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }}
                              value={rule.next_step_id}
                              onChange={(e) => updateBranchRule(i, { next_step_id: e.target.value })}
                            >
                              <option value="">End sequence</option>
                              {steps.filter((st) => st.id !== s.id).map((st) => (
                                <option key={st.id} value={st.id}>Step {st.step_order}: {stepTitle(st)}</option>
                              ))}
                            </select>
                            {branchRules.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeBranchRule(i)}
                                style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.3rem 0.5rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.68rem', flexShrink: 0 }}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={addBranchRule}
                          style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.4rem 0.7rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem', alignSelf: 'flex-start' }}
                        >
                          + Add rule
                        </button>
                        <div style={{ display: 'flex', gap: '0.6rem' }}>
                          <button
                            type="button"
                            onClick={handleSaveBranch}
                            disabled={savingBranch}
                            style={{ ...primaryBtnStyle, flex: 'none', width: 'auto', padding: '0.5rem 1rem' }}
                          >
                            {savingBranch ? 'Saving…' : 'Save branch'}
                          </button>
                          <button
                            type="button"
                            onClick={closeBranchEditor}
                            style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
            <div style={{ fontWeight: 650, fontSize: '1.05rem', marginBottom: '1rem' }}>Add Step {steps.length + 1}</div>
            <form onSubmit={handleAddStep} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              {mixed && (
                <div role="radiogroup" aria-label="What this step is" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {STEP_KINDS.map((k) => <button key={k.key} type="button" role="radio" aria-checked={stepKind === k.key} className={`cx-btn${stepKind === k.key ? ' primary' : ''}`} onClick={() => { setStepKind(k.key); setError(null); }}>{k.label}</button>)}
                </div>
              )}
              {stepKind !== 'email' && <OtherStepFields key={stepKind} kind={stepKind} value={other} onChange={setOther} onBusy={setFileBusy} />}
              <div style={{ display: stepKind === 'email' ? 'contents' : 'none' }}>
              <input style={fieldInputStyle} placeholder="Subject — supports {{first_name}} and {a|b} spintax" value={stepSubject} onChange={(e) => setStepSubject(e.target.value)} />
              <EmailBodyEditor
                key={formResetKey}
                initialHtml={stepBodyHtml}
                initialBlocks={templateBlocks}
                onChange={setStepBodyHtml}
                requireUnsubscribe={!stepIsTransactional}
              />
              {findPlaceholders(`${stepSubject} ${stepBodyHtml}`).length > 0 && (
                <div style={{ color: 'var(--amber, #f59e0b)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                  Fill in the parts in [square brackets] before adding: {findPlaceholders(`${stepSubject} ${stepBodyHtml}`).slice(0, 5).join(', ')}
                </div>
              )}
              {can('create') && <SaveAsTemplate label="Save this email as team template" onSave={saveAsTemplate} defaultName={stepSubject} disabledReason={!stepSubject.trim() || !stepBodyHtml.trim() ? 'Write the subject and the email first.' : undefined} />}
              <SendTest accountId={accountId} subject={stepSubject} body={stepBodyHtml} files={stepFiles} />
              </div>
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                <label style={{ fontSize: '0.76rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  Wait
                  <input
                    type="number"
                    min={0}
                    style={{ ...fieldInputStyle, marginBottom: 0, width: 90 }}
                    value={stepDelayHours}
                    onChange={(e) => setStepDelayHours(e.target.value)}
                  />
                  hours after {steps.length === 0 ? 'they are added' : 'the step before'}
                </label>
                {stepKind === 'email' && <label style={{ fontSize: '0.76rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input type="checkbox" checked={stepIsTransactional} onChange={(e) => setStepIsTransactional(e.target.checked)} />
                  Service message (a receipt, a booking): no unsubscribe link needed
                </label>}
              </div>
              {stepKind === 'email' && <AttachFiles files={stepFiles} onChange={setStepFiles} accountProvider={accounts.find((a) => a.id === accountId)?.provider} />}
              {error && <div style={{ color: 'var(--red)', fontSize: '0.84rem' }}>{error}</div>}
              <button type="submit" style={primaryBtnStyle} disabled={addingStep || fileBusy}>
                {addingStep ? 'Adding…' : 'Add step'}
              </button>
            </form>
          </div>

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', maxWidth: '100%' }}>
            <div style={{ fontWeight: 650, fontSize: '1.05rem', marginBottom: '1rem' }}>Add people</div>
            <form onSubmit={handleEnroll} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <textarea
                style={{ ...fieldInputStyle, minHeight: 80, fontFamily: 'inherit', fontSize: '0.76rem', resize: 'vertical' }}
                placeholder="Emails, one per line or comma-separated (optional)"
                value={enrollEmails}
                onChange={(e) => setEnrollEmails(e.target.value)}
              />
              <input style={fieldInputStyle} placeholder="Or a tag (adds everyone with this tag)" value={enrollTag} onChange={(e) => setEnrollTag(e.target.value)} />
              {enrollResult && <div style={{ color: 'var(--dim)', fontSize: '0.76rem' }}>{enrollResult}</div>}
              <button type="submit" style={{ ...primaryBtnStyle, width: 'auto', padding: '0.6rem 1.2rem' }} disabled={enrolling}>
                {enrolling ? 'Adding…' : 'Add to sequence'}
              </button>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}