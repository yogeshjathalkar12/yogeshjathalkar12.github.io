import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { isNotInstalled } from '../../lib/dbMissing';
import { useMemberLabels } from '../../hooks/useDirectory';
import { useOrg } from '../../hooks/OrgContext';
import { shortName } from '../../lib/team';
import { Empty, Loading } from '../../components/crm/ui';
import Icon, { type IconName } from '../../components/crm/Icon';
import { TABLE_PAGE } from '../../lib/paging';

// CRM > Recycle bin (db/migrations/2026-11-28_e_trash.sql): deleted contacts, companies and deals, for 30 days.

interface Item { kind: 'contacts' | 'companies' | 'deals'; id: string; label: string; detail: string; deleted_at: string; deleted_by: string | null }

const KIND = { contacts: 'Contact', companies: 'Company', deals: 'Deal' } as const;
const ICON: Record<Item['kind'], IconName> = { contacts: 'user', companies: 'building', deals: 'board' };

export const daysLeft = (deletedAt: string, now = Date.now()) => Math.max(0, Math.ceil(30 - (now - Date.parse(deletedAt)) / 86_400_000));

export default function CrmTrash() {
  const { can } = useOrg();
  const [items, setItems] = useState<Item[] | null>(null);
  const [state, setState] = useState<'ok' | 'missing'>('ok');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [limit, setLimit] = useState(TABLE_PAGE);
  const labels = useMemberLabels((items || []).map((i) => i.deleted_by));

  async function load() {
    const { data, error: failed } = await supabase.rpc('crm_trash_list');
    if (failed) {
      if (isNotInstalled(failed)) setState('missing'); else setError(failed.message);
      setItems([]);
      return;
    }
    setItems((data || []) as Item[]);
  }
  useEffect(() => { load(); }, []);

  async function act(item: Item, forever: boolean) {
    if (forever && !window.confirm(`Delete "${item.label}" for good? This cannot be undone.`)) return;
    setBusy(item.id);
    setError('');
    const { data, error: failed } = await supabase.rpc(forever ? 'crm_trash_delete_forever' : 'crm_restore', { p_table: item.kind, p_ids: [item.id] });
    setBusy('');
    if (failed) setError(failed.message);
    else if (!Number(data)) setError(`"${item.label}" could not be ${forever ? 'deleted' : 'brought back'}.`);
    else setMessage(forever ? `"${item.label}" was deleted for good.` : `"${item.label}" is back.`);
    load();
  }

  if (!can('delete')) return <p className="cx-note">The recycle bin is for people who may delete records.</p>;
  if (state === 'missing') return <div className="cx-panel cx-lead">The recycle bin needs a database update first: run <b>2026-11-28_e_trash.sql</b> in Supabase.</div>;
  if (!items) return <Loading what="the recycle bin" />;

  return (
    <div>
      <p className="cx-note">Deleted contacts, companies and deals stay here for 30 days. Bringing one back restores it with its notes, tasks and files.</p>
      {message && <p role="status" className="cx-note" style={{ color: 'var(--green)' }}>{message}</p>}
      {error && <div role="alert" className="cx-error">{error}</div>}
      <div className="cx-list">
        {items.length === 0 && <Empty icon="trash" title="The bin is empty" />}
        {items.slice(0, limit).map((i) => {
          const left = daysLeft(i.deleted_at);
          return (
            <div key={i.id} className="cx-task" style={{ flexWrap: 'wrap' }}>
              <span className="cx-dot"><Icon name={ICON[i.kind]} size={15} /></span>
              <div className="main" style={{ cursor: 'default', minWidth: 180 }}><div className="t">{i.label}</div><div className="d">{KIND[i.kind]}{i.detail ? ` · ${i.detail}` : ''} · deleted {new Date(i.deleted_at).toLocaleDateString()}{i.deleted_by ? ` by ${shortName(labels[i.deleted_by])}` : ''}</div></div>
              <span className={`due${left <= 5 ? ' soon' : ''}`}>{left} day{left === 1 ? '' : 's'} left</span>
              <button type="button" className="cx-btn small" disabled={busy === i.id} onClick={() => act(i, false)}>Bring back</button>
              <button type="button" className="cx-btn small plain danger" disabled={busy === i.id} onClick={() => act(i, true)}>Delete for good</button>
            </div>
          );
        })}
      </div>
      {items.length > limit && <button type="button" className="cx-btn" onClick={() => setLimit(limit + TABLE_PAGE)}>Show more ({items.length - limit} more)</button>}
    </div>
  );
}
