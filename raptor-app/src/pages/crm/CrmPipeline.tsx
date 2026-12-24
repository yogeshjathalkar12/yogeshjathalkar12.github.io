import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import ImportWizardModal from '../../components/crm/ImportWizardModal';
import ImportHistoryModal from '../../components/crm/ImportHistoryModal';
import ExportButton from '../../components/crm/ExportButton';
import LiveCallPanel from '../../components/crm/LiveCallPanel';
import PipelineStagesModal from '../../components/crm/PipelineStagesModal';
import DealDetailModal from '../../components/crm/DealDetailModal';
import OutreachSettingsModal, { type OutreachMode } from '../../components/crm/OutreachSettingsModal';
import WhatsAppSettingsModal, { type WhatsAppMode } from '../../components/crm/WhatsAppSettingsModal';
import SmsSettingsModal, { type SmsMode } from '../../components/crm/SmsSettingsModal';
import { smsApi } from '../connections/hub/env';
import { dispatchCrmWhatsApp } from '../../lib/whatsappDispatch';
import OwnerOnly from '../../components/OwnerOnly';
import AssigneeFilter, { applyAssigneeFilter, useAssigneeFilter } from '../../components/crm/AssigneeFilter';
import { useMemberLabels } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import NewDealModal from '../../components/crm/NewDealModal';
import { startCall } from '../../lib/calls';
import PhoneCallButton from '../../components/crm/PhoneCallButton';
import { useAuth } from '../../hooks/AuthContext';
import { type PipelineStage, loadPipelineStages, stageByKey } from '../../lib/pipelineStages';
import { formatCurrency, relativeTime } from '../../lib/crmHelpers';
import { money as moneyIn } from '../../lib/quotes';
import { checkTeamOverlap, noteTeamContact, reachedOut } from '../../lib/teamContactGuard';
import { selectAll } from '../../lib/selectAll';
import { coalesce } from '../../lib/coalesce';
import LoadingMore from '../../components/crm/LoadingMore';
import CurrencyRatesModal from '../../components/crm/CurrencyRatesModal';
import { COLUMN_STEP } from '../../lib/paging';
import BulkBar from '../../components/crm/BulkBar';
import { useOrg } from '../../hooks/OrgContext';
import PipelinesModal from '../../components/crm/PipelinesModal';
import { type Pipeline, MAIN, MAIN_NAME, loadPipelines, stageChoices, stagesOf } from '../../lib/pipelines';
import { useColumn } from '../../hooks/useColumn';
import { dealProbability } from '../../lib/forecast';
import Icon, { type IconName } from '../../components/crm/Icon';
import ViewTable, { type UiColumn } from '../../components/crm/ViewTable';
import { Avatar, Loading, Menu, MenuItem, SearchBox, Segmented, StagePill, Toast, Who, useFillHeight } from '../../components/crm/ui';
import { openCallScreen, reportDealOutcome } from '../../lib/desktop';

// What the email on a deal card is doing. Statuses come from deal_outreach (see db/migrations/2026-10-14_crm_outreach.sql).
interface DealEmail { status: string; error: string | null; }
const EMAIL_STATUS: Record<string, { text: string; color: string }> = {
  queued: { text: 'Waiting for your desktop app', color: 'var(--dim)' },
  accepted: { text: 'In your desktop app\'s send queue', color: 'var(--purple)' },
  sent: { text: 'Email sent', color: 'var(--green, #22c55e)' },
  replied: { text: 'Replied', color: 'var(--green, #22c55e)' },
  bounced: { text: 'Email bounced', color: 'var(--red)' },
  failed: { text: 'Email failed', color: 'var(--red)' },
  cancelled: { text: 'Email not sent', color: 'var(--dim)' },
  expired: { text: 'Email not sent (expired)', color: 'var(--red)' },
  skipped: { text: 'Email not sent', color: '#eab308' },
};
const EMAIL_IN_PROGRESS_OR_DONE = ['queued', 'accepted', 'sent', 'replied', 'bounced'];
const MODE_LABEL: Record<OutreachMode, string> = { off: 'Off', semi: 'Semi-automatic', auto: 'Automatic' };

// What the WhatsApp message on a deal card is doing (table deal_whatsapp, see db/migrations/2026-10-14_crm_whatsapp.sql).
interface DealWa { status: string; error: string | null; }
const WA_STATUS: Record<string, { text: string; color: string }> = {
  pending: { text: 'Queued, sending shortly', color: 'var(--dim)' },
  sending: { text: 'Sending…', color: 'var(--purple)' },
  sent: { text: 'Message sent', color: 'var(--green, #22c55e)' },
  delivered: { text: 'Delivered', color: 'var(--green, #22c55e)' },
  read: { text: 'Read', color: 'var(--green, #22c55e)' },
  replied: { text: 'Replied', color: 'var(--green, #22c55e)' },
  failed: { text: 'Message failed', color: 'var(--red)' },
  skipped: { text: 'Message not sent', color: '#eab308' },
};
const WA_IN_PROGRESS_OR_DONE = ['pending', 'sending', 'sent', 'delivered', 'read', 'replied'];

