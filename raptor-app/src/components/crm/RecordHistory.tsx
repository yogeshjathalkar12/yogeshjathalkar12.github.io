import { useEffect, useMemo, useState } from 'react';
import { type HistoryEntry, type HistoryTable, loadRecordHistory, shortName } from '../../lib/team';
import { useMemberLabels } from '../../hooks/useDirectory';
import { loadPipelineStages } from '../../lib/pipelineStages';
import { formatCurrency, relativeTime } from '../../lib/crmHelpers';
import { Avatar, Empty, Loading } from './ui';

const FIELD_LABELS: Record<string, string> = {
  name: 'Name', email: 'Email', phone: 'Phone', status: 'Status', lead_score: 'Lead score', title: 'Title',
  value: 'Value', stage: 'Stage', assignee_id: 'Assigned to', linkedin_url: 'LinkedIn', website_url: 'Website',
  closed_at: 'Closed', meeting_at: 'Meeting', deleted_at: 'Deleted', deleted_by: 'Deleted by', expected_close: 'Expected close date', currency: 'Currency', amount: 'Amount in that currency', fx_rate: 'Exchange rate', probability: 'Chance of closing', first_name: 'First name', last_name: 'Last name',
  company_id: 'Company', contact_id: 'Contact', campaign_id: 'Sales target', custom_fields: 'Custom fields', assigned_to: 'Assigned to (note)',
};
const ID_FIELDS = new Set(['company_id', 'contact_id', 'campaign_id']);
const SHOWN_AT_FIRST = 12;

interface RecordHistoryProps {
  table: HistoryTable;
  recordId: string;
  /** Bump to reload after the parent saved something. */
  refreshKey?: unknown;
}

// Who did what to this record, newest first. The database only returns
// history for records the signed-in person can see (owners and "see
// everyone's records" can also read the history of records since deleted).
export default function RecordHistory({ table, recordId, refreshKey }: RecordHistoryProps) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [stageLabels, setStageLabels] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setError(null);
    loadRecordHistory(table, recordId)
      .then((rows) => { if (!cancelled) setEntries(rows); })
      .catch((e) => { if (!cancelled) setError(e.message || 'Could not load the history.'); });
    if (table === 'deals') {
      loadPipelineStages().then((st) => { if (!cancelled) setStageLabels(Object.fromEntries(st.map((s) => [s.key, s.label]))); }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [table, recordId, refreshKey]);

  const labelIds = useMemo(() => {
    const ids: Array<string | null> = [];
    (entries || []).forEach((e) => {
      ids.push(e.actor_id);
      const a = e.changes?.assignee_id;
      if (a) { ids.push(a.from as string | null, a.to as string | null); }
    });
    return ids;
  }, [entries]);
  const people = useMemberLabels(labelIds);

  const who = (id: string | null) => (id ? shortName(people[id]) : 'The system');
  const show = (field: string, v: unknown): string => {
    if (v === null || v === undefined || v === '') return '—';
    if (field === 'assignee_id') return v ? shortName(people[v as string]) : 'Unassigned';
    if (field === 'stage') return stageLabels[v as string] || String(v);
    if (field === 'value') return formatCurrency(Number(v));
    if (field === 'closed_at' || field === 'meeting_at') return new Date(v as string).toLocaleDateString();
    return String(v);
  };

  if (error) return <div className="cx-error">{error}</div>;
  if (entries === null) return <Loading rows={3} what="changes" />;
  if (entries.length === 0) return <Empty icon="history" title="No changes recorded">Who changed what on this record shows here.</Empty>;

  const visible = showAll ? entries : entries.slice(0, SHOWN_AT_FIRST);

  return (
    <div>
      <div className="cx-time">
        {visible.map((e) => (
          <div key={e.id} className="cx-ev">
            <Avatar name={e.actor_id ? shortName(people[e.actor_id]) : 'R'} size={29} />
            <div className="main">
              <div><b style={{ fontWeight: 600 }}>{who(e.actor_id)}</b> {e.action === 'create' ? 'created this' : e.action === 'delete' ? 'deleted this' : 'changed'}</div>
              {e.action === 'update' && Object.entries(e.changes || {}).map(([field, ch]) => (
                <div key={field}>
                  {FIELD_LABELS[field] || field}
                  {ID_FIELDS.has(field) || field === 'custom_fields' ? ' updated' : <>: <span style={{ color: 'var(--dim)' }}>{show(field, ch.from)}</span> to {show(field, ch.to)}</>}
                </div>
              ))}
              <div className="m">{relativeTime(e.created_at)}</div>
            </div>
          </div>
        ))}
      </div>
      {entries.length > SHOWN_AT_FIRST && <button type="button" className="cx-link" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Show less' : `Show all ${entries.length}`}</button>}
    </div>
  );
}
