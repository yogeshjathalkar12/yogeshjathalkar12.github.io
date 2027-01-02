import { RELEASED } from '../lib/released';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

// The CRM's navigation is two levels, like HubSpot's and Pipedrive's: eleven sections in the header row, and the screens that belong
// together as small tabs under it. Every screen keeps its own address (/crm/<name>), so links, bookmarks and the "Go to" box still work.
// Quotes, the API and the recycle bin are under "More".
interface Screen { name: string; path: string }
interface Section { name: string; screens: Screen[] }

export const SECTIONS: Section[] = [
  { name: 'Dashboard', screens: [{ name: 'Dashboard', path: '/crm/dashboard' }] },
  { name: 'Today', screens: [{ name: 'People to contact', path: '/crm/today' }, { name: 'Needs attention', path: '/crm/attention' }, { name: 'Good and bad news', path: '/crm/news' }] },
  { name: 'Deals', screens: [{ name: 'Pipeline', path: '/crm/pipeline' }] },
  { name: 'Contacts', screens: [{ name: 'Contacts', path: '/crm/contacts' }] },
  { name: 'Companies', screens: [{ name: 'Companies', path: '/crm/companies' }] },
  { name: 'Tasks', screens: [{ name: 'Tasks', path: '/crm/tasks' }, { name: 'Activity', path: '/crm/activity' }] },
  { name: 'Inbox', screens: [{ name: 'Team inbox', path: '/crm/inbox' }, ...(RELEASED.companyMail ? [{ name: 'Company mail', path: '/crm/mail' }] : []), { name: 'Tickets', path: '/crm/tickets' }] },
  { name: 'Marketing', screens: [{ name: 'Sales targets', path: '/crm/campaigns' }, { name: 'Web forms', path: '/crm/forms' }, { name: 'Booking', path: '/crm/booking' }, { name: 'Marketing', path: '/crm/marketing' }] },
  { name: 'Automation', screens: [{ name: 'Automations', path: '/crm/automations' }] },
  { name: 'Reports', screens: [{ name: 'Reports', path: '/crm/reports' }, { name: 'Forecast', path: '/crm/forecast' }, { name: 'Weekly results', path: '/crm/weekly' }, { name: 'Analytics', path: '/crm/analytics' }] },
  { name: 'Guide', screens: [{ name: 'Guide', path: '/crm/guide' }] },
];

export const SETUP: Screen[] = [
  { name: 'Quotes', path: '/crm/quotes' },
  { name: 'API', path: '/crm/api' },
  { name: 'Recycle bin', path: '/crm/trash' },
];

/** Every screen of the CRM, for the "Go to" box. */
export const ALL_SCREENS: Screen[] = [...SECTIONS.flatMap((s) => s.screens), ...SETUP];

const at = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

export default function CrmLayout() {
  const { pathname } = useLocation();
  const [setupOpen, setSetupOpen] = useState(false);
  const setupRef = useRef<HTMLDivElement>(null);
  const section = SECTIONS.find((s) => s.screens.some((sc) => at(pathname, sc.path)));
  const inSetup = SETUP.find((sc) => at(pathname, sc.path));

  // Going anywhere closes the menu, however the person got there.
  useEffect(() => setSetupOpen(false), [pathname]);

  useEffect(() => {
    if (!setupOpen) return;
    const outside = (e: MouseEvent) => { if (!setupRef.current?.contains(e.target as Node)) setSetupOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setSetupOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [setupOpen]);

  const row = useRef<HTMLDivElement>(null);
  // on a phone the row is wider than the screen: bring the section you are in into view
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('.crm-tab.on');
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - 40;
  }, [section]);

  return (
    <div className="crm-shell">
      <nav className="crm-tabs">
        <div className="crm-tabs-main" ref={row}>
          {SECTIONS.map((s) => (
            <NavLink key={s.name} to={s.screens[0].path} className={() => `crm-tab${section === s ? ' on' : ''}`}>
              {s.name}
            </NavLink>
          ))}
        </div>

        <div className="crm-more" ref={setupRef}>
          <button type="button" className={`crm-tab${inSetup ? ' on' : ''}`} aria-expanded={setupOpen} onClick={() => setSetupOpen((open) => !open)}>
            {inSetup ? inSetup.name : 'More'} ▾
          </button>
          {setupOpen && (
            <div className="crm-more-menu" style={{ flexDirection: 'column', gap: 2, minWidth: 190 }}>
              {SETUP.map((sc) => (
                <NavLink key={sc.path} to={sc.path} onClick={() => setSetupOpen(false)} className={({ isActive }) => (isActive ? 'on' : '')}>{sc.name}</NavLink>
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* the small tabs of the section (only where it has more than one screen) */}
      {section && section.screens.length > 1 && (
        <nav className="ui-tabs crm-sub" aria-label={`${section.name} screens`}>
          {section.screens.map((sc) => (
            <NavLink key={sc.path} to={sc.path} className={({ isActive }) => (isActive ? 'on' : '')}>{sc.name}</NavLink>
          ))}
        </nav>
      )}

      {/* The specific CRM page (Pipeline, Contacts, etc.) renders here */}
      <div className="crm-outlet">
        <Outlet />
      </div>
    </div>
  );
}
