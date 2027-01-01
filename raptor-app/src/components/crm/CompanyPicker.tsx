import { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { type CompanyOption, isSaved, likeText, suggest } from '../../lib/companySuggest';
import { fieldInputStyle } from './Modal';
import Icon from './Icon';

// The Company box of every CRM form: type a few letters, pick the company from the list. A name that is not saved yet can still be typed; the
// list then says that it will become a new company.

export interface PickedCompany { name: string; id: string | null }

export default function CompanyPicker({ value, onChange, label = 'Company' }: { value: PickedCompany; onChange: (next: PickedCompany) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<CompanyOption[]>([]);
  const [asked, setAsked] = useState('');
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const typed = value.name.trim();

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      const read = () => supabase.from('companies').select('id, name, city, website_url');
      try {
        if (!typed) {
          const { data } = await read().order('created_at', { ascending: false }).limit(8);
          if (alive) { setFound(data || []); setAsked(''); }
          return;
        }
        // names that contain it, and names that begin alike (for a slip in the spelling); two small questions instead of the whole list
        const [same, near] = await Promise.all([
          read().ilike('name', `%${likeText(typed)}%`).order('name').limit(50),
          read().ilike('name', `${likeText(typed.slice(0, 2))}%`).order('name').limit(300),
        ]);
        if (!alive) return;
        const all = new Map<string, CompanyOption>([...(same.data || []), ...(near.data || [])].map((c: any) => [c.id, c]));
        setFound(suggest(typed, [...all.values()]));
        setAsked(typed);
      } catch { if (alive) { setFound([]); setAsked(typed); } }              // typing a name still works
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [typed, open]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const pick = (c: CompanyOption) => { onChange({ name: c.name, id: c.id }); setOpen(false); setActive(-1); };
  const isNew = !!typed && !value.id && asked === typed && !isSaved(typed, found);
  const shown = open && (found.length > 0 || isNew);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      if (found.length) setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % found.length : (a <= 0 ? found.length : a) - 1));
    } else if (e.key === 'Enter' && shown && found[active]) {
      e.preventDefault();                                                      // picks; it does not send the form
      pick(found[active]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div ref={box} className="cx-pick" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <input
        style={{ ...fieldInputStyle, marginBottom: 0 }} value={value.name} placeholder="Type to find a company" autoComplete="off" aria-label={label}
        role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={shown && found[active] ? `${listId}-${active}` : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKeyDown}
        onChange={(e) => { onChange({ name: e.target.value, id: null }); setOpen(true); setActive(-1); }}
      />
      {shown && (
        <div className="cx-pick-list">
          <div role="listbox" id={listId} aria-label="Saved companies">
            {found.map((c, i) => (
              <div key={c.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`opt${i === active ? ' on' : ''}`}
                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(c)}>
                <span className="n">{c.name}</span>{(c.city || c.website_url) && <span className="d">{c.city || String(c.website_url).replace(/^https?:\/\/(www\.)?/, '')}</span>}
              </div>
            ))}
          </div>
          {isNew && <div className="new"><Icon name="plus" size={13} />“{typed}” will be saved as a new company</div>}
        </div>
      )}
    </div>
  );
}
