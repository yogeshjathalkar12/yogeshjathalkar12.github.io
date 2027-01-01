import PasswordInput from '../../components/PasswordInput';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { requireSession } from '../../lib/session';
import { fieldInputStyle, fieldLabelStyle, primaryBtnStyle } from '../../components/crm/Modal';
import { toolApiBase } from '../../lib/config';
import { Link } from 'react-router-dom';
import Ask from '../../components/Ask';
import { relativeTime } from '../../lib/crmHelpers';

const WHATSAPP_API = toolApiBase('whatsapp');

// Where each value is found at Meta.
const FIELDS = {
  label: ['Name in Raptor', 'For you only, such as “Sales number”.'],
  phone: ['Phone number ID', 'A long number, not the phone number itself. In your Meta app: WhatsApp, then API setup.'],
  waba: ['WhatsApp Business account ID', 'On the same page, just below it.'],
  token: ['Permanent access token', 'In Meta Business settings: Users, then System users, then Generate token. Tick whatsapp_business_messaging and whatsapp_business_management. The token on the API setup page stops working after a day.'],
  secret: ['App secret', 'In your Meta app: App settings, then Basic. Without it Raptor cannot receive replies or the word STOP.'],
  catalog: ['Product catalog ID (optional)', 'Only if you send products from a Meta catalog.'],
} as const;

