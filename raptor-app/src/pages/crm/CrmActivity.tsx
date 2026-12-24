import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import Icon, { kindIcon, kindName } from '../../components/crm/Icon';
import { Empty, Loading, SearchBox, Segmented } from '../../components/crm/ui';
import LogActivity from '../../components/crm/LogActivity';
import OwnerOnly from '../../components/OwnerOnly';

const TYPE_FILTERS = ['all', 'note', 'email', 'call', 'meeting', 'whatsapp'];

export default function CrmActivity() {
  const [interactions, setInteractions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [logging, setLogging] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAll();

    const channel = supabase
      .channel('crm-activity-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interactions' }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAll() {
    try {
      const { data, error } = await supabase
        .from('interactions')
        .select('*, contacts(id, name, companies(id, name))')
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      setInteractions(data || []);
    } catch (error) {
      console.error('Failed to load activity:', error);
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Remove this entry from the timeline? This cannot be undone.')) return;
    setError('');
    const { data, error: failed } = await supabase.from('interactions').delete().eq('id', id).select('id');
    if (failed || !data?.length) setError(failed?.message || 'You may not remove this entry.');
    else fetchAll();
  }

  const q = search.trim().toLowerCase();
  const filtered = interactions.filter((i) => {
    if (typeFilter !== 'all' && i.type !== typeFilter) return false;
    if (!q) return true;
    return (
      (i.content || '').toLowerCase().includes(q) ||
      (i.contacts?.name || '').toLowerCase().includes(q) ||
      (i.contacts?.companies?.name || '').toLowerCase().includes(q)
    );
  });

  if (loading) return <Loading rows={6} what="activity" />;

  const dayName = (at: string) => {
    const d = new Date(at); d.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const ago = Math.round((today.getTime() - d.getTime()) / 86400000);
    return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
  };

  return (
    <div>
      <div className="crm-bar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search activity, contacts, companies…" />
        <Segmented label="Kind of activity" value={typeFilter} onChange={setTypeFilter} choices={TYPE_FILTERS.map((t) => ({ key: t, label: t === 'all' ? 'All' : kindName(t) }))} />
        <div className="cx-push"><OwnerOnly permission="create"><button type="button" className="cx-btn primary" onClick={() => setLogging(!logging)}><Icon name="plus" />Log activity</button></OwnerOnly></div>
      </div>

      {logging && <LogActivity onLogged={fetchAll} onClose={() => setLogging(false)} />}
      {error && <div role="alert" className="cx-error">{error}</div>}

      <section className="ui-panel tight">
        {filtered.length === 0 ? (
          interactions.length === 0 ? <Empty icon="history" title="Nothing recorded yet">Notes, calls, emails and messages with your contacts show here.</Empty> : <Empty icon="search" title="Nothing matches">Try another word or kind of activity.</Empty>
        ) : (
          <div className="cx-time">
            {filtered.map((i, n) => {
              const day = dayName(i.created_at);
              const last = n === filtered.length - 1 || dayName(filtered[n + 1].created_at) !== day;
              return (
                <Fragment key={i.id}>
                  {(n === 0 || dayName(filtered[n - 1].created_at) !== day) && <div className="day">{day}</div>}
                  <div className={`cx-ev${last ? ' end' : ''}`}>
                    <span className="cx-dot"><Icon name={kindIcon(i.type)} size={15} /></span>
                    <div className="main">
                      <div className="m">{i.contacts?.id ? <Link to={`/crm/contacts?open=${i.contacts.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><b>{i.contacts.name}</b></Link> : <b>No contact</b>}{i.contacts?.companies?.name ? ` · ${i.contacts.companies.name}` : ''} · {kindName(i.type)} · {new Date(i.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</div>
                      <div className="x" dir="auto">{i.content}</div>
                    </div>
                    <OwnerOnly permission="delete"><button type="button" className="cx-btn plain icon small" aria-label="Remove this entry" title="Remove" onClick={() => remove(i.id)}><Icon name="trash" size={15} /></button></OwnerOnly>
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
