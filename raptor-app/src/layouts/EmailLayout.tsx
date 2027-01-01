import { Outlet, useLocation } from 'react-router-dom';
import SubNav from '../components/SubNav';
import { tabHelp } from '../lib/emailTabs';

export const TABS = [
  { path: '/email/people', label: 'People' },
  { path: '/email/setup', label: 'Connection' },
  { path: '/email/campaigns', label: 'Campaigns' },
  { path: '/email/segments', label: 'Segments' },
  { path: '/email/triggers', label: 'Triggers' },
  { path: '/email/followups', label: 'Follow-ups' },
  { path: '/email/sequences', label: 'Sequences' },
  { path: '/email/analytics', label: 'Analytics' },
  { path: '/email/guide', label: 'Guide' },
];

export default function EmailLayout() {
  const help = tabHelp(useLocation().pathname);
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <h1 className="ui-title">Email</h1>
      <p className="ui-sub">Send campaigns from your own mailbox, warm-up paced and varied. Nothing routes through a shared identity or reputation.</p>
      <SubNav label="Email sections" tabs={TABS.map((t) => ({ name: t.label, path: t.path }))} />
      {help && <p data-testid="tab-help" style={{ margin: '0 0 1.2rem', fontSize: '0.86rem', color: 'var(--dim)' }}>{help}</p>}

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}