// The same for the text message (SMS) on a deal card (table deal_sms, see db/migrations/2026-10-21_sms.sql).
interface DealSms { status: string; error: string | null; }
const SMS_STATUS: Record<string, { text: string; color: string }> = {
  pending: { text: 'Queued, sending shortly', color: 'var(--dim)' },
  sending: { text: 'Sending…', color: 'var(--purple)' },
  sent: { text: 'Text sent', color: 'var(--green, #22c55e)' },
  delivered: { text: 'Text delivered', color: 'var(--green, #22c55e)' },
  replied: { text: 'Replied', color: 'var(--green, #22c55e)' },
  failed: { text: 'Text failed', color: 'var(--red)' },
  skipped: { text: 'Text not sent', color: '#eab308' },
};
const SMS_IN_PROGRESS_OR_DONE = ['pending', 'sending', 'sent', 'delivered', 'replied'];

const remembered = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };
const DAY = 86400000;
const QUIET_DAYS = 14;                                  // the same limit as Needs attention
const unchangedDays = (deal: any) => Math.floor((Date.now() - Date.parse(deal.updated_at || deal.created_at)) / DAY);
const closeText = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(day.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) });
const isLate = (deal: any) => !!deal.expected_close && deal.expected_close < new Date().toISOString().slice(0, 10);
const tone = (color: string) => (color.includes('green') ? 'good' : color.includes('red') ? 'bad' : color === '#eab308' ? 'warn' : '');
/** What an email, WhatsApp or text on a card is doing, in words. */
function outcome(kind: { status: string; error: string | null } | undefined, words: Record<string, { text: string; color: string }>, fine: string[]) {
  const info = kind && words[kind.status];
  if (!kind || !info) return null;
  if (kind.status === 'pending' && kind.error) return { text: `Waiting: ${kind.error}`, tone: 'warn' };
  return { text: `${info.text}${kind.error && !fine.includes(kind.status) ? `: ${kind.error}` : ''}`, tone: tone(info.color) };
}

