import { RELEASED } from '../../lib/released';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import { toolApiBase } from '../../lib/config';
import AddCrmContacts from '../../components/AddCrmContacts';
import { isNotInstalled } from '../../lib/dbMissing';
import EmailBodyEditor from '../../components/email/EmailBodyEditor';
import { DaysSetting, NewDays } from '../../components/email/DaysBetween';
import { cleanDays, daysColumn, daysReady, waitingCount } from '../../lib/daysBetween';
import BestTime from '../../components/email/BestTime';
import SendTest from '../../components/email/SendTest';
import { mixedReady } from '../../lib/mixedSequences';
import EmailTemplatePicker from '../../components/email/EmailTemplatePicker';
import SaveAsTemplate from '../../components/SaveAsTemplate';
import { useSavedTemplates } from '../../hooks/useSavedTemplates';
import { useOrg } from '../../hooks/OrgContext';
import { supabase as savedSupabase } from '../../lib/supabaseClient';
import { emailFromRow, htmlToBlocks, saveTemplate } from '../../lib/savedTemplates';
import { everyoneText, goesToEveryone } from '../../lib/emailTabs';
import { findPlaceholders, type EmailTemplate, type TemplateBlock } from '../../lib/emailTemplates';
import { MAX_FILES, removeRelayFiles, sizeText, uploadRelayFile, type RelayFile } from '../../lib/relayAttachments';

const EMAIL_API = `${toolApiBase('email')}`; // now the same backend as every other tool — see lib/config.ts

// Why "Send" sent nothing just now, in plain words.
function sendHeld(out: any): string {
  const why: Record<string, string> = {
    outside_business_hours: 'Nothing sent yet: it is outside this mailbox’s sending hours.',
    daily_cap_reached: 'Nothing more sent: today’s sending limit for this mailbox is reached.',
    stopped_by_shoonya: 'Nothing sent: Shoonya has stopped your email sending. The reason is at the top of this page.',
    mailbox_needs_approval: 'Nothing sent: this mailbox is waiting for approval.',
    provider_rate_limited: 'Nothing sent: the mail service asked us to wait. It will be tried again.',
    missing_unsubscribe_placeholder: 'Nothing sent: the email needs {{unsubscribe_url}}.',
    everyone_waiting: out.best_time ? `Nobody was sent to right now: ${out.waiting || 'some'} ${out.waiting === 1 ? 'person waits' : 'people wait'} for the time they usually read email${out.waiting === 1 ? '' : ', or for the days you chose'}. It goes out by itself.` : `Nobody was sent to now: ${out.waiting || 'some'} ${out.waiting === 1 ? 'person was' : 'people were'} emailed by you in the days you chose. They get this campaign once those days are over.`,
    locked_by_another_run: 'This campaign is being sent right now.',
  };
  return why[out.skipped] || '';
}

