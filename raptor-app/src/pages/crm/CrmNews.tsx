import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { isNotInstalled } from '../../lib/dbMissing';
import { useAuth } from '../../hooks/AuthContext';
import Icon from '../../components/crm/Icon';
import { Empty, Loading, Segmented } from '../../components/crm/ui';

// CRM > Good and bad news: what went well and what did not, side by side. The server finds it (websites-api raptor/good_bad.py); this only shows it.

interface News { id: string; tone: 'good' | 'bad'; kind: string; title: string; body: string; url: string; happened_at: string }
type Days = '7' | '30' | '90';
const PAGE = 300;

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function Side({ tone, rows }: { tone: 'good' | 'bad'; rows: News[] }) {
  const good = tone === 'good';
  return (
    <section className="ui-panel tight" style={{ flex: '1 1 320px', minWidth: 0 }}>
      <div className="ui-ph"><h3>{good ? 'Good news' : 'Bad news'} ({rows.length})</h3></div>
      {rows.length === 0 && <div className="ui-empty">{good ? 'Nothing yet in this period.' : 'Nothing bad in this period.'}</div>}
      {rows.map((n) => (
        <div key={n.id} className="ui-row">
          <span style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, flex: 'none', background: good ? 'var(--green, #16a34a)' : 'var(--red, #dc2626)' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="t">{n.title}</div>
            {n.body && <div className="d" style={{ overflowWrap: 'anywhere' }}>{n.body}</div>}
            <div className="d">{when(n.happened_at)}</div>
          </div>
          {n.url && n.url !== '/crm/news' && <Link className="ui-link" to={n.url}>Open</Link>}
        </div>
      ))}
    </section>
  );
}

export default function CrmNews() {
  const { user } = useAuth();
  const [days, setDays] = useState<Days>('30');
  const [rows, setRows] = useState<News[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [choice, setChoice] = useState<{ good: boolean; bad: boolean } | null>(null);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - Number(days) * 86400000).toISOString();
    const { data, error: failed } = await supabase.from('business_news').select('id, tone, kind, title, body, url, happened_at')
      .gte('happened_at', since).order('happened_at', { ascending: false }).limit(PAGE);
    if (failed) {
      if (isNotInstalled(failed)) setMissing(true); else setError(failed.message || 'Could not load the news.');
      return;
    }
    setError('');
    setRows((data || []) as News[]);
  }, [days]);
  useEffect(() => { load(); const timer = setInterval(load, 120000); return () => clearInterval(timer); }, [load]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    Promise.resolve(supabase.from('news_choices').select('good, bad').eq('user_id', userId).maybeSingle())
      .then(({ data, error: failed }) => { if (!failed) setChoice((data as any) || { good: true, bad: true }); }).catch(() => {});
  }, [userId]);

  async function choose(change: Partial<{ good: boolean; bad: boolean }>) {
    if (!choice || !userId) return;
    const before = choice;
    const next = { ...choice, ...change };
    setChoice(next);
    const { error: failed } = await supabase.from('news_choices').upsert({ user_id: userId, ...next });
    if (failed) { setChoice(before); setError('Your choice could not be saved. Try again.'); }
  }

  if (missing) return <Empty icon="bell" title="Good and bad news is not switched on yet">The database update 2027-01-09_a_good_bad_news.sql still has to be run.</Empty>;
  if (!rows && !error) return <Loading rows={5} what="news" />;
  const list = rows || [];
  return (
    <div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <Segmented<Days> value={days} onChange={setDays} label="Period" choices={[{ key: '7', label: '7 days' }, { key: '30', label: '30 days' }, { key: '90', label: '90 days' }]} />
        {choice && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
            <span style={{ color: 'var(--dim)' }}><Icon name="bell" size={14} /> Tell me about</span>
            <label><input type="checkbox" checked={choice.good} onChange={(e) => choose({ good: e.target.checked })} /> Good news</label>
            <label><input type="checkbox" checked={choice.bad} onChange={(e) => choose({ bad: e.target.checked })} /> Bad news</label>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' }}>
        <Side tone="good" rows={list.filter((n) => n.tone === 'good')} />
        <Side tone="bad" rows={list.filter((n) => n.tone === 'bad')} />
      </div>
      {list.length === PAGE && <p style={{ color: 'var(--dim)' }}>The newest {PAGE} are shown.</p>}
      <p style={{ color: 'var(--dim)', marginTop: '1rem' }}>Raptor compares your followers, views and visits with your own usual week, and watches payments, reviews, comments, customers, deals and tickets. Small changes are left out.</p>
    </div>
  );
}
