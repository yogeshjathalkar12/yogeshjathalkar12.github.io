import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchAll, type GlobalSearchResults } from '../lib/globalSearch';
import Icon, { type IconName } from './crm/Icon';

// Persistent search box in the topbar (layouts/DashboardLayout.tsx), across
// contacts/companies/deals. Unlike the desktop app (whose CRM pages
// stay mounted), this app's HashRouter actually remounts a page on
// navigation, so a result click can just navigate with a query param -
// the target page (CrmContacts.tsx/CrmPipeline.tsx/CrmCompanies.tsx) reads
// `?open=<id>` on mount and opens that record once its own fetch resolves.
export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResults | null>(null);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (!query.trim()) { setResults(null); return; }
    const timer = setTimeout(() => {
      searchAll(query).then((r) => { setResults(r); setOpen(true); }).catch((e) => console.error('Global search failed:', e));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const goTo = (path: string, id: string) => {
    navigate(`${path}?open=${id}`);
    setOpen(false);
    setQuery('');
  };

  const hasResults = results && (results.contacts.length || results.companies.length || results.deals.length);

  return (
    <div ref={boxRef} className="global-search dash-search">
      <Icon name="search" />
      <input
        placeholder="Search contacts, companies and deals"
        aria-label="Search the CRM"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results && setOpen(true)}
      />
      {open && results && (
        <div className="dash-drop search">
          {!hasResults && <div className="none">Nothing found.</div>}
          {results.contacts.length > 0 && (
            <ResultGroup title="Contacts">
              {results.contacts.map((c) => <ResultRow icon="user" key={c.id} title={c.name} sub={c.email || undefined} onClick={() => goTo('/crm/contacts', c.id)} />)}
            </ResultGroup>
          )}
          {results.companies.length > 0 && (
            <ResultGroup title="Companies">
              {results.companies.map((c) => <ResultRow icon="building" key={c.id} title={c.name} onClick={() => goTo('/crm/companies', c.id)} />)}
            </ResultGroup>
          )}
          {results.deals.length > 0 && (
            <ResultGroup title="Deals">
              {results.deals.map((d) => <ResultRow icon="coins" key={d.id} title={d.title} onClick={() => goTo('/crm/pipeline', d.id)} />)}
            </ResultGroup>
          )}
        </div>
      )}
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: ReactNode }) {
  return <><div className="sec">{title}</div>{children}</>;
}

function ResultRow({ title, sub, icon, onClick }: { title: string; sub?: string; icon: IconName; onClick: () => void }) {
  return (
    <button type="button" className="item" onClick={onClick}>
      <Icon name={icon} /><span className="main"><span className="t">{title}</span>{sub && <><br /><span className="d">{sub}</span></>}</span>
    </button>
  );
}
