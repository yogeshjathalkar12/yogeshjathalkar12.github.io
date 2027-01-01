import { useState } from 'react';
import { saveMemberName } from '../../lib/team';
import { shortName } from '../../lib/memberNames';
import { fieldInputStyle } from '../crm/Modal';

// A teammate's name with a way to change it: everybody their own, the owner and admins anybody's.
export default function MemberName({ userId, email, canEdit }: { userId: string; email: string; canEdit: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { await saveMemberName(userId, text || ''); setText(null); } catch (e: any) { setError(e.message || 'The name could not be saved.'); }
    setBusy(false);
  }
  if (text === null) {
    return (
      <span>
        <b style={{ fontWeight: 600 }}>{shortName(email)}</b>{' '}
        {canEdit && <button type="button" className="cx-link" style={{ background: 'none', border: 0, padding: '0 4px', color: 'var(--purple)', font: 'inherit', fontSize: '0.8rem', cursor: 'pointer' }}
          aria-label={`Change the name of ${shortName(email)}`} onClick={() => setText(shortName(email))}>Change name</button>}
      </span>
    );
  }
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <input autoFocus aria-label="Name shown to the team" maxLength={60} style={{ ...fieldInputStyle, marginBottom: 0, width: 190 }} value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { e.stopPropagation(); setText(null); } }} />
      <button type="button" className="cx-btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save'}</button>
      <button type="button" className="cx-btn small plain" disabled={busy} onClick={() => setText(null)}>Cancel</button>
      {error && <span role="alert" style={{ color: 'var(--red)', fontSize: '0.8rem' }}>{error}</span>}
    </span>
  );
}
