import { useEffect, useState } from 'react';
import { CHANNELS } from './channels';
import type { Connection } from './core';
import { api, openLink } from './env';
import { newsTopics } from './newsTopics';
import type { Topic } from './newsTopics';
import { EVENT_NAMES, alertInsights, countSeries, fmtAgo, fmtNum, named, newsInsights, newsRows, offTopic, telegramInsights, time } from './insights';
import { Shell, connectionsOf, grid } from './pagekit';
import type { NewsRow } from './insights';
import type { PageProps } from './pagekit';
import { Bars, Card, CopyBox, Empty, InsightList, Tile, TileRow, note } from './ui';

const channelOf = (key: string) => CHANNELS.find((c) => c.key === key)!;
export { SmsPage, SMS_DAILY_CAP } from './SmsPage';

function AlertLog({ sigs }: { sigs: PageProps['data']['signals'][string] }) {
  const rows = named(sigs, 'alert_sent').slice(0, 12);
  return (
    <Card title="Recent alerts sent">
      {rows.length === 0 ? <Empty>No alert has been sent yet. Press “Send a test alert” on a connection above to try one.</Empty> : rows.map((s) => (
        <div key={s.occurred_at + (s.text_value || '')} className="hb-item">
          <div style={{ color: 'var(--white)', whiteSpace: 'pre-wrap' }}>{s.text_value}</div>
          <div style={note}>{EVENT_NAMES[(s.entity && s.entity.event) || ''] || 'alert'} · {fmtAgo(s.occurred_at)}</div>
        </div>
      ))}
    </Card>
  );
}

export function AlertsPage(props: PageProps) {
  const sigs = props.data.signals.alerts || [];
  const week = named(sigs, 'alert_sent').filter((s) => time(s) > Date.now() - 7 * 86400000).length;
  return (
    <Shell channel={channelOf('alerts')} props={props}>
      <TileRow>
        <Tile label="Alert channels" value={fmtNum(connectionsOf(props.data, channelOf('alerts')).length)} />
        <Tile label="Alerts, last 7 days" value={fmtNum(week)} />
      </TileRow>
      <div style={grid(360)}>
        <Card title="What this tells you"><InsightList items={alertInsights(sigs)} /></Card>
        <Card title="Alerts per day, last 14 days"><Bars points={countSeries(sigs, 'alert_sent', 14)} color="var(--bar)" /></Card>
      </div>
      <AlertLog sigs={sigs} />
    </Shell>
  );
}

export function TelegramPage(props: PageProps) {
  const channel = channelOf('telegram');
  const sigs = props.data.signals.telegram || [];
  const conns = connectionsOf(props.data, channel);
  const messages = named(sigs, 'telegram_message').slice(0, 20);
  const bot = conns.find((c) => c.config && c.config.bot_username);
  const week = named(sigs, 'telegram_message').filter((s) => time(s) > Date.now() - 7 * 86400000).length;
  return (
    <Shell channel={channel} props={props}>
      <TileRow>
        <Tile label="Messages, last 7 days" value={fmtNum(week)} />
        <Tile label="Alert chat" value={conns.some((c) => c.config && c.config.chat_id) ? 'Linked' : 'Not linked'} tone={conns.some((c) => c.config && c.config.chat_id) ? 'good' : 'warn'} sub={conns.some((c) => c.config && c.config.chat_id) ? undefined : 'Send /start to your bot'} />
      </TileRow>
      {bot && <div style={{ margin: '14px 0', maxWidth: 520 }}><CopyBox label="Your bot’s link: share it where your customers are" text={`https://t.me/${bot.config.bot_username}`} /></div>}
      <div style={grid(360)}>
        <Card title="What this tells you"><InsightList items={telegramInsights(sigs, conns as Connection[])} /></Card>
        <Card title="Messages per day, last 14 days"><Bars points={countSeries(sigs, 'telegram_message', 14)} color="var(--green)" /></Card>
      </div>
      <Card title="Messages to your bot">
        {messages.length === 0 ? <Empty>No messages yet. When someone writes to your bot, it appears here.</Empty> : messages.map((s) => (
          <div key={s.occurred_at + (s.text_value || '')} className="hb-item">
            <div style={note}>{(s.entity && s.entity.from) || 'Someone'} · {fmtAgo(s.occurred_at)}</div>
            <div style={{ fontSize: 13.5, color: 'var(--white)', whiteSpace: 'pre-wrap' }}>{s.text_value}</div>
          </div>
        ))}
      </Card>
      <div><AlertLog sigs={sigs} /></div>
    </Shell>
  );
}

