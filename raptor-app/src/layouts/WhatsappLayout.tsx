import { Outlet } from 'react-router-dom';
import SubNav from '../components/SubNav';

export const TABS = [
  { path: '/whatsapp/setup', label: 'Connection' },
  { path: '/whatsapp/inbox', label: 'Inbox' },
  { path: '/whatsapp/flows', label: 'AI Flows' },
  { path: '/whatsapp/broadcasts', label: 'Broadcasts' },
  { path: '/whatsapp/sequences', label: 'Sequences' },
  { path: '/whatsapp/triggers', label: 'Triggers' },
  { path: '/whatsapp/guide', label: 'Guide' },
];

export default function WhatsappLayout() {
  return (
    <div style={{ padding: '2rem', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <h1 className="ui-title">WhatsApp</h1>
      <p className="ui-sub">Broadcasts, drip sequences and keyword replies on your own Meta WhatsApp Cloud API number: no reseller markup, no shared number.</p>
      <SubNav label="WhatsApp sections" tabs={TABS.map((t) => ({ name: t.label, path: t.path }))} />

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}