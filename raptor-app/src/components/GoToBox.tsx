import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type Destination, matchDestinations } from '../lib/goToMatch';
import { ALL_SCREENS } from '../layouts/CrmLayout';
import { TABS as EMAIL_TABS } from '../layouts/EmailLayout';
import { TABS as WHATSAPP_TABS } from '../layouts/WhatsappLayout';
import { CALL_TABS, COMPETITOR_TABS } from '../layouts/TabsLayout';

// The "Go to" box: Ctrl+K (Cmd+K on a Mac) from anywhere, type a few letters of a screen, Enter. Arrow keys move, Escape closes.
const PAGES: Destination[] = [
  { label: 'Home', group: 'Page', path: '/dashboard', keywords: 'today' },
  { label: 'CRM', group: 'Page', path: '/crm', keywords: 'deals contacts companies' },
  { label: 'Calls', group: 'Page', path: '/calls', keywords: 'call analytics' },
  { label: 'Competitors', group: 'Page', path: '/competitors', keywords: 'battle cards' },
  { label: 'Synced data', group: 'Page', path: '/sync', keywords: 'desktop pipeline dna dossiers pitches' },
  { label: 'Email', group: 'Page', path: '/email', keywords: 'mail campaigns mailbox' },
  { label: 'WhatsApp', group: 'Page', path: '/whatsapp' },
  { label: 'SMS', group: 'Page', path: '/sms', keywords: 'text messages' },
  { label: 'Channels', group: 'Page', path: '/connections', keywords: 'connections youtube instagram facebook analytics reviews' },
  { label: 'Settings', group: 'Page', path: '/settings', keywords: 'account team security' },
];

export default function GoToBox() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const all = useMemo<Destination[]>(() => [
    ...PAGES,
    ...ALL_SCREENS.map((t) => ({ label: t.name, group: 'CRM', path: t.path })),
    ...CALL_TABS.map((t) => ({ label: `Calls: ${t.name}`, group: 'Calls', path: t.path })),
    ...COMPETITOR_TABS.map((t) => ({ label: `Competitors: ${t.name}`, group: 'Competitors', path: t.path })),
    ...EMAIL_TABS.map((t) => ({ label: `Email: ${t.label}`, group: 'Email', path: t.path })),
    ...WHATSAPP_TABS.map((t) => ({ label: `WhatsApp: ${t.label}`, group: 'WhatsApp', path: t.path })),
  ], []);
  const results = useMemo(() => matchDestinations(query, all), [query, all]);

  const close = useCallback(() => { setOpen(false); setQuery(''); setAt(0); }, []);
  const go = useCallback((d?: Destination) => { if (!d) return; close(); navigate(d.path); }, [navigate, close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { setAt(0); }, [query]);

  if (!open) return null;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[at]); }
  };
  return (
    <div className="goto-back" onMouseDown={close}>
      <div className="goto-box" role="dialog" aria-label="Go to" onMouseDown={(e) => e.stopPropagation()}>
        <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} placeholder="Go to... (a screen, a CRM tab, an email tab)" aria-label="Go to" />
        <div className="goto-list" role="listbox">
          {results.length === 0 ? <div className="goto-none">Nothing matches "{query}".</div> : results.map((d, i) => (
            <div key={`${d.group}-${d.label}`} role="option" aria-selected={i === at} className={`goto-item${i === at ? ' on' : ''}`} onMouseEnter={() => setAt(i)} onClick={() => go(d)}>
              <span>{d.label}</span><span className="goto-group">{d.group}</span>
            </div>
          ))}
        </div>
        <div className="goto-hint">Enter to open · Esc to close · Ctrl+K to toggle</div>
      </div>
    </div>
  );
}
