import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/AuthContext';
import { useCredits } from '../hooks/CreditsContext';
import { TOOLS } from '../tools/registry';
import { supabase } from '../lib/supabaseClient';
import { selectAll } from '../lib/selectAll';
import { formatCurrency } from '../lib/crmHelpers';
import { type PipelineStage, loadPipelineStages, stageByKey } from '../lib/pipelineStages';
import { type HomeDeal, STUCK_DAYS, pipelineSnapshot, stuckDeals, todayLabel } from '../lib/homeData';
import MyAccessCard from '../components/team/MyAccessCard';
import MyTasksCard from '../components/MyTasksCard';
import TrainingCard from '../components/TrainingCard';
import { hasFeature } from '../lib/plans';

// Home: what needs you, then the pipeline, then the tools. Every figure is counted from the saved deals and tasks.
export default function DashboardHome() {
  const { user } = useAuth();
  const { credits, totalCredits, plan } = useCredits();
  const displayName = (user?.user_metadata?.full_name || user?.email || 'User').split(' ')[0];

  const [deals, setDeals] = useState<HomeDeal[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function load() {
      if (!user) return;
      try {
        let stageRows: PipelineStage[] = [];
        try { stageRows = await loadPipelineStages(); } catch { /* the plain won / lost words are used instead */ }
        setStages(stageRows);
        // every deal (the database answers 1,000 rows at a time, selectAll asks for the rest)
        const { data, error } = await selectAll(() => supabase.from('deals').select('id, title, value, stage, created_at, updated_at, companies ( name )'));
        if (error) throw error;
        setDeals((data || []) as unknown as HomeDeal[]);
        setFailed(false);
      } catch (error) {
        console.error('Error fetching pipeline:', error);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user]);

  const snap = useMemo(() => pipelineSnapshot(deals, stages), [deals, stages]);
  const quiet = useMemo(() => stuckDeals(deals, stages), [deals, stages]);
  const recent = useMemo(() => [...deals].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 6), [deals]);

  const ago = (iso?: string) => {
    if (!iso) return '—';
    const hours = Math.abs(Date.now() - new Date(iso).getTime()) / 36e5;
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${Math.floor(hours)} h ago`;
    return `${Math.floor(hours / 24)} d ago`;
  };

  return (
    <div style={{ maxWidth: 1180 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <h1 className="ui-title">Today</h1>
        <span style={{ fontSize: '0.85rem', color: 'var(--dim)' }}>{todayLabel()}</span>
      </div>
      <p className="ui-sub">Welcome back, {displayName}.{credits !== null && credits !== undefined ? ` ${credits} of ${totalCredits} credits left.` : ''}</p>

      <div className="ui-cols">
        <div className="ui-col">
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Needs you</h3></div>
            {loading ? <div className="ui-empty">Loading…</div> : failed ? <div className="ui-empty">Could not load your deals right now.</div> : quiet.length === 0 ? (
              <div className="ui-empty"><strong style={{ color: 'var(--white)' }}>All clear.</strong> Nothing is waiting for you right now.</div>
            ) : (
              <div className="ui-row">
                <span className="ui-bar warn" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="t">{quiet.length === 1 ? `1 open deal untouched for ${quiet[0].days} days: ${quiet[0].title}` : `${quiet.length} open deals untouched for ${STUCK_DAYS} days or more`}</div>
                  {quiet.length > 1 && <div className="d">Longest quiet: {quiet.slice(0, 3).map((d) => `${d.title} (${d.days} days)`).join(', ')}</div>}
                </div>
                <Link className="ui-link" to="/crm/attention">Open</Link>
              </div>
            )}
          </section>

          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Pipeline</h3><Link className="ui-link" to="/crm/pipeline">Open deals</Link></div>
            {loading ? <div className="ui-empty">Loading…</div> : snap.total === 0 ? (
              <div className="ui-empty">No deals yet. <Link className="ui-link" to="/crm/pipeline">Add the first one</Link></div>
            ) : (
              <>
                <div className="ui-figs">
                  <div><div className="n">{snap.open}</div><div className="l">open deals</div></div>
                  <div><div className="n">{formatCurrency(snap.openValue)}</div><div className="l">in open deals</div></div>
                  <div><div className="n">{snap.wonCount}</div><div className="l">won this month{snap.wonCount ? ` (${formatCurrency(snap.wonValue)})` : ''}</div></div>
                </div>
                {snap.stages.map((st) => (
                  <div key={st.key} className="ui-stage">
                    <span style={{ color: 'var(--white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={st.label}>{st.label}</span>
                    <div className="ui-track"><div className="ui-fill" style={{ width: `${snap.open ? Math.max(st.count ? 3 : 0, Math.round((st.count / snap.open) * 100)) : 0}%` }} /></div>
                    <span style={{ color: 'var(--dim)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{st.count} · {formatCurrency(st.value)}</span>
                  </div>
                ))}
              </>
            )}
          </section>

          {recent.length > 0 && (
            <section className="ui-panel tight">
              <div className="ui-ph"><h3>Recently touched</h3></div>
              {recent.map((d) => (
                <div key={d.id} className="ui-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="t">{d.title}</div>
                    <div className="d">{[d.companies?.name, stageByKey(stages, d.stage)?.label || d.stage].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--white)' }}>{formatCurrency(Number(d.value) || 0)}</span>
                  <span style={{ fontSize: '0.84rem', color: 'var(--dim)', whiteSpace: 'nowrap', minWidth: 62, textAlign: 'right' }}>{ago(d.updated_at)}</span>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="ui-col">
          <TrainingCard outreach={hasFeature(plan, 'automation')} />
          <MyTasksCard />
          <MyAccessCard />
          <section className="ui-panel tight">
            <div className="ui-ph"><h3>Tools</h3></div>
            {TOOLS.map((tool) => (
              <Link key={tool.slug} to={tool.route} className="ui-row" style={{ textDecoration: 'none' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="t">{tool.navLabel}</div>
                  <div className="d">{tool.costLabel}</div>
                </div>
              </Link>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
