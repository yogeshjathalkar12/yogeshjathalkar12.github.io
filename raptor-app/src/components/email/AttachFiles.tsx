import { useRef, useState } from 'react';
import { RELEASED } from '../../lib/released';
import { supabase } from '../../lib/supabaseClient';
import { MAX_FILES, removeRelayFiles, sizeText, uploadRelayFile, type RelayFile } from '../../lib/relayAttachments';

// Files that go with every email of a sequence step, trigger or follow-up. They are uploaded to the person's own private folder; the desktop app (or the server) sends
// them with each email, and an email never goes out without them. A file removed here is deleted at once only if it was added in this same form: a saved step may
// still have emails waiting that use its files (the server clears files nothing refers to any more).
export default function AttachFiles({ files, onChange, accountProvider }: { files: RelayFile[]; onChange: (files: RelayFile[]) => void; accountProvider?: string }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const addedHere = useRef(new Set<string>());
  const canAttach = accountProvider === 'desktop' || (RELEASED.serverFiles && accountProvider === 'smtp');

  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setBusy(true);
    setNote('');
    const { data } = await supabase.auth.getUser();
    const result = data.user ? await uploadRelayFile(data.user.id, picked, files) : { error: 'Sign in again to add a file.' };
    if (result.file) {
      addedHere.current.add(result.file.path);
      onChange([...files, result.file]);
    } else {
      setNote(result.error || '');
    }
    setBusy(false);
  }

  async function drop(file: RelayFile) {
    onChange(files.filter((f) => f.path !== file.path));
    if (addedHere.current.has(file.path)) await removeRelayFiles([file]).catch(() => undefined);
  }

  if (!RELEASED.flowFiles) return null;
  return (
    <div style={{ fontSize: '0.78rem', lineHeight: 1.6, margin: '0 0 0.8rem' }} data-testid="attach-files">
      <strong>Files to attach (optional)</strong>
      {!canAttach && <div style={{ color: 'var(--text-dim)' }}>This account cannot carry files, so none can be added.</div>}
      {accountProvider === 'smtp' && <div style={{ color: 'var(--text-dim)' }}>Sent from the server: about 600 KB of files in all. For bigger files, send through your desktop app.</div>}
      {files.map((f) => (
        <div key={f.path}>{f.name} <span style={{ color: 'var(--text-dim)' }}>{sizeText(f.size)}</span>{' '}
          <button type="button" onClick={() => drop(f)} style={{ fontSize: '0.8rem' }}>Remove</button></div>
      ))}
      {canAttach && files.length < MAX_FILES && (
        <label style={{ display: 'inline-block', cursor: busy ? 'wait' : 'pointer', textDecoration: 'underline' }}>
          {busy ? 'Adding...' : '+ Add a file'}
          <input type="file" style={{ display: 'none' }} disabled={busy} onChange={add} />
        </label>
      )}
      {note && <div style={{ color: '#f44336' }}>{note}</div>}
    </div>
  );
}