/** What to follow, from the company profile: one press each. */
function NewsIdeas({ props }: { props: PageProps }) {
  const [profile, setProfile] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => { let on = true; api.companyProfile().then((p: any) => { if (on) setProfile(p); }).catch(() => { /* no ideas, the form still works */ }); return () => { on = false; }; }, []);
  const followed = connectionsOf(props.data, channelOf('news')).map((c) => c.label);
  const ideas = newsTopics(profile, followed);
  if (!props.canManage || !ideas.length) return null;
  const follow = async (t: Topic) => {
    setBusy(t.search); setProblem('');
    try { await api.connect('news_feed', { kind: 'keyword', value: t.search }); await props.reload(); } catch (e: any) { setProblem(e.message || 'That did not work. Try again.'); }
    setBusy('');
  };
  return (
    <Card title="Worth following, from your company profile">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {ideas.map((t) => <button key={t.search} type="button" className="cx-btn" disabled={!!busy} title={`Searches for: ${t.search}`} onClick={() => follow(t)}>{busy === t.search ? 'Adding…' : `Follow ${t.label}`}<span style={{ ...note, marginLeft: 6 }}>{t.why}</span></button>)}
      </div>
      {problem ? <div role="alert" style={{ color: 'var(--red)', fontSize: 13, marginTop: 8 }}>{problem}</div> : null}
    </Card>
  );
}

function Headline({ r }: { r: NewsRow }) {
  return (
    <div className="hb-item">
      <a href={r.url || '#'} onClick={(e) => { e.preventDefault(); if (r.url) openLink(r.url); }} style={{ color: 'var(--white)', fontSize: 14, textDecoration: 'none' }}>{r.title}</a>
      <div style={note}>{[r.source, r.feed && r.feed !== r.source ? r.feed : '', fmtAgo(r.at), !offTopic(r) && r.why].filter(Boolean).join(' · ')}</div>
    </div>
  );
}

export function NewsPage(props: PageProps) {
  const channel = channelOf('news');
  const sigs = props.data.signals.news || [];
  const all = newsRows(sigs);
  const rows = all.filter((r) => !offTopic(r));
  const now = Date.now();
  const week = rows.filter((r) => new Date(r.at).getTime() > now - 7 * 86400000).length;
  const today = rows.filter((r) => new Date(r.at).getTime() > now - 86400000).length;
  const [feed, setFeed] = useState('');
  const [showOther, setShowOther] = useState(false);
  const feeds = Array.from(new Set(all.map((r) => r.feed))).filter(Boolean);
  const shown = rows.filter((r) => !feed || r.feed === feed).slice(0, 30);
  const other = all.filter((r) => offTopic(r) && (!feed || r.feed === feed)).slice(0, 60);
  const unread = rows.some((r) => r.fit === null);
  return (
    <>
    <Shell channel={channel} props={props}>
      <TileRow>
        <Tile label="Headlines, last 7 days" value={fmtNum(week)} />
        <Tile label="In the last 24 hours" value={fmtNum(today)} />
        <Tile label="Feeds followed" value={fmtNum(connectionsOf(props.data, channel).length)} />
      </TileRow>
      <div style={grid(360)}>
        <Card title="What this tells you"><InsightList items={newsInsights(sigs)} /></Card>
        <Card title="Headlines per day, last 14 days"><Bars points={countSeries(sigs.filter((_, i) => !offTopic(all[i])), 'news', 14)} color="var(--bar)" /></Card>
      </div>
      <Card title="Headlines" right={feeds.length > 1 ? (
        <select value={feed} onChange={(e) => setFeed(e.target.value)} aria-label="Feed" style={{ padding: 6, background: 'transparent', color: 'var(--white)', border: '1px solid var(--border)', borderRadius: 5 }}>
          <option value="">All feeds</option>{feeds.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>) : undefined}>
        {shown.length === 0 ? <Empty>No headlines yet.</Empty> : shown.map((r) => <Headline key={r.at + r.title} r={r} />)}
        {unread && shown.length > 0 ? <div style={{ ...note, marginTop: 10 }}>Some headlines have not been compared with your company profile yet. The Raptor PC app does that while it is open.</div> : null}
        {other.length > 0 ? (
          <div style={{ marginTop: 12 }}>
            <button type="button" className="cx-btn plain" aria-expanded={showOther} onClick={() => setShowOther(!showOther)}>{showOther ? 'Hide' : 'Show'} {other.length} probably not about your business</button>
            {showOther ? other.map((r) => <Headline key={r.at + r.title} r={r} />) : null}
          </div>
        ) : null}
      </Card>
    </Shell>
    <NewsIdeas props={props} />
    </>
  );
}
