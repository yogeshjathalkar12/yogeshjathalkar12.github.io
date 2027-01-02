import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import Modal, { fieldLabelStyle, fieldInputStyle } from './Modal';
import Icon from './Icon';
import { RecordTabs } from './ui';
import { formatCurrency } from '../../lib/crmHelpers';
import { pipelineOf, stagesOf } from '../../lib/pipelines';
import { useOrg } from '../../hooks/OrgContext';
import { findOrCreateContact } from '../../lib/crmContacts';
import { type PipelineStage, loadPipelineStages, stageByKey } from '../../lib/pipelineStages';
import CustomFieldsSection from './CustomFieldsSection';
import AttachmentsSection from './AttachmentsSection';
import OwnerOnly from '../OwnerOnly';
import AssigneeSelect from './AssigneeSelect';
import RecordHistory from './RecordHistory';
import TasksSection from './TasksSection';
import ActivityTimeline from './ActivityTimeline';
import { selectAll } from '../../lib/selectAll';
import { activeCurrencyCode } from '../../lib/currency';
import ForecastFields from './ForecastFields';
import { useColumn } from '../../hooks/useColumn';
import { dealProbability, forecastValues, stageProbability } from '../../lib/forecast';
import { moveToBin } from '../../lib/bulk';
import StageOptions from './StageOptions';
import TagsEditor from './TagsEditor';
import DealMoneyFields from './DealMoneyFields';
import { dealMoneyRow, moneyOf, moneyProblem, ownMoney } from '../../lib/fx';
import DealCompetitionFields, { competitionOf, competitionRow } from './DealCompetitionFields';
import DealSurvey from './DealSurvey';
import { Link } from 'react-router-dom';
import { DesktopRecordTools, reportDealOutcome } from '../../lib/desktop';
import PhoneCallButton from './PhoneCallButton';

interface DealDetailModalProps {
  deal: any | null;
  onClose: () => void;
  onSaved: () => void;
}

/** What the boxes of the window hold when nothing has been changed, in the order of `boxes` below. */
const savedBoxes = (deal: any) => [String(deal.value ?? 0), deal.stage, deal.campaign_id || '', deal.expected_close || '', deal.probability === null || deal.probability === undefined ? '' : String(deal.probability), deal.contact_id || '', '', moneyOf(deal), competitionOf(deal)];

