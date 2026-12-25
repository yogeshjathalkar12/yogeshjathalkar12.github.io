import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import { toolApiBase } from '../../lib/config';

const WHATSAPP_API = toolApiBase('whatsapp');

export default function WaConnectionSetup() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // With a number already connected the form stays closed until "Add another number" is pressed.
  const [showForm, setShowForm] = useState(false);

  const [label, setLabel] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appSecret, setAppSecret] = useState('');
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [secretNote, setSecretNote] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState('');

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
        .select('id, label, phone_number_id, daily_cap, warmup_target, catalog_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAccounts(data || []);
    } catch (err) {
      console.error('Failed to load WhatsApp accounts:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !phoneNumberId.trim() || !wabaId.trim() || !accessToken.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not signed in.');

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

  async function handleSaveCatalogId(accountId: string) {
    const value = (editingCatalogId[accountId] ?? '').trim();
    // catalog_id isn't a secret (it's just a Meta Commerce Catalog reference,
    // not a credential), so this is a plain RLS-protected Supabase update —
    // no need to route it through the backend like the access_token is.
    await supabase.from('whatsapp_accounts').update({ catalog_id: value || null }).eq('id', accountId);
    fetchAccounts();
  }

  async function handleRemove(id: string) {
    if (!confirm('Remove this WhatsApp account? Its broadcasts, sequences, and contacts stay but stop sending.')) return;
    await supabase.from('whatsapp_accounts').delete().eq('id', id);
    fetchAccounts();
  }

  const formCard = (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>{accounts.length > 0 ? 'Add another WhatsApp number' : 'Connect a WhatsApp number'}</div>
        <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Label (e.g. Raptor outreach)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <input style={fieldInputStyle} placeholder="Phone Number ID" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} />
          <input style={fieldInputStyle} placeholder="WhatsApp Business Account ID" value={wabaId} onChange={(e) => setWabaId(e.target.value)} />
          <input style={fieldInputStyle} placeholder="Access Token" type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} />
          <input style={fieldInputStyle} placeholder="App Secret of your Meta app (needed for replies and STOP)" type="password" autoComplete="new-password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} />
          <input style={fieldInputStyle} placeholder="Commerce Catalog ID (optional — enables product messages)" value={catalogId} onChange={(e) => setCatalogId(e.target.value)} />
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
      {accounts.length > 0 && (
        <div style={{ fontSize: '0.78rem', color: 'var(--dim)', marginBottom: '1rem' }}>
          To receive replies and STOP, set this in your Meta app under WhatsApp, Configuration, Webhook, and subscribe to “messages”.
          <div>Callback URL: <code style={{ userSelect: 'all' }}>{WHATSAPP_API}/webhook</code></div>
          <div>Verify token: <code style={{ userSelect: 'all' }}>{verifyToken || 'not set on the server'}</code></div>
          {secretNote && <div style={{ marginTop: '0.4rem' }}>{secretNote}</div>}
        </div>
      )}
      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>
        {accounts.length > 0 ? 'Your connected numbers' : 'Connected Numbers'}
      </div>
      {loading ? (
        <div style={{ color: 'var(--dim)', fontSize: '0.8rem' }}>Loading…</div>
      ) : accounts.length === 0 ? (
        <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No numbers connected yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
          {accounts.map((a) => (
            <div key={a.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
                <div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>{a.label}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>cap {a.daily_cap}/day, ramping to {a.warmup_target}</div>
                </div>
                <button
                  onClick={() => handleRemove(a.id)}
                  style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
                >
                  Remove
                </button>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                <input className="cx-input" style={{ flex: 1 }} type="password" autoComplete="new-password" placeholder="Meta App Secret (for replies and STOP)"
                  value={secrets[a.id] || ''} onChange={(e) => setSecrets((prev) => ({ ...prev, [a.id]: e.target.value }))} />
                <button type="button" className="cx-btn small" onClick={() => handleSaveSecret(a.id)} disabled={!(secrets[a.id] || '').trim()}>Save secret</button>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  style={{ ...fieldInputStyle, marginBottom: 0, flex: 1, fontSize: '0.72rem' }}
                  placeholder="Commerce Catalog ID (optional)"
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
        Connect your own Meta WhatsApp Cloud API app — phone_number_id, WABA ID, and access token from your own Meta Business Manager. Your token is encrypted before it's stored. No shared number, no shared reputation.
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
