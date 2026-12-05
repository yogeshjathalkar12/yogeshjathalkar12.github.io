import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

// The CRM's tabs are the second row of the header: the ten used most stay in view, the rest are under "More".
const MAIN_TABS = [
  { name: 'Overview', path: '/crm/overview' },
  { name: 'Pipeline', path: '/crm/pipeline' },
  { name: 'Contacts', path: '/crm/contacts' },
  { name: 'Companies', path: '/crm/companies' },
  { name: 'Tasks', path: '/crm/tasks' },
  { name: 'Activity', path: '/crm/activity' },
  { name: 'Quotes', path: '/crm/quotes' },
  { name: 'Team inbox', path: '/crm/inbox' },
  { name: 'Campaigns', path: '/crm/campaigns' },
  { name: 'Reports', path: '/crm/reports' },
];

const MORE_TABS = [
  { name: 'Dashboard', path: '/crm/dashboard' },
  { name: 'Forecast', path: '/crm/forecast' },
  { name: 'Needs attention', path: '/crm/attention' },
  { name: 'Weekly results', path: '/crm/weekly' },
  { name: 'Automations', path: '/crm/automations' },
  { name: 'Web forms', path: '/crm/forms' },
  { name: 'Booking', path: '/crm/booking' },
  { name: 'Tickets', path: '/crm/tickets' },
  { name: 'Analytics', path: '/crm/analytics' },
  { name: 'Marketing', path: '/crm/marketing' },
  { name: 'API', path: '/crm/api' },
  { name: 'Recycle bin', path: '/crm/trash' },
  { name: 'Guide', path: '/crm/guide' },
];

export default function CrmLayout() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const current = MORE_TABS.find((tab) => pathname === tab.path || pathname.startsWith(`${tab.path}/`));

  // Going anywhere closes the menu, however the person got there.
  useEffect(() => setMoreOpen(false), [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const outside = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [moreOpen]);

  return (
    <div className="crm-shell">
      <nav className="crm-tabs">
        <div className="crm-tabs-main">
          {MAIN_TABS.map((tab) => (
            <NavLink key={tab.path} to={tab.path} className={({ isActive }) => `crm-tab${isActive ? ' on' : ''}`}>
              {tab.name}
            </NavLink>
          ))}
        </div>

        <div className="crm-more" ref={moreRef}>
          <button
            type="button"
            className={`crm-tab${current ? ' on' : ''}`}
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
          >
            {current ? current.name : 'More'} ▾
          </button>
          {moreOpen && (
            <div className="crm-more-menu">
              {MORE_TABS.map((tab) => (
                <NavLink key={tab.path} to={tab.path} onClick={() => setMoreOpen(false)} className={({ isActive }) => (isActive ? 'on' : '')}>
                  {tab.name}
                </NavLink>
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* The specific CRM page (Pipeline, Contacts, etc.) renders here */}
      <div className="crm-outlet">
        <Outlet />
      </div>
    </div>
  );
}
