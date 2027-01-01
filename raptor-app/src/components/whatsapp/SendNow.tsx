import { useState } from 'react';
import { fieldInputStyle, fieldLabelStyle } from '../crm/Modal';
import TemplateMedia from './TemplateMedia';
import type { HeaderMedia } from '../../lib/waTemplateMedia';

export interface SendNowBody {
  account_id: string;
  phone: string;
  text?: string;
  template?: { name: string; language: string; params: string[]; media?: HeaderMedia };
}

interface Props {
  accountId: string;
  /** The number when it is known already (a chat whose 24 hours are over). */
  phone?: string;
  /** Sends it through the server, right away (POST /send-now). Throws an Error with a plain-words message when it cannot. */
  onSend: (body: SendNowBody) => Promise<void>;
}

const noteStyle = { fontSize: '0.86rem', color: 'var(--dim)', lineHeight: 1.6 } as const;

// One WhatsApp message, delivered immediately to one number. Free text works only if the person wrote to you in the last 24 hours (WhatsApp's
// rule); an approved template works at any time.
export default function SendNow({ accountId, phone: known, onSend }: Props) {
  const [phone, setPhone] = useState(known || '');
  const [mode, setMode] = useState<'text' | 'template'>(known ? 'template' : 'text');
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [language, setLanguage] = useState('en_US');
  const [params, setParams] = useState<string[]>([]);
  const [media, setMedia] = useState<HeaderMedia | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const ready = accountId && phone.replace(/\D/g, '').length >= 8 && (mode === 'text' ? text.trim() : name.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await onSend({
        account_id: accountId, phone,
        ...(mode === 'text' ? { text: text.trim() } : { template: { name: name.trim(), language: language.trim() || 'en_US', params: params.map((p) => p.trim()), ...(media ? { media } : {}) } }),
      });
      setMessage({ ok: true, text: 'Sent.' });
      setText('');
    } catch (err: any) {
      setMessage({ ok: false, text: err.message || 'Could not send the message.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label style={fieldLabelStyle}>Phone number, with country code</label>
      <input style={fieldInputStyle} inputMode="tel" placeholder="2348031234567" value={phone} readOnly={!!known} onChange={(e) => setPhone(e.target.value)} />
      <label style={fieldLabelStyle}>What to send</label>
      <select style={fieldInputStyle} value={mode} onChange={(e) => setMode(e.target.value as 'text' | 'template')}>
        <option value="text">Your own words (only if they wrote to you in the last 24 hours)</option>
        <option value="template">An approved template (works any time)</option>
      </select>
      {mode === 'text' ? (
        <>
          <label style={fieldLabelStyle}>Message</label>
          <textarea style={{ ...fieldInputStyle, minHeight: 90, resize: 'vertical' }} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)} />
        </>
      ) : (
        <>
          <label style={fieldLabelStyle}>Template name, exactly as in WhatsApp Manager</label>
          <input style={fieldInputStyle} placeholder="order_ready" value={name} onChange={(e) => setName(e.target.value)} />
          <label style={fieldLabelStyle}>Language</label>
          <input style={{ ...fieldInputStyle, maxWidth: 160 }} placeholder="en_US" value={language} onChange={(e) => setLanguage(e.target.value)} />
          {params.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
              <input style={fieldInputStyle} aria-label={`Value ${i + 1}`} placeholder={`Value for {{${i + 1}}}`} value={p} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="cx-btn plain small" onClick={() => setParams(params.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          {params.length < 10 && <button type="button" className="cx-btn plain small" style={{ marginBottom: 12 }} onClick={() => setParams([...params, ''])}>Add a value for the template</button>}
          <TemplateMedia value={media} onChange={setMedia} onBusy={setAdding} />
        </>
      )}
      <p style={{ ...noteStyle, margin: '0 0 12px' }}>People who opted out are never messaged.</p>
      {message && <div role={message.ok ? 'status' : 'alert'} style={{ ...noteStyle, marginBottom: 12, color: message.ok ? 'var(--green)' : 'var(--red)' }}>{message.text}</div>}
      <button type="submit" className="cx-btn primary" disabled={!ready || busy || adding}>{busy ? 'Sending…' : 'Send now'}</button>
    </form>
  );
}
