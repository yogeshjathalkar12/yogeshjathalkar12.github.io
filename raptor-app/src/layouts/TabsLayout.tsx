// A section with tabs across the top, each at its own address (Calls, Competitors).
import { Outlet } from 'react-router-dom';
import SubNav from '../components/SubNav';

export default function TabsLayout({ tabs }: { tabs: { name: string; path: string; end?: boolean }[] }) {
  return (
    <div style={{ padding: 'clamp(0.75rem, 4vw, 2rem)', height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <SubNav tabs={tabs} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}

export const COMPETITOR_TABS = [
  { name: 'Competitors', path: '/competitors', end: true },
  { name: 'Updates', path: '/competitors/updates' },
  { name: 'Win / loss', path: '/competitors/win-loss' },
  { name: 'Settings', path: '/competitors/settings' },
];

export const CALL_TABS = [
  { name: 'All calls', path: '/calls', end: true },
  { name: 'Ask', path: '/calls/ask' },
  { name: 'Team', path: '/calls/team' },
  { name: 'Library', path: '/calls/library' },
  { name: 'Scorecards', path: '/calls/scorecards' },
  { name: 'Watch words', path: '/calls/watch-words' },
  { name: 'Phone', path: '/calls/phone' },
];