export default function CrmPipeline() {
  const { session } = useAuth();
  // One company, one team: before a message goes out, a teammate who already reached out to the company (or who owns it) is mentioned and the person
  // confirms. Advisory only: if it cannot be checked, the message goes ahead as before (lib/teamContactGuard.ts).
  const confirmTeamOverlap = async (deal: any): Promise<boolean> => {
    const why = await checkTeamOverlap(supabase, deal?.companies?.name, session?.user?.id);
    return !why || window.confirm(why.message);
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const [assigneeFilter, setAssigneeFilter] = useAssigneeFilter('pipeline');
  const [columnLimit, setColumnLimit] = useState<Record<string, number>>({});     // cards drawn in a column, once "show more" was used
  const [partial, setPartial] = useState(0);            // deals shown while the rest of a long list is still coming
  const [showRates, setShowRates] = useState(false);
  const loadedOnce = useRef(false);
  const [deals, setDeals] = useState<any[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [showImportHistory, setShowImportHistory] = useState(false);
  const [showStageManager, setShowStageManager] = useState(false);
  const [showNewDeal, setShowNewDeal] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [chosenPipeline, setChosenPipeline] = useState<string>(() => { try { return localStorage.getItem('crm-pipeline') || MAIN; } catch { return MAIN; } });
  const [showPipelines, setShowPipelines] = useState(false);
  const hasPipelines = useColumn('pipeline_stages', 'pipeline_id');
  const hasCurrencies = useColumn('deals', 'currency');
  const choosePipeline = (id: string) => { setChosenPipeline(id); setPicked(new Set()); try { localStorage.setItem('crm-pipeline', id); } catch { /* not remembered */ } };
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [bulkNote, setBulkNote] = useState('');
  const { can, isOwner, isAdmin } = useOrg();
  const [activeDeal, setActiveDeal] = useState<any | null>(null);
  const [activeCall, setActiveCall] = useState<{
    prospectCompany: string; contactPhone: string | null; contactEmail: string | null;
  } | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [callingDealId, setCallingDealId] = useState<string | null>(null);

  // Email on the cards: Off / Semi-automatic (an Email button next to Call) / Automatic (sent when the deal is added).
  const [outreachMode, setOutreachMode] = useState<OutreachMode>('off');
  const [dealEmail, setDealEmail] = useState<Record<string, DealEmail>>({});
  const [showOutreach, setShowOutreach] = useState(false);
  const [emailingDealId, setEmailingDealId] = useState<string | null>(null);

  // The same three modes for WhatsApp: a WhatsApp button next to Call and Email.
  const [waMode, setWaMode] = useState<WhatsAppMode>('off');
  const [dealWa, setDealWa] = useState<Record<string, DealWa>>({});
  const [showWaSettings, setShowWaSettings] = useState(false);
  const [wasendingDealId, setWaSendingDealId] = useState<string | null>(null);

  // And for text messages: an SMS button next to Call, Email and WhatsApp.
  const [smsMode, setSmsMode] = useState<SmsMode>('off');
  const [dealSms, setDealSms] = useState<Record<string, DealSms>>({});
  const [showSmsSettings, setShowSmsSettings] = useState(false);
  const [smsSendingDealId, setSmsSendingDealId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [view, setView] = useState<'board' | 'list'>(() => (remembered('crm-deals-view') === 'list' ? 'list' : 'board'));
  const [folded, setFolded] = useState<string[]>(() => (remembered('crm-deals-folded') || '').split('|').filter(Boolean));
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const { box: boardRef, height: boardHeight } = useFillHeight();
  const chooseView = (v: 'board' | 'list') => { setView(v); setPicking(false); setPicked(new Set()); remember('crm-deals-view', v); };
  const fold = (key: string) => { const next = folded.includes(key) ? folded.filter((k) => k !== key) : [...folded, key]; setFolded(next); remember('crm-deals-folded', next.join('|')); };

  const bulkStage = useRef<{ key: string; type: string | undefined } | null>(null);

  const handleCall = async (e: React.MouseEvent, deal: any) => {
    e.stopPropagation();
    if (!deal.contacts?.id || openCallScreen(deal.contacts.id)) return;
    if (!session?.access_token) return;
    setCallError(null);
    setCallingDealId(deal.id);
    try {
      const result = await startCall(session.access_token, deal.contacts.id);
      setActiveCall({
        prospectCompany: result.prospect_company,
        contactPhone: result.contact_phone,
        contactEmail: result.contact_email,
      });
    } catch (err: any) {
      // Most likely cause: the desktop app isn't running on this machine —
      // that's where the mic/call backend actually lives.
      setCallError(err.message || 'Could not start call. Is the desktop app running?');
    } finally {
      setCallingDealId(null);
    }
  };

  async function fetchOutreach() {
    try {
      const [settings, rows] = await Promise.all([
        supabase.from('crm_outreach_settings').select('mode').maybeSingle(),
        selectAll(() => supabase.from('deal_outreach').select('deal_id, status, error'), 'deal_id'),
      ]);
      if (settings.error || rows.error) return; // the database part is not installed yet: the board works as before
      setOutreachMode((settings.data?.mode as OutreachMode) || 'off');
      setDealEmail(Object.fromEntries((rows.data || []).map((r: any) => [r.deal_id, { status: r.status, error: r.error }])));
    } catch {
      /* leave the cards as they were */
    }
  }

  async function fetchWhatsApp() {
    try {
      const [settings, rows] = await Promise.all([
        supabase.from('crm_whatsapp_settings').select('mode').maybeSingle(),
        selectAll(() => supabase.from('deal_whatsapp').select('deal_id, status, error'), 'deal_id'),
      ]);
      if (settings.error || rows.error) return; // the database part is not installed yet: the board works as before
      setWaMode((settings.data?.mode as WhatsAppMode) || 'off');
      setDealWa(Object.fromEntries((rows.data || []).map((r: any) => [r.deal_id, { status: r.status, error: r.error }])));
    } catch {
      /* leave the cards as they were */
    }
  }

  const handleWhatsApp = async (e: React.MouseEvent, deal: any) => {
    e.stopPropagation();
    setCallError(null);
    if (!(await confirmTeamOverlap(deal))) return;
    setWaSendingDealId(deal.id);
    try {
      const { data, error } = await supabase.rpc('crm_wa_request', { p_deal_id: deal.id });
      if (error) throw error;
      if (data?.status === 'skipped' && data.error) setCallError(data.error);
      if (reachedOut(data?.status)) await noteTeamContact(supabase, deal?.companies?.name, 'whatsapp');
      await fetchWhatsApp();
      if (data?.status === 'pending') {
        await dispatchCrmWhatsApp(); // send it now rather than waiting for the next check
        await fetchWhatsApp();
      }
    } catch (err: any) {
      setCallError(err.message || 'Could not queue the WhatsApp message.');
    } finally {
      setWaSendingDealId(null);
    }
  };

  async function fetchSms() {
    try {
      const [settings, rows] = await Promise.all([
        supabase.from('sms_settings').select('mode').maybeSingle(),
        selectAll(() => supabase.from('deal_sms').select('deal_id, status, error'), 'deal_id'),
      ]);
      if (settings.error || rows.error) return; // the database part is not installed yet: the board works as before
      setSmsMode((settings.data?.mode as SmsMode) || 'off');
      setDealSms(Object.fromEntries((rows.data || []).map((r: any) => [r.deal_id, { status: r.status, error: r.error }])));
    } catch {
      /* leave the cards as they were */
    }
  }

  const handleSms = async (e: React.MouseEvent, deal: any) => {
    e.stopPropagation();
    setCallError(null);
    if (!(await confirmTeamOverlap(deal))) return;
    setSmsSendingDealId(deal.id);
    try {
      const data = await smsApi.requestDeal(deal.id);
      if (data.status === 'skipped' && data.error) setCallError(data.error);
      if (reachedOut(data.status)) await noteTeamContact(supabase, deal?.companies?.name, 'sms');
      await fetchSms();
      if (data.status === 'pending') {
        await smsApi.dispatch(); // send it now rather than waiting for the next check
        await fetchSms();
      }
    } catch (err: any) {
      setCallError(err.message || 'Could not queue the text message.');
    } finally {
      setSmsSendingDealId(null);
    }
  };

  const handleEmail = async (e: React.MouseEvent, deal: any) => {
    e.stopPropagation();
    setCallError(null);
    if (!(await confirmTeamOverlap(deal))) return;
    setEmailingDealId(deal.id);
    try {
      const { data, error } = await supabase.rpc('crm_outreach_request', { p_deal_id: deal.id });
      if (error) throw error;
      if (data?.status === 'skipped' && data.error) setCallError(data.error);
      if (reachedOut(data?.status)) await noteTeamContact(supabase, deal?.companies?.name, 'email');
      await fetchOutreach();
    } catch (err: any) {
      setCallError(err.message || 'Could not queue the email.');
    } finally {
      setEmailingDealId(null);
    }
  };

  // Initial load and Realtime Subscription
  useEffect(() => {
    fetchDeals();
    fetchStages();
    fetchOutreach();
    fetchWhatsApp();
    fetchSms();

    // Replicate the realtime listener from crm.html
    const reloadDeals = coalesce(fetchDeals);
    const channel = supabase.channel('crm-deals')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, () => {
        reloadDeals();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pipeline_stages' }, () => {
        fetchStages();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deal_outreach' }, () => {
        fetchOutreach();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deal_whatsapp' }, () => {
        fetchWhatsApp();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deal_sms' }, () => {
        fetchSms();
      })
      .subscribe();

    return () => {
      reloadDeals.cancel();
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchStages() {
    try {
      const [rows, lines] = await Promise.all([loadPipelineStages(), loadPipelines(supabase)]);
      setStages(rows);
      setPipelines(lines);
    } catch (error) {
      console.error('Failed to load pipeline stages:', error);
    }
  }

  async function fetchDeals() {
    try {
      const { data, error } = await selectAll(() => supabase
        .from('deals')
        .select('*, contacts(id, name, email, phone), companies(id, name)')
        .order('created_at', { ascending: false }), 'id', (first: any[]) => {
          if (loadedOnce.current) return;
          setDeals(first);
          setPartial(first.length);
          setLoading(false);
        });

      if (error) throw error;
      setDeals(data || []);
      loadedOnce.current = true;
      setPartial(0);
      // keep an open deal's detail view in step with what was just saved/assigned
      setActiveDeal((prev: any) => (prev ? (data || []).find((d: any) => d.id === prev.id) ?? prev : prev));
    } catch (error) {
      console.error('Failed to load deals:', error);
    } finally {
      setLoading(false);
    }
  }

  // GlobalSearch.tsx navigates here with ?open=<id> - once the real fetch
  // resolves, open that deal and drop the param.
  useEffect(() => {
    const openId = searchParams.get('open');
    if (!openId || deals.length === 0 || partial) return;
    const match = deals.find((d) => d.id === openId);
    if (match) setActiveDeal(match);
    const next = new URLSearchParams(searchParams);
    next.delete('open');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, partial]);

  const assigneeLabels = useMemberLabels(deals.map((d) => d.assignee_id));

  const handleDragStart = (e: React.DragEvent, dealId: string) => {
    e.dataTransfer.setData('dealId', dealId);
    setDragging(dealId);
  };

  const handleDrop = async (e: React.DragEvent, newStage: string) => {
    e.preventDefault();
    setOver(null);
    setDragging(null);
    const dealId = e.dataTransfer.getData('dealId');
    const dealToUpdate = deals.find(d => d.id === dealId);

    if (!dealToUpdate || dealToUpdate.stage === newStage) return;

    // 1. Optimistic UI update (feels instant to the user)
    const previousDeals = [...deals];
    setDeals(deals.map(deal =>
      deal.id === dealId ? { ...deal, stage: newStage } : deal
    ));

    // 2. Exact backend update from crm.html logic
    try {
      const payload: any = { stage: newStage, updated_at: new Date().toISOString() };
      const newStageType = stageByKey(stages, newStage)?.type;
      if (newStageType === 'won' || newStageType === 'lost') {
        payload.closed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('deals')
        .update(payload)
        .eq('id', dealId);

      if (error) throw error;
      reportDealOutcome(dealToUpdate, newStageType);
    } catch (error) {
      console.error('Failed to move deal:', error);
      // Revert if the server fails
      setDeals(previousDeals);
    }
  };

  if (loading) {
    return <Loading rows={6} what="deals" />;
  }

  const q = search.trim().toLowerCase();
  const shownDeals = applyAssigneeFilter(deals, assigneeFilter, session?.user?.id)
    .filter((d: any) => !q || [d.title, d.companies?.name, d.contacts?.name, ...(d.tags || [])].some((v) => (v || '').toLowerCase().includes(q)));
  // a remembered pipeline that is gone falls back to the main one
  const pipelineId = pipelines.some((p) => p.id === chosenPipeline) ? chosenPipeline : MAIN;
  const boardStages = pipelines.length ? stagesOf(stages, pipelineId) : stages;

  // Flattened rows for export — deals carries nested companies/contacts objects,
  // ExportButton needs plain key/value pairs.
  const exportRows = deals.map((d) => ({
    title: d.title,
    value: d.value,
    stage: d.stage,
    company: d.companies?.name || '',
    contact: d.contacts?.name || '',
  }));

  const typeOf = Object.fromEntries(boardStages.map((st) => [st.key, st.type]));
  const labelOf = Object.fromEntries(boardStages.map((st) => [st.key, st.label]));
  const boardDeals = shownDeals.filter((d: any) => typeOf[d.stage]);
  const openDeals = boardDeals.filter((d: any) => typeOf[d.stage] === 'open');
  const sum = (rows: any[]) => rows.reduce((total, d) => total + (Number(d.value) || 0), 0);
  const likely = openDeals.reduce((total: number, d: any) => total + (Number(d.value) || 0) * (dealProbability(d, stages) / 100), 0);
  const late = openDeals.filter(isLate).length;
  const mayChange = can('edit') || can('delete');
  const modes = [outreachMode, waMode, smsMode].filter((m) => m !== 'off').length;

  const bulkBar = (ids: string[], done: () => void) => (
    <BulkBar table="deals" ids={ids} assign
      choices={[{
        label: 'Move to stage', options: stageChoices(stages, pipelines),
        patch: (key) => {
          const type = stageByKey(stages, key)?.type;
          bulkStage.current = { key, type };
          const now = new Date().toISOString();
          return { stage: key, updated_at: now, ...(type === 'won' || type === 'lost' ? { closed_at: now } : {}) };
        },
      }]}
      onDone={(message) => {
        const ended = bulkStage.current;               // set only when the action was a stage move
        bulkStage.current = null;
        if (ended) shownDeals.filter((d: any) => ids.includes(d.id) && d.stage !== ended.key).forEach((d: any) => reportDealOutcome(d, ended.type));
        setBulkNote(message); done(); fetchDeals();
      }} />
  );

  const card = (deal: any, stage: PipelineStage) => {
    const email = dealEmail[deal.id], wa = dealWa[deal.id], sms = dealSms[deal.id];
    const hasAddress = !!deal.contacts?.email, hasPhone = !!deal.contacts?.phone;
    const canEmail = outreachMode !== 'off' && !(email && EMAIL_IN_PROGRESS_OR_DONE.includes(email.status));
    const canWa = waMode !== 'off' && !(wa && WA_IN_PROGRESS_OR_DONE.includes(wa.status));
    const canSms = smsMode !== 'off' && !(sms && SMS_IN_PROGRESS_OR_DONE.includes(sms.status));
    const states: [IconName, { text: string; tone: string } | null][] = [
      ['mail', outcome(email, EMAIL_STATUS, ['sent', 'replied', 'queued', 'accepted'])],
      ['message', outcome(sms, SMS_STATUS, ['pending', 'sent', 'delivered', 'replied'])],
      ['whatsapp', outcome(wa, WA_STATUS, ['pending', 'sent', 'delivered', 'read', 'replied'])],
    ];
    const quiet = stage.type === 'open' ? unchangedDays(deal) : 0;
    const owner = deal.assignee_id ? shortName(assigneeLabels[deal.assignee_id]) : null;
    const isPicked = picked.has(deal.id);
    const open = () => {
      if (!picking) { setActiveDeal(deal); return; }
      setPicked((old) => { const next = new Set(old); if (next.has(deal.id)) next.delete(deal.id); else next.add(deal.id); return next; });
    };
    return (
      <div key={deal.id} className={`cx-card${isPicked ? ' picked' : ''}${dragging === deal.id ? ' dragging' : ''}`} draggable={!picking}
        onDragStart={(e) => handleDragStart(e, deal.id)} onDragEnd={() => { setDragging(null); setOver(null); }} onClick={open}>
        <button type="button" className="open" aria-pressed={picking ? isPicked : undefined} onClick={(e) => { e.stopPropagation(); open(); }}><span className="title">{deal.title}</span></button>
        <div className="sub">{[deal.companies?.name, deal.contacts?.name || 'No contact'].filter(Boolean).join(' · ')}</div>
        <div className="money">
          <b>{formatCurrency(deal.value)}</b>
          {deal.expected_close && stage.type === 'open' && <span className={isLate(deal) ? 'late' : undefined}>{isLate(deal) ? 'Was due' : 'Closes'} {closeText(deal.expected_close)}</span>}
        </div>
        {deal.currency && <div className="sub">{moneyIn(deal.amount, deal.currency)}</div>}
        {deal.tags?.length > 0 && <div className="tags">{deal.tags.map((t: string) => <span key={t} className="cx-tag">{t}</span>)}</div>}
        {states.map(([icon, st]) => st && <div key={icon} className={`state ${st.tone}`}><Icon name={icon} size={14} /><span>{st.text}</span></div>)}
        <div className="foot">
          <Avatar name={owner} size={23} title={owner ? `Assigned to ${owner}` : 'Unassigned'} />
          <span className="age soon" title={quiet >= QUIET_DAYS ? `Nothing on this deal has changed for ${quiet} days` : undefined}>{quiet >= QUIET_DAYS ? `Quiet ${quiet}d` : ''}</span>
          {deal.contacts?.id && (
            <>
              {canEmail && (
                <button type="button" className="cx-btn plain icon small" onClick={(e) => handleEmail(e, deal)} disabled={emailingDealId === deal.id || !hasAddress} aria-label={email ? 'Retry email' : 'Email'}
                  title={!hasAddress ? 'This contact has no email address' : emailingDealId === deal.id ? 'Queuing…' : `${email ? 'Try again: send' : 'Send'} your email template to this contact`}><Icon name="mail" /></button>
              )}
              {canWa && (
                <button type="button" className="cx-btn plain icon small" onClick={(e) => handleWhatsApp(e, deal)} disabled={wasendingDealId === deal.id || !hasPhone} aria-label={wa ? 'Retry WhatsApp' : 'WhatsApp'}
                  title={!hasPhone ? 'This contact has no phone number' : wasendingDealId === deal.id ? 'Queuing…' : `${wa ? 'Try again: send' : 'Send'} your WhatsApp template to this contact`}><Icon name="whatsapp" /></button>
              )}
              {canSms && (
                <button type="button" className="cx-btn plain icon small" onClick={(e) => handleSms(e, deal)} disabled={smsSendingDealId === deal.id || !hasPhone} aria-label={sms ? 'Retry SMS' : 'SMS'}
                  title={!hasPhone ? 'This contact has no phone number' : smsSendingDealId === deal.id ? 'Queuing…' : `${sms ? 'Try again: send' : 'Send'} your text message to this contact`}><Icon name="message" /></button>
              )}
              <button type="button" className="cx-btn plain small call" onClick={(e) => handleCall(e, deal)} disabled={callingDealId === deal.id}><Icon name="phone" size={14} />{callingDealId === deal.id ? 'Connecting…' : 'Call'}</button>
              <PhoneCallButton contactId={deal.contacts.id} hasPhone={hasPhone} style={{}} label="Company line" />
            </>
          )}
        </div>
      </div>
    );
  };

  const columns: UiColumn<any>[] = [
    { id: 'title', label: 'Deal', kind: 'text', value: (d) => d.title, locked: true, bold: true },
    { id: 'company', label: 'Company', kind: 'text', value: (d) => d.companies?.name, defaultVisible: true, dim: true },
    { id: 'contact', label: 'Contact', kind: 'text', value: (d) => d.contacts?.name, defaultVisible: true, dim: true },
    { id: 'stage', label: 'Stage', kind: 'select', value: (d) => labelOf[d.stage], options: boardStages.map((st) => st.label), defaultVisible: true, render: (d) => <StagePill label={labelOf[d.stage]} type={typeOf[d.stage]} /> },
    { id: 'value', label: 'Value', kind: 'number', value: (d) => Number(d.value) || 0, defaultVisible: true, render: (d) => formatCurrency(d.value) },
    { id: 'close', label: 'Expected close', kind: 'date', value: (d) => d.expected_close, defaultVisible: true, dim: true, render: (d) => (d.expected_close ? <span className={typeOf[d.stage] === 'open' && isLate(d) ? 'late' : undefined}>{closeText(d.expected_close)}</span> : '—') },
    { id: 'owner', label: 'Assigned to', kind: 'text', value: (d) => (d.assignee_id ? shortName(assigneeLabels[d.assignee_id]) : null), defaultVisible: true, render: (d) => <Who name={d.assignee_id ? shortName(assigneeLabels[d.assignee_id]) : null} /> },
    { id: 'changed', label: 'Last change', kind: 'date', value: (d) => d.updated_at, defaultVisible: true, dim: true, render: (d) => relativeTime(d.updated_at) },
    { id: 'chance', label: 'Chance (%)', kind: 'number', value: (d) => dealProbability(d, stages) },
    { id: 'tags', label: 'Tags', kind: 'text', value: (d) => (d.tags || []).join(', ') },
    { id: 'created', label: 'Added', kind: 'date', value: (d) => d.created_at, dim: true },
  ];

  return (
    <div>
      <div className="crm-bar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search deals…" />
        {pipelines.length > 0 && (
          <select aria-label="Pipeline" value={pipelineId} onChange={(e) => choosePipeline(e.target.value)}>
            <option value={MAIN}>{MAIN_NAME}</option>
            {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <AssigneeFilter value={assigneeFilter} onChange={setAssigneeFilter} />
        <Segmented label="View" value={view} onChange={chooseView} choices={[{ key: 'board', label: 'Board', icon: 'board' }, { key: 'list', label: 'List', icon: 'list' }]} />
        <div className="cx-push">
          <Menu label={modes ? `Outreach: ${modes} on` : 'Outreach'} icon="bolt" title="What Raptor sends from the deal cards">
            <div className="head">Messages from the deal cards</div>
            <MenuItem icon="mail" side={MODE_LABEL[outreachMode]} onClick={() => setShowOutreach(true)}>Email</MenuItem>
            <MenuItem icon="whatsapp" side={MODE_LABEL[waMode]} onClick={() => setShowWaSettings(true)}>WhatsApp</MenuItem>
            <MenuItem icon="message" side={MODE_LABEL[smsMode]} onClick={() => setShowSmsSettings(true)}>SMS</MenuItem>
          </Menu>
          <Menu label="More" icon="more" iconOnly title="Import, export and set up">
            {view === 'board' && mayChange && <MenuItem icon="check" onClick={() => { setPicking((on) => !on); setPicked(new Set()); setBulkNote(''); }}>{picking ? 'Stop selecting' : 'Select deals'}</MenuItem>}
            <OwnerOnly><MenuItem icon="upload" onClick={() => setShowImport(true)}>Import</MenuItem></OwnerOnly>
            <MenuItem icon="history" onClick={() => setShowImportHistory(true)}>Import history</MenuItem>
            <ExportButton
              data={partial ? [] : exportRows}
              columns={[
                { key: 'title', label: 'Title' },
                { key: 'value', label: 'Value' },
                { key: 'stage', label: 'Stage' },
                { key: 'company', label: 'Company' },
                { key: 'contact', label: 'Contact' },
              ]}
              filename="deals"
            />
            <OwnerOnly permission="manage_pipeline"><hr /></OwnerOnly>
            <OwnerOnly permission="manage_pipeline"><MenuItem icon="settings" onClick={() => setShowStageManager(true)}>Edit stages</MenuItem></OwnerOnly>
            {hasPipelines && can('manage_pipeline') && <MenuItem icon="board" onClick={() => setShowPipelines(true)}>Pipelines</MenuItem>}
            {hasCurrencies && (isOwner || isAdmin) && <MenuItem icon="coins" onClick={() => setShowRates(true)}>Currencies</MenuItem>}
          </Menu>
          <OwnerOnly permission="create"><button type="button" className="cx-btn primary" onClick={() => setShowNewDeal(true)}><Icon name="plus" />New deal</button></OwnerOnly>
        </div>
      </div>

      <div className="cx-totals">
        <span><b>{formatCurrency(sum(openDeals))}</b> in {openDeals.length} open deal{openDeals.length === 1 ? '' : 's'}</span>
        {openDeals.length > 0 && <span title="Each open deal's value times its chance of closing"><b>{formatCurrency(Math.round(likely))}</b> weighted by chance</span>}
        {late > 0 && <Link className="cx-link" to="/crm/attention"><span className="late">{late} past the expected close date</span></Link>}
      </div>

      <LoadingMore count={partial} />
      {bulkNote && <div role="status" className="cx-note" style={{ color: 'var(--green)' }}>{bulkNote}</div>}
      {picking && picked.size === 0 && <div className="cx-note">Click deals to select them. <button type="button" className="cx-link" onClick={() => setPicking(false)}>Stop selecting</button></div>}
      {picked.size > 0 && bulkBar(shownDeals.filter((d: any) => picked.has(d.id)).map((d: any) => d.id), () => { setPicked(new Set()); setPicking(false); })}

      {view === 'list' ? (
        <ViewTable columns={columns} rows={boardDeals} storageKey={`deals:${session?.user?.id || 'anon'}`} rowKey={(d) => d.id} onRowClick={(d) => setActiveDeal(d)}
          emptyText={deals.length === 0 ? 'No deals yet.' : 'No deals match your search.'}
          bulk={mayChange ? (rows, clear) => bulkBar(rows.map((d) => d.id), clear) : undefined} />
      ) : (
        <div ref={boardRef} className="cx-board" style={{ height: boardHeight, marginBottom: -34 }}>
          {boardStages.map((stage) => {
            const stageDeals = boardDeals.filter((d: any) => d.stage === stage.key);
            const limit = columnLimit[stage.key] || COLUMN_STEP;
            const drop = {
              onDrop: (e: React.DragEvent) => handleDrop(e, stage.key),
              onDragOver: (e: React.DragEvent) => { e.preventDefault(); if (over !== stage.key) setOver(stage.key); },
              onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); },
            };
            if (folded.includes(stage.key)) {
              return (
                <section key={stage.key} className={`cx-col folded${over === stage.key ? ' over' : ''}`} aria-label={stage.label} {...drop}>
                  <button type="button" className="strip" title={`Open ${stage.label}`} onClick={() => fold(stage.key)}>{stage.label} <span>{stageDeals.length} · {formatCurrency(sum(stageDeals))}</span></button>
                </section>
              );
            }
            return (
              <section key={stage.key} className={`cx-col${over === stage.key ? ' over' : ''}`} aria-label={stage.label} {...drop}>
                <header>
                  <div>
                    <div className="name">{stage.label}<span>{stageDeals.length}</span></div>
                    <div className="sum">{formatCurrency(sum(stageDeals))}</div>
                  </div>
                  <button type="button" className="cx-btn plain icon small" title="Fold this stage away" aria-label={`Fold ${stage.label}`} onClick={() => fold(stage.key)}><Icon name="fold" size={15} /></button>
                </header>
                <div className="stack">
                  {stageDeals.length === 0 && <div className="none">{dragging ? 'Drop it here' : 'No deals here'}</div>}
                  {stageDeals.slice(0, limit).map((deal: any) => card(deal, stage))}
                  {stageDeals.length > limit && (
                    <button type="button" className="cx-btn small" onClick={() => setColumnLimit((old) => ({ ...old, [stage.key]: limit + COLUMN_STEP }))}>Show more ({stageDeals.length - limit} more)</button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Toast text={callError} onClose={() => setCallError(null)} />

      {activeCall && session?.access_token && (
        <LiveCallPanel
          accessToken={session.access_token}
          prospectCompany={activeCall.prospectCompany}
          contactPhone={activeCall.contactPhone}
          contactEmail={activeCall.contactEmail}
          onClose={() => setActiveCall(null)}
        />
      )}

      <OutreachSettingsModal open={showOutreach} onClose={() => setShowOutreach(false)} onSaved={fetchOutreach} />
      <SmsSettingsModal open={showSmsSettings} onClose={() => setShowSmsSettings(false)} onSaved={fetchSms} />
      <WhatsAppSettingsModal open={showWaSettings} onClose={() => setShowWaSettings(false)} onSaved={fetchWhatsApp} />

      <ImportWizardModal open={showImport} onClose={() => setShowImport(false)} onImported={fetchDeals} />
      <ImportHistoryModal open={showImportHistory} onClose={() => setShowImportHistory(false)} onChanged={fetchDeals} />

      <CurrencyRatesModal open={showRates} onClose={() => setShowRates(false)} onChanged={fetchDeals} />
      <PipelineStagesModal
        open={showStageManager}
        onClose={() => setShowStageManager(false)}
        stages={boardStages}
        pipelineId={pipelineId || undefined}
        dealCountByStage={boardStages.reduce((acc: Record<string, number>, s) => {
          acc[s.key] = deals.filter((d) => d.stage === s.key).length;
          return acc;
        }, {})}
        onChanged={async () => { await fetchStages(); await fetchDeals(); }}
      />

      <DealDetailModal deal={activeDeal} onClose={() => setActiveDeal(null)} onSaved={fetchDeals} />

      <NewDealModal open={showNewDeal} pipelineId={pipelineId} onClose={() => setShowNewDeal(false)} onCreated={fetchDeals} />
      <PipelinesModal open={showPipelines} pipelines={pipelines} onClose={() => setShowPipelines(false)}
        onChanged={async (select) => { await fetchStages(); if (select !== undefined) choosePipeline(select); }} />
    </div>
  );
}