import { useState } from 'react';
import { toolApiBase } from '../../lib/config';
import { requireSession } from '../../lib/session';
import type { HeaderMedia } from '../../lib/waTemplateMedia';

// One test of a template, to a number you type (your own phone).
export default function WaTest({ accountId, name, language, usesName, media }: { accountId: string; name: string; language: string; usesName: boolean; media: HeaderMedia | null }) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const session = await requireSession();
      const resp = await fetch(`${toolApiBase('whatsapp')}/send-now`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ account_id: accountId, phone: phone.replace(/\D/g, ''), template: { name, language, params: usesName ? ['Priya'] : [], ...(media ? { media } : {}) } }),
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(out.detail || `The test could not be sent (${resp.status}).`);
      setNote({ ok: true, text: 'Sent. It is an ordinary message, so Meta counts it.' });
    } catch (err: any) {
      setNote({ ok: false, text: err.message || 'Could not reach the server. Try again in a minute.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <input className="cx-input" style={{ flex: '0 1 230px' }} inputMode="tel" aria-label="Number for the test" placeholder="Your number, such as 919876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button type="button" className="cx-btn" disabled={busy || !name || phone.replace(/\D/g, '').length < 8} onClick={send}>{busy ? 'Sending…' : 'Send a test'}</button>
      {note && <span role="status" style={{ fontSize: '0.8rem', color: note.ok ? 'var(--dim)' : 'var(--red)' }}>{note.text}</span>}
    </div>
  );
}
