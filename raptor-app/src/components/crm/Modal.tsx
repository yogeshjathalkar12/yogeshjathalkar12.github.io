import type React from 'react';
import type { ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}

export default function Modal({ open, onClose, title, children, width = 440 }: ModalProps) {
  if (!open) return null;

  return (
    // Closes only via the ✕ button - a stray click on the dimmed area must not
    // throw away a half-filled form.
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3000,
        background: 'rgba(15,12,25,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
    >
      <div
        className="crm-modal-box"
        role="dialog"
        aria-label={title || 'Dialog'}
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          maxWidth: width,
          width: '100%',
          padding: '1.5rem 1.6rem',
          maxHeight: '90vh',
          overflowY: 'auto',
          position: 'relative',
          borderRadius: '12px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            position: 'absolute',
            top: '0.9rem',
            right: '0.9rem',
            width: 30,
            height: 30,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            border: 'none',
            borderRadius: 8,
            color: 'var(--dim)',
            cursor: 'pointer',
            fontSize: '1.05rem',
            lineHeight: 1,
          }}
        >
          ✕
        </button>
        {title && (
          <div
            style={{
              fontSize: '1.15rem',
              fontWeight: 650,
              letterSpacing: '-0.005em',
              color: 'var(--white)',
              margin: '0 2rem 1.2rem 0',
            }}
          >
            {title}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

// Shared field styles so every form across the CRM looks the same.
export const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.82rem',
  fontWeight: 500,
  color: 'var(--white)',
  marginBottom: '0.35rem',
};

export const fieldInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.8rem',
  background: 'var(--surface2)',
  border: '1px solid var(--border)',
  color: 'var(--white)',
  fontFamily: 'inherit',
  fontSize: '0.9rem',
  borderRadius: '6px',
  marginBottom: '1.1rem',
};

export const primaryBtnStyle: React.CSSProperties = {
  padding: '0.65rem 1rem',
  background: '#7c3aed',
  color: '#fff',
  border: 'none',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.88rem',
  fontWeight: 500,
  borderRadius: '6px',
  flex: 1,
};

export const ghostBtnStyle: React.CSSProperties = {
  padding: '0.65rem 1rem',
  background: 'transparent',
  color: 'var(--white)',
  border: '1px solid var(--border)',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.88rem',
  fontWeight: 500,
  borderRadius: '6px',
  flex: 1,
};

// the same buttons at their natural size, for toolbars and rows (the two above stretch to share a dialog's bottom bar)
export const toolBtnStyle: React.CSSProperties = { ...ghostBtnStyle, flex: 'none', padding: '0.45rem 0.75rem', textDecoration: 'none', whiteSpace: 'nowrap' };
export const toolPrimaryStyle: React.CSSProperties = { ...primaryBtnStyle, flex: 'none', padding: '0.55rem 1rem', whiteSpace: 'nowrap' };
