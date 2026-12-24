import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { formatCurrency } from '../../lib/crmHelpers';
import ExportButton from '../../components/crm/ExportButton';
import { type PipelineStage, loadPipelineStages } from '../../lib/pipelineStages';
import { Empty, Loading } from '../../components/crm/ui';
import { selectAll } from '../../lib/selectAll';
import { averageDaysToClose, salesVelocity as velocityOf } from '../../lib/salesVelocity';
import { DesktopOutreachNumbers } from '../../lib/desktop';

const STATUS_ORDER = ['hot', 'active', 'new', 'cold'];
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function CrmAnalytics() {
  const [deals, setDeals] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAnalyticsData();
  }, []);

  async function fetchAnalyticsData() {
    try {
      setLoading(true);
      setErrorMsg(null);

      // Query deals and contacts with graceful fallback on missing tables
      const [dealsRes, contactsRes, stageRows] = await Promise.all([
        selectAll(() => supabase.from('deals').select('*')),
        selectAll(() => supabase.from('contacts').select('*')),
        loadPipelineStages(),
      ]);

      if (dealsRes.error && dealsRes.error.code !== 'PGRST116') {
        console.warn('Deals table issue:', dealsRes.error.message);
      }
      if (contactsRes.error && contactsRes.error.code !== 'PGRST116') {
        console.warn('Contacts table issue:', contactsRes.error.message);
      }

      setDeals(dealsRes.data || []);
      setContacts(contactsRes.data || []);
      setStages(stageRows);
    } catch (err: any) {
      console.error('Failed to load analytics:', err);
      setErrorMsg(err?.message || 'Failed to fetch analytics data.');
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <Loading what="analytics" />;

  const safeDeals = Array.isArray(deals) ? deals : [];
  const safeContacts = Array.isArray(contacts) ? contacts : [];

  const typeByKey: Record<string, string> = Object.fromEntries(stages.map((s) => [s.key, s.type]));
  const wonDeals = safeDeals.filter((d) => d && typeByKey[d.stage] === 'won');
  const closedDeals = safeDeals.filter((d) => d && (typeByKey[d.stage] === 'won' || typeByKey[d.stage] === 'lost'));

  const conversionRate =
    closedDeals.length > 0 ? Math.round((wonDeals.length / closedDeals.length) * 100) : 0;

  const totalWonValue = wonDeals.reduce((sum, d) => sum + (Number(d?.value) || 0), 0);
  const avgDealSize = wonDeals.length > 0 ? totalWonValue / wonDeals.length : 0;

  const avgDaysToClose = averageDaysToClose(wonDeals);      // from the won deals' own dates; null when none has both
  const activeDealsCount = safeDeals.filter((d) => d && typeByKey[d.stage] === 'open').length;
  const salesVelocity = velocityOf(activeDealsCount, avgDealSize, conversionRate, avgDaysToClose);

  const stageDataMap: Record<string, { name: string; count: number; value: number }> = Object.fromEntries(
    stages.map((s) => [s.key, { name: s.label, count: 0, value: 0 }])
  );

  safeDeals.forEach((d) => {
    if (!d || !d.stage || !(d.stage in stageDataMap)) return;
    stageDataMap[d.stage].count += 1;
    stageDataMap[d.stage].value += Number(d.value) || 0;
  });

  const pipelineChartData = Object.values(stageDataMap);

  const statusDataMap: Record<string, number> = {};
  safeContacts.forEach((c) => {
    if (!c) return;
    const st = (c.status || 'cold').toString();
    statusDataMap[st] = (statusDataMap[st] || 0) + 1;
  });

  const statusRows = Object.entries(statusDataMap).sort(([a], [b]) => (STATUS_ORDER.indexOf(a) + 9) % 9 - (STATUS_ORDER.indexOf(b) + 9) % 9);
  const biggestStage = Math.max(1, ...pipelineChartData.map((d) => d.value));
  const biggestStatus = Math.max(1, ...statusRows.map(([, n]) => n));

  const exportSummary = [
    { Metric: 'Conversion Rate', Value: `${conversionRate}%` },
    { Metric: 'Average Deal Size', Value: formatCurrency(avgDealSize) },
    { Metric: 'Sales Velocity (per day)', Value: salesVelocity === null ? 'Not enough data' : formatCurrency(salesVelocity) },
    { Metric: 'Average Days to Win', Value: avgDaysToClose === null ? 'Not enough data' : Math.round(avgDaysToClose) },
    { Metric: 'Total Won Revenue', Value: formatCurrency(totalWonValue) },
    { Metric: 'Total Active Deals', Value: activeDealsCount },
    { Metric: 'Total Contacts', Value: safeContacts.length },
  ];

  return (
    <div>
      {errorMsg && <div role="alert" className="cx-error">{errorMsg}</div>}
      <div className="crm-bar">
        <p className="cx-lead" style={{ margin: 0 }}>Every deal and contact you may see, for all time.</p>
        <div className="cx-push">
          <ExportButton data={exportSummary} columns={[{ key: 'Metric', label: 'Metric Name' }, { key: 'Value', label: 'Value' }]} filename="crm-analytics-summary" />
        </div>
      </div>

      <div className="cx-figs">
        <div><div className="l">Win rate</div><div className="n">{closedDeals.length ? `${conversionRate}%` : '—'}</div><div className="s">{closedDeals.length ? `${wonDeals.length} won of ${closedDeals.length} closed` : 'Shows once a deal is won or lost'}</div></div>
        <div><div className="l">Won in total</div><div className="n">{formatCurrency(totalWonValue)}</div><div className="s">From {wonDeals.length} deal{wonDeals.length === 1 ? '' : 's'}</div></div>
        <div><div className="l">Average won deal</div><div className="n">{wonDeals.length ? formatCurrency(Math.round(avgDealSize)) : '—'}</div></div>
        <div><div className="l">Sales velocity</div><div className="n">{salesVelocity === null ? '—' : `${formatCurrency(Math.round(salesVelocity))} a day`}</div>
          <div className="s">{avgDaysToClose === null ? 'Shows once a won deal has a close date' : `Deals take ${Math.round(avgDaysToClose)} day${Math.round(avgDaysToClose) === 1 ? '' : 's'} to win`}</div></div>
      </div>

      <div className="cx-two">
        <div className="cx-panel">
          <h3>Deal value by stage</h3>
          {safeDeals.length === 0 ? <Empty icon="board" title="No deals yet" /> : (
            <div className="cx-bars">
              {pipelineChartData.map((d) => (
                <div key={d.name} title={`${d.name}: ${formatCurrency(d.value)} in ${d.count} deals`}><span>{d.name}</span><span className="track"><i className="bar" style={{ width: `${(d.value / biggestStage) * 100}%` }} /></span><span className="v">{formatCurrency(d.value)}</span><span className="c">{d.count} deal{d.count === 1 ? '' : 's'}</span></div>
              ))}
            </div>
          )}
        </div>
        <div className="cx-panel">
          <h3>Contacts by status</h3>
          {safeContacts.length === 0 ? <Empty icon="users" title="No contacts yet" /> : (
            <div className="cx-bars">
              {statusRows.map(([name, n]) => (
                <div key={name} title={`${capital(name)}: ${n} of ${safeContacts.length}`}><span>{capital(name)}</span><span className="track"><i className="bar" style={{ width: `${(n / biggestStatus) * 100}%` }} /></span><span className="v">{n}</span><span className="c">{Math.round((n / safeContacts.length) * 100)}%</span></div>
              ))}
            </div>
          )}
        </div>
      </div>
      <DesktopOutreachNumbers />
    </div>
  );
}
