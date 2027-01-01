import { NavLink, useLocation } from 'react-router-dom';
import { tabOf, type SectionTab } from '../lib/sectionTabs';

// The tabs of a section with many pages (Email, WhatsApp): one short row, and under it a small row for the tab that holds several pages.
export default function SectionNav({ section, label }: { section: SectionTab[]; label: string }) {
  const open = tabOf(section, useLocation().pathname);
  return (
    <>
      <nav className="ui-tabs" aria-label={label} style={open && open.pages.length > 1 ? { marginBottom: '0.9rem' } : undefined}>
        {section.map((t) => <NavLink key={t.name} to={t.pages[0].path} className={() => (t === open ? 'on' : '')} aria-current={t === open ? 'page' : undefined}>{t.name}</NavLink>)}
      </nav>
      {open && open.pages.length > 1 && (
        <nav className="ui-subtabs" aria-label={open.name}>
          {open.pages.map((p) => <NavLink key={p.path} to={p.path} className={({ isActive }) => (isActive ? 'on' : '')}>{p.label}</NavLink>)}
        </nav>
      )}
    </>
  );
}
