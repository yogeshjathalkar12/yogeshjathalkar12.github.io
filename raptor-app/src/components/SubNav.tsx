import { NavLink } from 'react-router-dom';

// The one sub-navigation of the web app (Email, WhatsApp, Calls, Competitors, Sync): plain text with an underline, one row that scrolls
// sideways when it does not fit. Styled by `.ui-tabs` in theme/calm.css.
export default function SubNav({ tabs, label = 'Sections' }: { tabs: { name: string; path: string; end?: boolean }[]; label?: string }) {
  return (
    <nav className="ui-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <NavLink key={tab.path} to={tab.path} end={tab.end} className={({ isActive }) => (isActive ? 'on' : '')}>{tab.name}</NavLink>
      ))}
    </nav>
  );
}
