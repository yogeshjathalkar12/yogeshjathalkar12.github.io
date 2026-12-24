import type React from 'react';
import { type ReactNode, useEffect, useRef } from 'react';
import Icon from './Icon';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
  /** A record's window: full height at the right-hand side, its own header (first child), and the buttons in a bar that is always in view. */
  side?: boolean;
  footer?: ReactNode;
}

export default function Modal({ open, onClose, title, children, width = 480, side = false, footer }: ModalProps) {
  const box = useRef<HTMLDivElement>(null);
  // the keyboard starts inside the window, and goes back to where it was afterwards
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    return () => { if (before?.isConnected) before.focus?.(); };
  }, [open]);
  if (!open) return null;

  // Closes only via the ✕ button - a stray click on the dimmed area must not throw away a half-filled form.
  const close = <button type="button" className="cx-btn plain icon close" onClick={onClose} aria-label="Close" title="Close"><Icon name="close" /></button>;
  return (
    <div className={`cx-scrim${side ? ' side' : ''}`}>
      <div ref={box} tabIndex={-1} className={`crm-modal-box${side ? ' cx-drawer' : ''}`} role="dialog" aria-modal="true" aria-label={title || 'Dialog'} style={{ maxWidth: width }}>
        {side ? <div className="body">{children}</div> : <>{title && <div className="title">{title}</div>}{children}</>}
        {side && footer && <div className="foot">{footer}</div>}
        {close}
      </div>
    </div>
  );
}

// Shared field styles so every form across the CRM looks the same.
export const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.81rem',
  fontWeight: 500,
  color: 'var(--dim)',
  marginBottom: '0.3rem',
};

export const fieldInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.5rem 0.7rem',
  minHeight: 36,
  background: 'var(--surface2)',
  border: '1px solid var(--border)',
  color: 'var(--white)',
  fontFamily: 'inherit',
  fontSize: '0.86rem',
  borderRadius: '7px',
  marginBottom: '0.9rem',
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: '0.55rem 1rem',
  background: '#7c3aed',
  color: '#fff',
  border: 'none',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.85rem',
  fontWeight: 500,
  borderRadius: '7px',
  flex: 1,
};

export const ghostBtnStyle: React.CSSProperties = {
  padding: '0.55rem 1rem',
  background: 'transparent',
  color: 'var(--white)',
  border: '1px solid var(--border)',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.85rem',
  fontWeight: 500,
  borderRadius: '7px',
  flex: 1,
};

// the same buttons at their natural size, for toolbars and rows (the two above stretch to share a dialog's bottom bar)
export const toolBtnStyle: React.CSSProperties = { ...ghostBtnStyle, flex: 'none', padding: '0.42rem 0.75rem', fontSize: '0.82rem', textDecoration: 'none', whiteSpace: 'nowrap' };
export const toolPrimaryStyle: React.CSSProperties = { ...primaryBtnStyle, flex: 'none', padding: '0.5rem 0.9rem', fontSize: '0.82rem', whiteSpace: 'nowrap' };