export default function WaConnectionSetup() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // With a number already connected the form stays closed until "Add another number" is pressed.
  const [showForm, setShowForm] = useState(false);

  const [label, setLabel] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [savingToken, setSavingToken] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appSecret, setAppSecret] = useState('');
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [secretNote, setSecretNote] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState('');

  const [heard, setHeard] = useState<Record<string, string | null>>({});       // when a message last came in on each number
  const [removing, setRemoving] = useState('');
  const [note, setNote] = useState<Record<string, string>>({});
  const [editingCatalogId, setEditingCatalogId] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchAccounts();
    fetchVerifyToken();
  }, []);

  async function fetchVerifyToken() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    try {
      const resp = await fetch(`${WHATSAPP_API}/webhook-info`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (resp.ok) setVerifyToken((await resp.json()).verify_token || '');
    } catch { /* the address above is still shown */ }
  }

  async function fetchAccounts() {
    try {
      const { data, error } = await supabase
        .from('whatsapp_accounts')
        .select('id, label, phone_number_id, daily_cap, warmup_target, business_hours_start, business_hours_end, timezone, catalog_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAccounts(data || []);
      const last = await Promise.all((data || []).map(async (a) => {
        const { data: row, error: failed } = await supabase.from('whatsapp_events').select('created_at').eq('account_id', a.id).eq('direction', 'inbound').order('created_at', { ascending: false }).limit(1);
        return [a.id, failed ? undefined : row?.[0]?.created_at || null] as const;
      }));
      setHeard(Object.fromEntries(last.filter(([, at]) => at !== undefined)) as Record<string, string | null>);
    } catch (err) {
      console.error('Failed to load WhatsApp accounts:', err);
      setError('Your numbers could not be loaded. Try again in a minute.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !phoneNumberId.trim() || !wabaId.trim() || !accessToken.trim()) { setError('Fill in the name, both IDs and the access token.'); return; }
    setSaving(true);
    setError(null);
    try {
      const session = await requireSession();

      const resp = await fetch(`${WHATSAPP_API}/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          label: label.trim(),
          phone_number_id: phoneNumberId.trim(),
          waba_id: wabaId.trim(),
          access_token: accessToken.trim(),
          app_secret: appSecret.trim() || null,
          catalog_id: catalogId.trim() || null,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || `Could not save this account (${resp.status}).`);
      }

      setLabel('');
      setPhoneNumberId('');
      setWabaId('');
      setAccessToken('');
      setAppSecret('');
      setCatalogId('');
      setShowForm(false);
      fetchAccounts();
    } catch (err: any) {
      setError(err.message || 'Could not save this account.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSecret(accountId: string) {
    setSecretNote(null);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const resp = await fetch(`${WHATSAPP_API}/accounts/${accountId}/app-secret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ app_secret: (secrets[accountId] || '').trim() }),
    });
    const body = await resp.json().catch(() => ({}));
    setSecretNote(resp.ok ? 'Saved. Replies and STOP messages from this number can now be received.' : body.detail || 'Could not save it.');
    if (resp.ok) setSecrets((prev) => ({ ...prev, [accountId]: '' }));
  }

  /** A new token for a number whose old one stopped working. Meta checks it first; chats, broadcasts and sequences stay. */
  async function handleSaveToken(accountId: string) {
    setSavingToken(accountId);
    setNote((n) => ({ ...n, [accountId]: '' }));
    try {
      const session = await requireSession();
      const resp = await fetch(`${WHATSAPP_API}/accounts/${accountId}/access-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ access_token: (tokens[accountId] || '').trim() }),
      });
      const body = await resp.json().catch(() => ({}));
      setNote((n) => ({ ...n, [accountId]: resp.ok ? 'New token saved. Meta accepted it, so this number can send again.' : body.detail || 'Could not save it.' }));
      if (resp.ok) setTokens((prev) => ({ ...prev, [accountId]: '' }));
    } catch (err: any) {
      setNote((n) => ({ ...n, [accountId]: err.message || 'Could not save it.' }));
    } finally {
      setSavingToken('');
    }
  }

  async function handleSaveCatalogId(accountId: string) {
    const value = (editingCatalogId[accountId] ?? '').trim();
    // catalog_id isn't a secret (it's just a Meta Commerce Catalog reference,
    // not a credential), so this is a plain RLS-protected Supabase update —
    // no need to route it through the backend like the access_token is.
    const { error: failed } = await supabase.from('whatsapp_accounts').update({ catalog_id: value || null }).eq('id', accountId);
    setNote((n) => ({ ...n, [accountId]: failed ? 'Could not save the catalog ID. Try again.' : 'Catalog ID saved.' }));
    fetchAccounts();
  }

  async function handleRemove(id: string) {
    setRemoving('');
    const { error: failed } = await supabase.from('whatsapp_accounts').delete().eq('id', id);
    if (failed) setNote((n) => ({ ...n, [id]: 'It could not be removed, because broadcasts, sequences or chats still belong to it. Nothing was changed.' }));
    fetchAccounts();
  }

  const formCard = (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>{accounts.length > 0 ? 'Add another WhatsApp number' : 'Connect a WhatsApp number'}</div>
        <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-label">{FIELDS.label[0]}</label>
            <input id="wa-label" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-label-help" value={label} onChange={(e) => setLabel(e.target.value)} />
            <div id="wa-label-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.label[1]}</div>
          </div>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-phone">{FIELDS.phone[0]}</label>
            <input id="wa-phone" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-phone-help" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} />
            <div id="wa-phone-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.phone[1]}</div>
          </div>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-waba">{FIELDS.waba[0]}</label>
            <input id="wa-waba" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-waba-help" value={wabaId} onChange={(e) => setWabaId(e.target.value)} />
            <div id="wa-waba-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.waba[1]}</div>
          </div>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-token">{FIELDS.token[0]}</label>
            <PasswordInput id="wa-token" type="password" autoComplete="new-password" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-token-help" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} />
            <div id="wa-token-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.token[1]}</div>
          </div>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-secret">{FIELDS.secret[0]}</label>
            <PasswordInput id="wa-secret" type="password" autoComplete="new-password" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-secret-help" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} />
            <div id="wa-secret-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.secret[1]}</div>
          </div>
          <div>
            <label style={fieldLabelStyle} htmlFor="wa-catalog">{FIELDS.catalog[0]}</label>
            <input id="wa-catalog" style={{ ...fieldInputStyle, marginBottom: '0.3rem' }} aria-describedby="wa-catalog-help" value={catalogId} onChange={(e) => setCatalogId(e.target.value)} />
            <div id="wa-catalog-help" style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.5 }}>{FIELDS.catalog[1]}</div>
          </div>
          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={saving}>
            {saving ? 'Connecting…' : 'Connect'}
          </button>
          {accounts.length > 0 && (
            <button type="button" style={{ ...primaryBtnStyle, background: 'transparent', border: '1px solid var(--border)', color: 'var(--white)' }} onClick={() => { setShowForm(false); setError(null); }}>
              Cancel
            </button>
          )}
        </form>
      </div>
  );

  const accountList = (
    <>
      {(
        <div style={{ fontSize: '0.84rem', color: 'var(--dim)', lineHeight: 1.7, marginBottom: '1rem', overflowWrap: 'anywhere' }}>
          <b style={{ color: 'var(--white)' }}>To receive replies and STOP</b>, paste these two into your Meta app under WhatsApp, Configuration, Webhook, and subscribe to “messages”.
          <div>Callback URL: <code style={{ userSelect: 'all' }}>{WHATSAPP_API}/webhook</code></div>
          <div>Verify token: <code style={{ userSelect: 'all' }}>{verifyToken || 'could not be read, load this page again'}</code></div>
          {secretNote && <div style={{ marginTop: '0.4rem' }}>{secretNote}</div>}
        </div>
      )}
      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>
        Your connected numbers
      </div>
      {loading ? (
        <div style={{ color: 'var(--dim)', fontSize: '0.8rem' }}>Loading…</div>
      ) : accounts.length === 0 ? (
        <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No numbers connected yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
          {accounts.map((a) => (
            <div key={a.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.8rem', marginBottom: '0.7rem' }}>
                <div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>{a.label}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.6 }}>
                    Up to {a.daily_cap} broadcast and sequence messages a day now{a.warmup_target > a.daily_cap ? `, growing to ${a.warmup_target}` : ''}. Sends between {a.business_hours_start}:00 and {a.business_hours_end}:00 ({a.timezone}).
                    {a.id in heard && <div>{heard[a.id] ? `Last message received ${relativeTime(heard[a.id] as string)}.` : 'No message received yet. Write to this number from your own phone to check that replies arrive.'}</div>}
                  </div>
                </div>
                <button
                  onClick={() => setRemoving(a.id)}
                  style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
                >
                  Remove
                </button>
              </div>
              {removing === a.id && <div style={{ marginBottom: '0.8rem' }}><Ask label="Remove this number?" yes="Remove" onYes={() => handleRemove(a.id)} onNo={() => setRemoving('')}>Remove “{a.label}” from Raptor? Nothing goes out from it or comes in any more, and its broadcasts, sequences, replies and chats in Raptor go with it. This cannot be undone.</Ask></div>}
              {note[a.id] && <div role="status" style={{ fontSize: '0.8rem', color: 'var(--dim)', marginBottom: '0.6rem' }}>{note[a.id]}</div>}
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                <PasswordInput className="cx-input" style={{ flex: 1 }} type="password" autoComplete="new-password" aria-label="New access token" placeholder="New access token (if sending has stopped)"
                  value={tokens[a.id] || ''} onChange={(e) => setTokens((prev) => ({ ...prev, [a.id]: e.target.value }))} />
                <button type="button" className="cx-btn small" onClick={() => handleSaveToken(a.id)} disabled={savingToken === a.id || !(tokens[a.id] || '').trim()}>{savingToken === a.id ? 'Checking…' : 'Save token'}</button>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                <PasswordInput className="cx-input" style={{ flex: 1 }} type="password" autoComplete="new-password" aria-label="New app secret" placeholder="New app secret (only if it changed)"
                  value={secrets[a.id] || ''} onChange={(e) => setSecrets((prev) => ({ ...prev, [a.id]: e.target.value }))} />
                <button type="button" className="cx-btn small" onClick={() => handleSaveSecret(a.id)} disabled={!(secrets[a.id] || '').trim()}>Save secret</button>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  style={{ ...fieldInputStyle, marginBottom: 0, flex: 1, fontSize: '0.72rem' }}
                  aria-label="Product catalog ID" placeholder="Product catalog ID (optional)"
                  value={editingCatalogId[a.id] ?? a.catalog_id ?? ''}
                  onChange={(e) => setEditingCatalogId((prev) => ({ ...prev, [a.id]: e.target.value }))}
                />
                <button
                  onClick={() => handleSaveCatalogId(a.id)}
                  style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', flexShrink: 0 }}
                >
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div>
      <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.4rem', maxWidth: 900 }}>
        Raptor sends from your own WhatsApp Business number, connected directly to Meta. You need a Meta app with WhatsApp added and a number that is not in use in the WhatsApp app on a phone.
        The <Link className="cx-link" to="/whatsapp/guide">Guide</Link> shows each step. Your token is encrypted before it is stored.
      </div>

      {loading ? (
        <div style={{ color: 'var(--dim)', fontSize: '0.8rem' }}>Loading…</div>
      ) : accounts.length > 0 ? (
        <>
          {accountList}
          <div style={{ height: '1.4rem' }} />
          {showForm ? formCard : (
            <button type="button" style={{ ...primaryBtnStyle, background: 'transparent', border: '1px solid var(--border)', color: 'var(--white)' }} onClick={() => setShowForm(true)}>
              + Add another WhatsApp number
            </button>
          )}
        </>
      ) : (
        <>
          {formCard}
          {accountList}
        </>
      )}
    </div>
  );
}