export default function EmailCampaigns() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [days, setDays] = useState<string | null>(null);      // null = the mailbox's usual number
  const [bodyHtml, setBodyHtml] = useState('');
  const [audienceTag, setAudienceTag] = useState('');
  // The people chosen in Email > People: a tag on the email list that only they carry.
  const [params, setParams] = useSearchParams();
  const chosen = params.get('people') ? { tag: params.get('people')!, count: Number(params.get('count')) || 0, name: params.get('name') || '' } : null;
  const [peopleReady, setPeopleReady] = useState(true);
  useEffect(() => { supabase.rpc('email_people_history', { p_emails: [] }).then(({ error }) => setPeopleReady(!isNotInstalled(error))); }, []);
  useEffect(() => { if (chosen) { setAudienceTag(chosen.tag); setSegmentId(''); setName((n) => n || chosen.name); } }, [chosen?.tag]);   // eslint-disable-line react-hooks/exhaustive-deps
  const dropChosen = () => { setAudienceTag(''); setParams({}, { replace: true }); };
  const [segments, setSegments] = useState<any[]>([]);
  const [segmentId, setSegmentId] = useState('');
  const [listSize, setListSize] = useState<number | null>(null);      // how many people a campaign without a segment or tag reaches
  const [askEveryone, setAskEveryone] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [bestReady, setBestReady] = useState(false);
  const [bestTime, setBestTime] = useState(false);
  useEffect(() => { mixedReady().then(setBestReady); }, []);
  const [error, setError] = useState<string | null>(null);

  // A/B testing
  const [abTestEnabled, setAbTestEnabled] = useState(false);
  const [variants, setVariants] = useState<{ label: string; subject: string; body_html: string }[]>([
    { label: 'A', subject: '', body_html: '' },
    { label: 'B', subject: '', body_html: '' },
  ]);
  const [abTestPercentage, setAbTestPercentage] = useState('50');
  const [abWinnerMetric, setAbWinnerMetric] = useState<'click_rate' | 'open_rate'>('click_rate');
  const [abTestDurationHours, setAbTestDurationHours] = useState('4');
  const [decidingWinner, setDecidingWinner] = useState<string | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [templateBlocks, setTemplateBlocks] = useState<TemplateBlock[] | undefined>(undefined);
  // Files that go with every email of the campaign. The desktop app carries up to 10 MB a file; the server sends them too (a small total: see the note below). Either
  // way an email never goes out without them.
  const [files, setFiles] = useState<RelayFile[]>([]);
  const [fileNote, setFileNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const account = accounts.find((a) => a.id === accountId);
  const accountProvider = account?.provider;
  const desktopAccount = accountProvider === 'desktop';
  const canAttach = desktopAccount || (RELEASED.serverFiles && accountProvider === 'smtp');

  async function addFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setUploading(true);
    setFileNote('');
    const { data } = await supabase.auth.getUser();
    const result = data.user ? await uploadRelayFile(data.user.id, picked, files) : { error: 'Sign in again to add a file.' };
    if (result.file) setFiles((prev) => [...prev, result.file!]);
    else setFileNote(result.error || '');
    setUploading(false);
  }

  async function dropFile(file: RelayFile) {
    setFiles((prev) => prev.filter((f) => f.path !== file.path));
    await removeRelayFiles([file]).catch(() => undefined);
  }

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    if (accountId) {
      fetchCampaigns();
      fetchSegments();
      countList();
      const channel = supabase
        .channel(`email-campaigns-${accountId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'email_campaigns', filter: `account_id=eq.${accountId}` }, fetchCampaigns)
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [accountId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('email_accounts').select('*');
    setAccounts(data || []);
    const asked = params.get('account');
    if (data && data.length > 0) setAccountId(data.some((a) => a.id === asked) ? asked! : data[0].id);
    setLoading(false);
  }

  async function countList(): Promise<void> {
    setListSize(null);
    const { count, error: failed } = await supabase.from('email_contacts').select('id', { count: 'exact', head: true }).eq('account_id', accountId);
    if (!failed) setListSize(count ?? null);
  }

  async function fetchSegments() {
    const { data } = await supabase
      .from('email_segments')
      .select('id, name')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });
    setSegments(data || []);
  }

  async function fetchCampaigns() {
    const { data } = await supabase
      .from('email_campaigns')
      .select(`*, email_campaign_recipients(status, opened_at, clicked_at, variant_id${daysReady(account) ? ', wait_until' : ''}), email_campaign_variants(*)`)
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });
    setCampaigns(data || []);
  }

  function addVariant() {
    setVariants((prev) => [
      ...prev,
      { label: String.fromCharCode(65 + prev.length), subject: '', body_html: '' },
    ]);
  }

  function removeVariant(index: number) {
    setVariants((prev) => prev.filter((_, i) => i !== index));
  }

  function updateVariant(index: number, patch: Partial<{ label: string; subject: string; body_html: string }>) {
    setVariants((prev) => prev.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Campaign name is required.');
      return;
    }

    if (abTestEnabled) {
      if (variants.length < 2) {
        setError('An A/B test needs at least 2 variants.');
        return;
      }
      const incomplete = variants.find((v) => !v.subject.trim() || !v.body_html.trim());
      if (incomplete) {
        setError('Every variant needs a subject and a body.');
        return;
      }
      const missingUnsub = variants.find((v) => !v.body_html.includes('{{unsubscribe_url}}'));
      if (missingUnsub) {
        setError(`Variant "${missingUnsub.label}" is missing {{unsubscribe_url}}.`);
        return;
      }
      const pct = parseInt(abTestPercentage, 10);
      if (Number.isNaN(pct) || pct < 1 || pct > 100) {
        setError('Test percentage must be between 1 and 100.');
        return;
      }
      const duration = parseInt(abTestDurationHours, 10);
      if (Number.isNaN(duration) || duration < 1) {
        setError('Test duration must be at least 1 hour.');
        return;
      }
    } else if (!subject.trim() || !bodyHtml.includes('{{unsubscribe_url}}')) {
      setError(!bodyHtml.includes('{{unsubscribe_url}}') ? 'Body must include {{unsubscribe_url}}.' : 'Fill in all fields.');
      return;
    }

    if (chosen && accountId !== params.get('account')) { setError('These people were chosen for another mailbox. Choose them again in People for this one.'); return; }
    if (days !== null && cleanDays(days) === null) {
      setError('Type a number of days to wait, or 0 for no wait.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const { data: campaignRows, error: insertErr } = await supabase.from('email_campaigns').insert({
        account_id: accountId,
        name: name.trim(),
        // subject/body_html are NOT NULL columns — for an A/B campaign
        // these are only ever a fallback label (e.g. shown if some other
        // part of the UI reads them directly); the actual content sent
        // always comes from the recipient's assigned variant.
        subject: abTestEnabled ? variants[0].subject.trim() : subject.trim(),
        body_html: abTestEnabled ? variants[0].body_html : bodyHtml,
        segment_id: segmentId || null,
        audience_tag: segmentId ? null : (audienceTag.trim() || null),
        ab_test_enabled: abTestEnabled,
        ab_test_percentage: abTestEnabled ? parseInt(abTestPercentage, 10) : 100,
        ab_winner_metric: abWinnerMetric,
        ab_test_duration_hours: abTestEnabled ? parseInt(abTestDurationHours, 10) : 4,
        attachments: files.length ? files : null,
        ...daysColumn(account, days),
        ...(bestReady ? { best_time: bestTime } : {}),
      }).select();
      if (insertErr) {
        await removeRelayFiles(files).catch(() => undefined);      // nothing will use them
        setFiles([]);
        throw insertErr;
      }

      if (abTestEnabled && campaignRows && campaignRows[0]) {
        const campaignId = campaignRows[0].id;
        const { error: variantErr } = await supabase.from('email_campaign_variants').insert(
          variants.map((v) => ({
            campaign_id: campaignId,
            label: v.label,
            subject: v.subject.trim(),
            body_html: v.body_html,
          }))
        );
        if (variantErr) throw variantErr;
      }

      setName('');
      setSubject('');
      setFiles([]);
      setFileNote('');
      dropChosen();
      setDays(null);
      setBestTime(false);
      setAbTestEnabled(false);
      setVariants([
        { label: 'A', subject: '', body_html: '' },
        { label: 'B', subject: '', body_html: '' },
      ]);
      setFormResetKey((k) => k + 1);
      setTemplateBlocks(undefined);
      fetchCampaigns();
    } catch (err: any) {
      setError(err.message || 'Could not create campaign.');
    } finally {
      setCreating(false);
    }
  }

  const { can } = useOrg();
  const savedEmails = useSavedTemplates('email');
  const mineEmails = savedEmails.rows.map(emailFromRow).filter((t): t is NonNullable<typeof t> => !!t);
  async function saveAsTemplate(name: string, description: string) {
    const { blocks, lossy } = htmlToBlocks(bodyHtml);
    await saveTemplate(savedSupabase, { kind: 'email', name, description, content: { subject: subject.trim(), blocks } });
    await savedEmails.reload();
    return lossy ? 'Images and custom HTML are not kept in templates; the text and buttons are.' : undefined;
  }

  // Starting from a template: fills the subject and the visual editor; everything stays editable.
  function applyTemplate(t: EmailTemplate) {
    setAbTestEnabled(false);
    setName((n) => n || t.name);
    setSubject(t.subject);
    setTemplateBlocks(t.blocks);
    setFormResetKey((k) => k + 1);
    setError(null);
  }

  async function handleSend(campaignId: string, sure = false) {
    const draft = campaigns.find((c) => c.id === campaignId);
    // No segment and no tag: that is the whole list, which is easy to do by accident. Once the recipients are chosen it is no longer a question.
    if (!sure && draft && goesToEveryone(draft) && !(draft.email_campaign_recipients || []).length) {
      setAskEveryone(campaignId);
      countList();
      return;
    }
    setAskEveryone(null);
    const blanks = draft ? findPlaceholders(`${draft.subject || ''} ${draft.body_html || ''}`) : [];
    if (blanks.length > 0) {
      setError(`This email still has blanks to fill in: ${blanks.slice(0, 4).join(', ')}${blanks.length > 4 ? '…' : ''}. Delete this campaign and create it again with the blanks filled in.`);
      return;
    }
    try {
      // The send endpoint now requires a real user JWT and checks account
      // ownership server-side — it used to accept this call from anyone.
      const session = await requireSession();
      const resp = await fetch(`${EMAIL_API}/campaigns/${campaignId}/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        setError(body.detail || `The campaign could not be sent (${resp.status}).`);
      } else {
        const out = await resp.json().catch(() => ({}));
        setError(out.skipped ? sendHeld(out) : null);
      }
      fetchCampaigns();
    } catch (err) {
      setError('Could not reach the server. Try again in a minute.');
    }
  }

  async function handleDeclareWinner(campaignId: string) {
    setDecidingWinner(campaignId);
    try {
      const session = await requireSession();
      const resp = await fetch(`${EMAIL_API}/campaigns/${campaignId}/ab-test/declare-winner`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        setError(body.detail || 'The winner could not be chosen. Try again.');
      }
      fetchCampaigns();
    } catch (err) {
      setError('Could not reach the server. Try again in a minute.');
    } finally {
      setDecidingWinner(null);
    }
  }

  function stats(c: any) {
    const recipients = c.email_campaign_recipients || [];
    const sent = recipients.filter((r: any) => r.status === 'sent').length;
    const failed = recipients.filter((r: any) => r.status === 'failed').length;
    const opened = recipients.filter((r: any) => !!r.opened_at).length;
    const clicked = recipients.filter((r: any) => !!r.clicked_at).length;
    return { total: recipients.length, sent, failed, opened, clicked };
  }

  function variantStats(c: any, variantId: string) {
    const recipients = (c.email_campaign_recipients || []).filter((r: any) => r.variant_id === variantId);
    const sent = recipients.filter((r: any) => r.status === 'sent').length;
    const opened = recipients.filter((r: any) => !!r.opened_at).length;
    const clicked = recipients.filter((r: any) => !!r.clicked_at).length;
    return {
      sent,
      openRate: sent > 0 ? Math.round((opened / sent) * 100) : 0,
      clickRate: sent > 0 ? Math.round((clicked / sent) * 100) : 0,
    };
  }

  if (loading) return <div style={{ padding: '2rem', color: 'var(--dim)' }}>Loading…</div>;

  if (accounts.length === 0) {
    return <div style={{ padding: '2rem', color: 'var(--dim)', fontSize: '0.8rem' }}>Connect a sending account first.</div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.4rem' }}>
        <select style={{ ...fieldInputStyle, marginBottom: 0, width: 240 }} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.label}</option>
          ))}
        </select>
      </div>
      {!peopleReady ? <AddCrmContacts channel="email" apiBase={EMAIL_API} accountId={accountId} /> : (
        <div style={{ background: 'var(--surface)', border: `1px solid var(${chosen ? '--accent' : '--border'})`, borderRadius: 10, padding: '1rem 1.2rem', marginBottom: '1.2rem', display: 'flex', flexWrap: 'wrap', gap: '0.6rem 1rem', alignItems: 'center' }}>
          <div style={{ flex: '1 1 280px' }}>
            <div style={{ fontWeight: 650 }}>{chosen ? `This campaign goes to ${chosen.count} ${chosen.count === 1 ? 'person' : 'people'}: ${chosen.name}` : 'Who should get it?'}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--dim)' }}>{chosen ? 'Write it below and create it. Nothing is sent until you press Send.' : 'Choose them in People: your CRM and your email-only list in one place, with who was never emailed.'}</div>
          </div>
          {chosen && <button type="button" className="cx-btn" onClick={dropChosen}>Not these people</button>}
          <Link className={`cx-btn${chosen ? '' : ' primary'}`} to="/email/people">{chosen ? 'Choose others' : 'Choose people'}</Link>
        </div>
      )}

      <div style={{ maxWidth: '100%' }}>
        <EmailTemplatePicker singles onUseSingle={applyTemplate} mine={{ singles: mineEmails, sequences: [] }} onDeleteMine={can('delete') ? savedEmails.remove : undefined}
          editor={{ canCreate: can('create'), canEdit: can('edit'), onSave: savedEmails.persist }} />
      </div>

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New Campaign</div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Campaign name" value={name} onChange={(e) => setName(e.target.value)} />

          <label style={{ fontSize: '0.76rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <input type="checkbox" checked={abTestEnabled} onChange={(e) => setAbTestEnabled(e.target.checked)} />
            Run this as an A/B test
          </label>

          {abTestEnabled ? (
            <>
              <div style={{ fontSize: '0.72rem', color: 'var(--dim2)' }}>
                {abTestPercentage}% of the audience splits across variants; the winner (by {abWinnerMetric === 'click_rate' ? 'click' : 'open'} rate) goes to everyone else after {abTestDurationHours}h — or declare one manually anytime.
              </div>

              {variants.map((v, i) => (
                <div key={i} style={{ border: '1px solid var(--border)', borderRadius: '4px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--purple)', textTransform: 'none', letterSpacing: 0 }}>Variant {v.label}</span>
                    {variants.length > 2 && (
                      <button type="button" onClick={() => removeVariant(i)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.2rem 0.5rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.68rem' }}>
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    style={{ ...fieldInputStyle, marginBottom: 0 }}
                    placeholder="Subject"
                    value={v.subject}
                    onChange={(e) => updateVariant(i, { subject: e.target.value })}
                  />
                  <EmailBodyEditor
                    key={`${formResetKey}-variant-${i}`}
                    initialHtml={v.body_html}
                    onChange={(html) => updateVariant(i, { body_html: html })}
                  />
                  <SendTest small accountId={accountId} subject={v.subject} body={v.body_html} files={files} />
                </div>
              ))}
              <button type="button" onClick={addVariant} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.5rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', alignSelf: 'flex-start' }}>
                + Add variant
              </button>

              <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '0.72rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  Test %
                  <input type="number" min={1} max={100} style={{ ...fieldInputStyle, marginBottom: 0, width: 70 }} value={abTestPercentage} onChange={(e) => setAbTestPercentage(e.target.value)} />
                </label>
                <label style={{ fontSize: '0.72rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  Winner by
                  <select style={{ ...fieldInputStyle, marginBottom: 0, width: 110 }} value={abWinnerMetric} onChange={(e) => setAbWinnerMetric(e.target.value as 'click_rate' | 'open_rate')}>
                    <option value="click_rate">Click rate</option>
                    <option value="open_rate">Open rate</option>
                  </select>
                </label>
                <label style={{ fontSize: '0.72rem', color: 'var(--dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  After
                  <input type="number" min={1} style={{ ...fieldInputStyle, marginBottom: 0, width: 60 }} value={abTestDurationHours} onChange={(e) => setAbTestDurationHours(e.target.value)} />
                  hours
                </label>
              </div>
            </>
          ) : (
            <>
              <input style={fieldInputStyle} placeholder="Subject — supports {{first_name}} and {a|b} spintax" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <EmailBodyEditor
                key={`${formResetKey}-plain`}
                initialHtml={bodyHtml}
                initialBlocks={templateBlocks}
                onChange={setBodyHtml}
              />
              {findPlaceholders(`${subject} ${bodyHtml}`).length > 0 && (
                <div style={{ color: 'var(--amber, #f59e0b)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                  Fill in the parts in [square brackets] before you send: {findPlaceholders(`${subject} ${bodyHtml}`).slice(0, 5).join(', ')}
                </div>
              )}
              {can('create') && <SaveAsTemplate onSave={saveAsTemplate} defaultName={name} disabledReason={!subject.trim() || !bodyHtml.trim() ? 'Write the subject and the email first.' : undefined} />}
            </>
          )}
          <div style={{ fontSize: '0.78rem', lineHeight: 1.6 }} data-testid="campaign-files">
            <strong>Files to attach (optional)</strong>
            {!canAttach && <div style={{ color: 'var(--text-dim)' }}>This account cannot carry files, so none can be added.</div>}
            {RELEASED.serverFiles && accountProvider === 'smtp' && <div style={{ color: 'var(--text-dim)' }}>Sent from the server: about 600 KB of files in all. For bigger files, send through your desktop app.</div>}
            {files.map((f) => (
              <div key={f.path}>{f.name} <span style={{ color: 'var(--text-dim)' }}>{sizeText(f.size)}</span>{' '}
                <button type="button" onClick={() => dropFile(f)} style={{ fontSize: '0.8rem' }}>Remove</button></div>
            ))}
            {canAttach && files.length < MAX_FILES && (
              <label style={{ display: 'inline-block', cursor: uploading ? 'wait' : 'pointer', textDecoration: 'underline' }}>
                {uploading ? 'Adding...' : '+ Add a file'}
                <input type="file" style={{ display: 'none' }} disabled={uploading} onChange={addFile} />
              </label>
            )}
            {fileNote && <div style={{ color: '#f44336' }}>{fileNote}</div>}
            <div style={{ color: 'var(--text-dim)' }}>A file makes cold email more likely to be marked as spam. Attach only when it helps. Up to {MAX_FILES} files{desktopAccount ? ', 10 MB each' : ''}.</div>
          </div>
          {!chosen && <><select style={fieldInputStyle} value={segmentId} onChange={(e) => setSegmentId(e.target.value)}>
            <option value="">No segment</option>
            {segments.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            style={{ ...fieldInputStyle, opacity: segmentId ? 0.5 : 1 }}
            placeholder="Or a tag (optional)"
            value={audienceTag}
            onChange={(e) => setAudienceTag(e.target.value)}
            disabled={!!segmentId}
          />
          {goesToEveryone({ segment_id: segmentId, audience_tag: audienceTag }) && (
            <div data-testid="everyone-note" style={{ fontSize: '0.84rem', border: '1px solid var(--amber, #b7791f)', borderRadius: 8, padding: '0.6rem 0.8rem' }}>
              <b>No segment or tag chosen: this goes to {everyoneText(listSize)}.</b> Choose people, a segment or a tag to send to fewer.
            </div>
          )}</>}
          <NewDays account={account} kind="campaign" value={days} onChange={setDays} />
          {bestReady && <BestTime checked={bestTime} onChange={setBestTime} />}
          {!abTestEnabled && <SendTest accountId={accountId} subject={subject} body={bodyHtml} files={files} />}
          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={creating}>
            {creating ? 'Creating…' : 'Create Campaign'}
          </button>
        </form>
      </div>

      {error && <div style={{ color: 'var(--red)', fontSize: '0.78rem', marginBottom: '0.8rem' }}>{error}</div>}
      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Campaigns</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {campaigns.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No campaigns yet.</div>
        ) : (
          campaigns.map((c) => {
            const { total, sent, failed, opened, clicked } = stats(c);
            const waiting = waitingCount(c.email_campaign_recipients);
            const openRate = sent > 0 ? Math.round((opened / sent) * 100) : 0;
            const clickRate = sent > 0 ? Math.round((clicked / sent) * 100) : 0;
            const campaignVariants = c.email_campaign_variants || [];
            const isAbTest = c.ab_test_enabled && campaignVariants.length > 0;
            const winner = campaignVariants.find((v: any) => v.id === c.ab_winner_variant_id);
            return (
              <div key={c.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>
                      {c.name}
                      {isAbTest && <span style={{ color: 'var(--purple)', fontSize: '0.68rem', marginLeft: '0.5rem' }}>A/B TEST</span>}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>
                      {c.status} {total > 0 && `· ${sent}/${total} sent${failed ? `, ${failed} failed` : ''}`}
                      {waiting > 0 && (c.best_time ? ` · ${waiting} waiting for their time` : ` · ${waiting} waiting, emailed recently`)}
                      {sent > 0 && ` · ${openRate}% opened, ${clickRate}% clicked`}
                    </div>
                  </div>
                  {c.status === 'draft' && (
                    <button
                      onClick={() => handleSend(c.id)}
                      style={{ background: 'var(--grad)', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', textTransform: 'none' }}
                    >
                      Send Now
                    </button>
                  )}
                </div>

                {askEveryone === c.id && (
                  <div role="alertdialog" aria-label="Send to everyone?" style={{ marginTop: '0.8rem', border: '1px solid var(--amber, #b7791f)', borderRadius: 8, padding: '0.8rem 1rem' }}>
                    <div style={{ marginBottom: '0.6rem', fontSize: '0.86rem' }}><b>This goes to {everyoneText(listSize)}.</b> No segment or tag was chosen for it. An email cannot be taken back once it is sent.</div>
                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <button type="button" className="cx-btn" autoFocus onClick={() => setAskEveryone(null)}>Do not send</button>
                      <button type="button" className="cx-btn primary" onClick={() => handleSend(c.id, true)}>Send to everyone</button>
                    </div>
                  </div>
                )}

                {c.status === 'draft' && (campaignVariants.length ? campaignVariants : [c]).map((v: any) => (
                  <div key={v.id} style={{ marginTop: '0.7rem', display: 'flex', gap: '0.7rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--dim)' }}>
                    {campaignVariants.length > 0 && <span>Variant {v.label}</span>}<SendTest small accountId={accountId} subject={v.subject} body={v.body_html} files={c.attachments} />
                  </div>
                ))}
                {c.best_time && c.status !== 'done' && <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--dim)' }}>Each person gets it at the time they usually read email</div>}

                {c.status !== 'done' && <DaysSetting account={account} kind="campaign" row={c} onSaved={fetchCampaigns} />}

                {isAbTest && (
                  <div style={{ marginTop: '0.8rem', paddingTop: '0.8rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {campaignVariants.map((v: any) => {
                      const vs = variantStats(c, v.id);
                      const isWinner = v.id === c.ab_winner_variant_id;
                      return (
                        <div key={v.id} style={{ fontSize: '0.72rem', color: isWinner ? 'var(--green)' : 'var(--dim)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{isWinner ? '★ ' : ''}Variant {v.label}: {v.subject}</span>
                          <span>{vs.sent} sent · {vs.openRate}% opened · {vs.clickRate}% clicked</span>
                        </div>
                      );
                    })}
                    {winner ? (
                      <div style={{ fontSize: '0.72rem', color: 'var(--green)', marginTop: '0.2rem' }}>
                        Winner: Variant {winner.label} — sent to the rest of the audience.
                      </div>
                    ) : (
                      <button
                        onClick={() => handleDeclareWinner(c.id)}
                        disabled={decidingWinner === c.id}
                        style={{ alignSelf: 'flex-start', background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem', textTransform: 'none' }}
                      >
                        {decidingWinner === c.id ? 'Deciding…' : 'Declare winner now'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}