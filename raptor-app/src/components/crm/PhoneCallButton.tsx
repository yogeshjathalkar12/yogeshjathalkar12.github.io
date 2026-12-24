import { useEffect, useState, type CSSProperties } from 'react';
import { callViaProviderAvailable, phoneApi } from '../../lib/phoneProviders';

// "Call with phone" on a contact, a deal or a pipeline card: the company's own phone provider rings the person's phone first, then the contact.
// Shown only when a connection that can start calls exists (Calls > Phone) and the contact has a number; otherwise it renders nothing, so
// screens without a provider look exactly as before. The server does every check (plan, number, permissions) and says why in plain words.
export default function PhoneCallButton({ contactId, hasPhone, style, label = 'Call with phone' }: { contactId: string | null | undefined; hasPhone: boolean; style?: CSSProperties; label?: string }) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  useEffect(() => {
    let current = true;
    callViaProviderAvailable().then((ok) => { if (current) setAvailable(ok); });
    return () => { current = false; };
  }, []);
  useEffect(() => {
    if (!message) return undefined;
    const t = setTimeout(() => setMessage(null), 12000);
    return () => clearTimeout(t);
  }, [message]);

  if (!available || !contactId) return null;

  const call = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(true);
    setMessage(null);
    try {
      const r = await phoneApi.clickToCall({ contact_id: contactId });
      setMessage({ text: r.message, bad: false });
    } catch (err: any) {
      setMessage({ text: err.message || 'The call could not be started.', bad: true });
    }
    setBusy(false);
  };

  return (
    <>
      <button
        type="button" onClick={call} disabled={busy || !hasPhone}
        title={hasPhone ? 'Your phone provider rings you first, then this contact' : 'This contact has no phone number'}
        style={style || { fontSize: '0.78rem', padding: '0.3rem 0.6rem', flex: 1 }}
      >
        {busy ? 'Calling…' : label}
      </button>
      {message && (
        <div role={message.bad ? 'alert' : 'status'} style={{ flexBasis: '100%', fontSize: '0.8rem', lineHeight: 1.5, color: message.bad ? 'var(--red)' : 'var(--dim)' }}>{message.text}</div>
      )}
    </>
  );
}
