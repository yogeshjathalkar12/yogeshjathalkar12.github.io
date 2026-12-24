// The small pieces every CRM screen is built from. Their look is in theme/crm.css.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import Icon, { type IconName } from './Icon';
import { initials } from '../../lib/crmHelpers';

export type Tone = 'good' | 'bad' | 'warn' | 'info' | 'accent' | '';

/** The first letters of a name on a quiet colour that is always the same for that name. */
export function Avatar({ name, size = 26, square = false, title }: { name?: string | null; size?: number; square?: boolean; title?: string }) {
  if (!name) return <span className="cx-av none" title={title || 'Unassigned'} style={{ width: size, height: size }}><Icon name="user" size={size * 0.55} /></span>;
  let sum = 0;
  for (const ch of name) sum = (sum * 31 + ch.charCodeAt(0)) % 9973;
  return <span className={`cx-av t${sum % 6}${square ? ' square' : ''}`} title={title} aria-hidden={title ? undefined : true} style={{ width: size, height: size, fontSize: size * 0.39 }}>{initials(name.replace(/[._]/g, ' '))}</span>;
}

/** An avatar with its name, for lists. */
export function Who({ name, square }: { name?: string | null; square?: boolean }) {
  if (!name) return <span style={{ color: 'var(--dim2)' }}>—</span>;
  return <span className="cx-who"><Avatar name={name} size={24} square={square} /><span>{name}</span></span>;
}

export function Pill({ tone = '', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`cx-pill ${tone}`}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = { hot: 'bad', active: 'good', new: 'info', cold: '' };
export function StatusPill({ status }: { status?: string | null }) {
  const s = status || 'cold';
  return <Pill tone={STATUS_TONE[s] ?? ''}>{s.charAt(0).toUpperCase() + s.slice(1)}</Pill>;
}

export function StagePill({ label, type }: { label: string; type?: string }) {
  return <Pill tone={type === 'won' ? 'good' : type === 'lost' ? 'bad' : ''}>{label}</Pill>;
}

export function Score({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span style={{ color: 'var(--dim2)' }}>—</span>;
  return <span className="cx-score"><i><b style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></i>{value}</span>;
}

/** A button that opens a list of actions. Its children stay in the page while it is closed, so a slow action can finish. */
export function Menu({ label, icon, children, iconOnly = false, side = 'right', title, small = false }: {
  label: string; icon?: IconName; children: ReactNode; iconOnly?: boolean; side?: 'left' | 'right'; title?: string; small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return (
    <div className="cx-menu" ref={box} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={`cx-btn${iconOnly ? ' icon' : ''}${small ? ' small' : ''}`} aria-haspopup="true" aria-expanded={open} aria-label={iconOnly ? label : undefined} title={title || (iconOnly ? label : undefined)} onClick={() => setOpen(!open)}>
        {icon && <Icon name={icon} />}{!iconOnly && <>{label}<Icon name="down" size={13} /></>}
      </button>
      <div className={`cx-menu-list${side === 'left' ? ' left' : ''}${open ? '' : ' shut'}`} onClick={(e) => { if ((e.target as HTMLElement).closest('button')) setOpen(false); }}>{children}</div>
    </div>
  );
}

export function MenuItem({ icon, children, side, onClick, danger, disabled, title }: { icon?: IconName; children: ReactNode; side?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean; title?: string }) {
  return <button type="button" className={danger ? 'danger' : undefined} disabled={disabled} title={title} onClick={onClick}>{icon && <Icon name={icon} />}<span>{children}</span>{side !== undefined && <span className="side">{side}</span>}</button>;
}

export interface Choice<T extends string> { key: T; label: string; icon?: IconName; count?: number; bad?: boolean }
export function Segmented<T extends string>({ value, onChange, choices, label }: { value: T; onChange: (v: T) => void; choices: Choice<T>[]; label: string }) {
  return (
    <div className="cx-seg" role="group" aria-label={label}>
      {choices.map((c) => (
        <button key={c.key} type="button" aria-pressed={value === c.key} onClick={() => onChange(c.key)}>
          {c.icon && <Icon name={c.icon} size={14} />}{c.label}{c.count ? <span className={`n${c.bad ? ' bad' : ''}`}>{c.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <span className="cx-search"><Icon name="search" /><input className="cx-input" type="search" value={value} placeholder={placeholder} aria-label={placeholder.replace(/…$/, '')} onChange={(e) => onChange(e.target.value)} /></span>;
}

export function Empty({ icon = 'inbox', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return <div className="cx-empty"><Icon name={icon} size={26} /><strong>{title}</strong>{children}</div>;
}

export function Loading({ rows = 5, what }: { rows?: number; what: string }) {
  return <div className="cx-skel" role="status" aria-label={`Loading ${what}`}>{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>;
}

/** Tabs inside a record's window. A tab that has been opened stays in the page, so nothing typed in it is lost. */
export function RecordTabs({ tabs }: { tabs: { key: string; label: string; count?: number; content: ReactNode }[] }) {
  const [on, setOn] = useState(tabs[0].key);
  const [seen, setSeen] = useState<Set<string>>(() => new Set([tabs[0].key]));
  const now = tabs.some((t) => t.key === on) ? on : tabs[0].key;
  return (
    <>
      <div className="cx-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={now === t.key} onClick={() => { setOn(t.key); setSeen((old) => new Set(old).add(t.key)); }}>
            {t.label}{t.count ? <span className="n">{t.count}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((t) => (seen.has(t.key) || t.key === now ? <div key={t.key} role="tabpanel" className="cx-sec" hidden={t.key !== now}>{t.content}</div> : null))}
    </>
  );
}

export function Toast({ text, good, onClose }: { text: string | null; good?: boolean; onClose: () => void }) {
  if (!text) return null;
  return (
    <div className={`cx-toast${good ? ' good' : ''}`} role={good ? 'status' : 'alert'}>
      <Icon name={good ? 'check' : 'alert'} /><span>{text}</span>
      <button type="button" className="cx-btn plain icon small" aria-label="Close this message" onClick={onClose}><Icon name="close" size={14} /></button>
    </div>
  );
}

/** The height left between the top of a box and the bottom of the window, so a board scrolls inside itself and its scrollbar is always in view. */
export function useFillHeight(min = 380) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>();
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => {
      if (!el.offsetParent) return;                                   // the screen is not in front
      let scrolled = 0;
      for (let p = el.parentElement; p; p = p.parentElement) scrolled += p.scrollTop;
      const next = Math.max(min, Math.round(window.innerHeight - el.getBoundingClientRect().top - scrolled - 16));
      setHeight((old) => (old !== undefined && Math.abs(old - next) < 2 ? old : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (el.parentElement) watch.observe(el.parentElement);
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); };
  });
  return { box, height };
}
