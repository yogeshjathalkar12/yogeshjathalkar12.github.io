import { useState } from 'react';
import { toolApiBase } from '../../lib/config';
import { requireSession } from '../../lib/session';

// "Send me a test": the email as somebody would get it, to the signed-in person's own address only. Nothing counts and nothing is tracked.
export default function SendTest({ accountId, subject, body, files, small }: { accountId: string; subject: string; body: string; files?: unknown[] | null; small?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = !!subject.trim() && !!body.trim();

  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const session = await requireSession();
      const resp = await fetch(`${toolApiBase('email')}/accounts/${accountId}/test-email`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ subject, body_html: body, attachments: files?.length ? files : undefined }),
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(out.detail || `The test could not be sent (${resp.status}).`);
      setNote({ ok: true, text: out.through_pc ? `On its way to ${out.sent_to}. Your PC sends it, so Raptor must be open there.` : `Sent to ${out.sent_to}. Look in spam too.` });
    } catch (err: any) {
      setNote({ ok: false, text: err.message || 'Could not reach the server. Try again in a minute.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" className={`cx-btn${small ? ' small' : ''}`} disabled={busy || !ready || !accountId} title={ready ? 'Goes only to your own address' : 'Write the subject and the email first'} onClick={send}>{busy ? 'Sending…' : 'Send me a test'}</button>
      {note && <span role="status" style={{ fontSize: '0.8rem', color: note.ok ? 'var(--dim)' : 'var(--red)' }}>{note.text}</span>}
    </div>
  );
}