export default function DealDetailModal({ deal, onClose, onSaved }: DealDetailModalProps) {
  const { can } = useOrg();
  const [value, setValue] = useState('0');
  const [stage, setStage] = useState('');
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [campaignId, setCampaignId] = useState('');
  const hasBin = useColumn('deals', 'deleted_at');
  const [closeDate, setCloseDate] = useState('');
  const [probability, setProbability] = useState('');
  const forecast = useColumn('deals', 'expected_close');
  const quotes = useColumn('quotes', 'id');
  const currencies = useColumn('deals', 'currency');
  const [money, setMoney] = useState(ownMoney);
  const competitionColumns = useColumn('deals', 'competitors');
  const [competition, setCompetition] = useState(() => competitionOf({}));
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [contactId, setContactId] = useState('');
  const [addingContact, setAddingContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boxes = () => [value, stage, campaignId, closeDate, probability, contactId, addingContact ? newContactName + newContactEmail : '', money, competition];
  const loadedFrom = useRef<any>(null);
  useEffect(() => {
    // the record is read again while its window is open (a new owner or tag, a colleague's change): what is being typed stays
    const before = loadedFrom.current;
    loadedFrom.current = deal;
    if (deal && before?.id === deal.id && JSON.stringify(boxes()) !== JSON.stringify(savedBoxes(before))) return;
    if (deal) {
      setValue(String(deal.value ?? 0));
      setMoney(moneyOf(deal));
      setCompetition(competitionOf(deal));
      setStage(deal.stage);
      setCampaignId(deal.campaign_id || '');
      setCloseDate(deal.expected_close || '');
      setProbability(deal.probability === null || deal.probability === undefined ? '' : String(deal.probability));
      setContactId(deal.contact_id || '');
      setAddingContact(false);
      setNewContactName('');
      setNewContactEmail('');
      setError(null);
      fetchCampaigns();
      fetchContacts();
      loadPipelineStages().then(setStages).catch((err) => console.error('Failed to load pipeline stages:', err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal]);

  async function fetchCampaigns() {
    try {
      const { data, error } = await supabase.from('campaigns').select('id, name').order('created_at', { ascending: false });
      if (error) throw error;
      setCampaigns(data || []);
    } catch (error) {
      console.error('Failed to load campaigns:', error);
    }
  }

  async function fetchContacts() {
    try {
      const { data, error } = await selectAll(() => supabase.from('contacts').select('id, name').order('name', { ascending: true }));
      if (error) throw error;
      setContacts(data || []);
    } catch (error) {
      console.error('Failed to load contacts:', error);
    }
  }

  if (!deal) return null;

  async function handleSave() {
    const wrong = currencies ? moneyProblem(money) : null;
    if (wrong) { setError(wrong); return; }
    setSaving(true);
    setError(null);
    try {
      let finalContactId: string | null = contactId || null;

      // Only touches the shared resolver if the user actually typed a new
      // person here — this is what makes "add a contact mid-deal" land in
      // `contacts` instead of only ever living on this one deal row.
      if (addingContact && newContactName.trim()) {
        const { contact } = await findOrCreateContact({
          name: newContactName,
          email: newContactEmail,
          companyId: deal.company_id || null,
          status: 'active',
        });
        finalContactId = contact.id;
      }

      const payload: any = {
        ...(currencies ? dealMoneyRow(money, value) : { value: Number(value) || 0 }),
        stage,
        campaign_id: campaignId || null,
        contact_id: finalContactId,
        updated_at: new Date().toISOString(),
        ...(forecast ? forecastValues(closeDate, probability) : {}),
      };
      const stageType = stageByKey(stages, stage)?.type;
      if (competitionColumns) Object.assign(payload, competitionRow(competition, stageType));
      if (stageType === 'won' || stageType === 'lost') payload.closed_at = new Date().toISOString();
      const { error: updateErr } = await supabase.from('deals').update(payload).eq('id', deal.id);
      if (updateErr) throw updateErr;
      if (stage !== deal.stage) reportDealOutcome(deal, stageType);
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Failed to update deal:', err);
      setError(err.message || 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirm(hasBin ? 'Delete this deal? It stays in the recycle bin for 30 days.' : 'Delete this deal? This cannot be undone.')) return;
    setSaving(true);
    setError(null);
    try {
      if (await moveToBin(supabase, 'deals', [deal.id])) { onSaved(); onClose(); return; }
      const { error: deleteErr } = await supabase.from('deals').delete().eq('id', deal.id);
      if (deleteErr) throw deleteErr;
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Failed to delete deal:', err);
      setError(err.message || 'Could not delete the deal.');
    } finally {
      setSaving(false);
    }
  }

  const currentStage = stageByKey(stages, stage);
  const path = stagesOf(stages, currentStage ? pipelineOf(currentStage) : '');
  const at = path.findIndex((s) => s.key === stage);
  const savedType = stageByKey(stages, deal.stage)?.type || '';
  const chance = dealProbability(deal, stages);
  const ended = savedType === 'won' || savedType === 'lost';
  const closes = deal.expected_close ? new Date(`${deal.expected_close}T00:00:00`) : null;
  const late = !ended && !!deal.expected_close && deal.expected_close < new Date().toISOString().slice(0, 10);
  const changed = JSON.stringify(boxes()) !== JSON.stringify(savedBoxes(deal));
  // leaving with changes that were not saved asks first
  const leave = () => { if (!changed || saving || confirm('Close without saving your changes?')) onClose(); };

  return (
    <Modal open={!!deal} onClose={leave} title={deal.title} width={940} side footer={(
      <>
        <span className="note" role="status">{error ? <span className="late">{error}</span> : changed ? 'You have unsaved changes' : ''}</span>
        <OwnerOnly permission="delete"><button type="button" className="cx-btn plain danger" onClick={handleDelete} disabled={saving}><Icon name="trash" />Delete</button></OwnerOnly>
        <OwnerOnly permission="edit"><button type="button" className="cx-btn primary" onClick={handleSave} disabled={saving || !changed}>{saving ? 'Saving…' : 'Save changes'}</button></OwnerOnly>
      </>
    )}>
      <div className="cx-rec-head">
        <h2>{deal.title}</h2>
        <div className="sub">{[deal.companies?.name, deal.contacts?.name || 'No contact yet'].filter(Boolean).join(' · ')}</div>
        <div className="cx-facts">
          <div><div className="l">Value</div><div className="v big">{formatCurrency(deal.value)}</div></div>
          {!ended && <div><div className="l">Chance of closing</div><div className="v big">{chance}%</div></div>}
          {forecast && !ended && <div><div className="l">Expected close</div><div className={`v big${late ? ' late' : ''}`}>{closes ? closes.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not set'}</div></div>}
          {ended && deal.closed_at && <div><div className="l">{savedType === 'won' ? 'Won on' : 'Lost on'}</div><div className="v big">{new Date(deal.closed_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div>}
        </div>
        <div className="acts">
          {deal.contact_id && <PhoneCallButton contactId={deal.contact_id} hasPhone={deal.contacts?.phone === undefined ? true : !!deal.contacts.phone} style={{ fontSize: '0.82rem', padding: '0.42rem 0.8rem' }} />}
          {quotes && <Link className="cx-btn" to={`/crm/quotes?deal=${deal.id}`} onClick={onClose}><Icon name="file" />Make a quote</Link>}
        </div>
      </div>

      {path.length > 0 && (
        <div className="cx-path" role="group" aria-label="Stage">
          {path.map((s, i) => {
            const passed = currentStage?.type === 'open' ? i < at : currentStage?.type === 'won' && s.type === 'open';
            return <button key={s.key} type="button" title={s.key === stage ? s.label : `Move to ${s.label}`} aria-pressed={s.key === stage} disabled={!can('edit')} className={`${s.key === stage ? `now ${s.type}` : passed ? 'past' : ''}`} onClick={() => setStage(s.key)}>{s.label}</button>;
          })}
        </div>
      )}

      <div className="cx-rec">
        <aside>
          <h4>Details</h4>
          {currencies ? <DealMoneyFields money={money} onMoney={setMoney} value={value} onValue={setValue} /> : (
            <>
              <label style={fieldLabelStyle}>Value ({activeCurrencyCode()})</label>
              <input style={fieldInputStyle} type="number" min="0" value={value} onChange={(e) => setValue(e.target.value)} />
            </>
          )}

          <label style={fieldLabelStyle}>Stage</label>
          <select style={fieldInputStyle} value={stage} onChange={(e) => setStage(e.target.value)}>
            <StageOptions stages={stages} />
          </select>

          {competitionColumns && <DealCompetitionFields value={competition} onChange={setCompetition} stageType={currentStage?.type} />}
          {forecast && <ForecastFields closeDate={closeDate} probability={probability} stageChance={stageProbability(currentStage || undefined, stages)} onCloseDate={setCloseDate} onProbability={setProbability} />}

          <label style={fieldLabelStyle}>Contact</label>
          {!addingContact ? (
            <>
              <select style={{ ...fieldInputStyle, marginBottom: '0.4rem' }} value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">No contact</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <div style={{ marginBottom: '0.9rem' }}><button type="button" className="cx-link" onClick={() => { setAddingContact(true); setContactId(''); }}>Add a new contact</button></div>
            </>
          ) : (
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.9rem', marginBottom: '1.1rem' }}>
              <label style={fieldLabelStyle}>Name</label>
              <input style={fieldInputStyle} value={newContactName} onChange={(e) => setNewContactName(e.target.value)} placeholder="e.g. Jane Doe" />
              <label style={fieldLabelStyle}>Email</label>
              <input style={{ ...fieldInputStyle, marginBottom: '0.6rem' }} value={newContactEmail} onChange={(e) => setNewContactEmail(e.target.value)} placeholder="jane@acme.com" />
              <p className="cx-note">If this person already exists (matched by email or name), they are linked instead of added twice.</p>
              <button type="button" className="cx-btn small" onClick={() => { setAddingContact(false); setContactId(deal.contact_id || ''); }}>Cancel</button>
            </div>
          )}

          <label style={fieldLabelStyle}>Sales target</label>
          <select style={fieldInputStyle} value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
            <option value="">No sales target</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <AssigneeSelect table="deals" recordId={deal.id} value={deal.assignee_id ?? null} onChanged={onSaved} />
          <TagsEditor table="deals" recordId={deal.id} tags={deal.tags} onChanged={onSaved} />
          <CustomFieldsSection entityType="deal" entity={deal} onChanged={onSaved} />
        </aside>
        <div className="side">
          <RecordTabs tabs={[
            { key: 'activity', label: 'Activity', content: (
              <>
                {ended && <DealSurvey dealId={deal.id} contactId={deal.contact_id} />}
                <ActivityTimeline dealId={deal.id} contactId={deal.contact_id} />
                <DesktopRecordTools kind="deal" record={deal} onChanged={onSaved} />
              </>
            ) },
            { key: 'tasks', label: 'Tasks', content: <TasksSection dealId={deal.id} /> },
            { key: 'files', label: 'Files', content: <AttachmentsSection entityType="deal" entityId={deal.id} /> },
            { key: 'history', label: 'Changes', content: <RecordHistory table="deals" recordId={deal.id} refreshKey={[deal.updated_at, deal.assignee_id, deal.stage, deal.value, deal.title].join('|')} /> },
          ]} />
        </div>
      </div>
    </Modal>
  );
}
