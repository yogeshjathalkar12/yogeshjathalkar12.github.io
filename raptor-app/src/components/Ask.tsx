import type { ReactNode } from 'react';

// A question in the page before something that cannot be taken back. The safe answer has the focus.
export default function Ask({ label, children, yes, no = 'Cancel', onYes, onNo }: { label: string; children: ReactNode; yes: string; no?: string; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alertdialog" aria-label={label} style={{ marginTop: '0.8rem', border: '1px solid var(--amber, #b7791f)', borderRadius: 8, padding: '0.8rem 1rem' }}>
      <div style={{ marginBottom: '0.6rem', fontSize: '0.86rem', lineHeight: 1.6 }}>{children}</div>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button type="button" className="cx-btn" autoFocus onClick={onNo}>{no}</button>
        <button type="button" className="cx-btn primary" onClick={onYes}>{yes}</button>
      </div>
    </div>
  );
}
