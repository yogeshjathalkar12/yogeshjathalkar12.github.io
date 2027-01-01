import { useEffect, useId, useRef, useState } from 'react';
import { ACCEPT, KIND_WORDS, mediaReady, removeHeaderMedia, uploadHeaderMedia, type HeaderMedia } from '../../lib/waTemplateMedia';
import { fieldLabelStyle } from '../crm/Modal';

interface Props {
  value: HeaderMedia | null;
  onChange: (media: HeaderMedia | null) => void;
  /** Tells the form to wait while the file is on its way. */
  onBusy?: (busy: boolean) => void;
}

const sizeText = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const noteStyle = { fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.6 } as const;

// The picture, video or PDF of an approved template that starts with one. Shown only once the database can keep it.
export default function TemplateMedia({ value, onChange, onBusy }: Props) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const addedHere = useRef(new Set<string>());                  // only a file added in this form is deleted when taken out: a saved one may still be needed
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    let alive = true;
    mediaReady().then((ok) => { if (alive) setReady(ok); }, () => undefined);
    return () => { alive = false; };
  }, []);

  function working(on: boolean) { setBusy(on); onBusy?.(on); }

  function takeOut() {
    if (value && addedHere.current.delete(value.path)) removeHeaderMedia(value).catch(() => undefined);
  }

  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    working(true);
    try {
      const media = await uploadHeaderMedia(file);
      takeOut();
      addedHere.current.add(media.path);
      onChange(media);
    } catch (err: any) {
      setProblem(err.message || 'The file could not be added.');
    } finally {
      working(false);
    }
  }

  if (!ready) return null;
  return (
    <div style={{ marginBottom: '1rem' }} data-testid="template-media">
      <label style={fieldLabelStyle} htmlFor={id}>Picture, video or PDF (only if your template starts with one)</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {value && <span style={{ fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{value.name} <span style={{ color: 'var(--dim)' }}>({KIND_WORDS[value.kind]}, {sizeText(value.size)})</span></span>}
        <button type="button" className="cx-btn small" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Adding…' : value ? 'Change' : 'Add a file'}</button>
        {value && !busy && <button type="button" className="cx-btn plain small" onClick={() => { takeOut(); onChange(null); }}>Remove</button>}
        <input id={id} ref={input} type="file" accept={ACCEPT} style={{ display: 'none' }} onChange={add} />
      </div>
      {problem && <div role="alert" style={{ ...noteStyle, color: 'var(--red)' }}>{problem}</div>}
      <div style={noteStyle}>It must be the same kind as in the template Meta approved. Pictures up to 5 MB, videos and PDFs up to 16 MB. Everybody gets the same file.</div>
    </div>
  );
}
