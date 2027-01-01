import PasswordInput from '../../components/PasswordInput';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrg } from '../../hooks/OrgContext';
import { useAuth } from '../../hooks/AuthContext';
import { fieldInputStyle, toolBtnStyle, toolPrimaryStyle } from '../../components/crm/Modal';
import { Needs, Page, Problem, body, card, heading, small, table, td, th } from '../../components/calls/bits';
import {
  COUNTRIES, PHONE_SQL, forgetProviderAvailability, STATUS_TEXT, TIME_ZONES, lengthText, missingFields, liveSettings, liveSetupText, phoneApi, setupText, transcriptText,
  type PhoneCall, type PhoneConnection, type ProviderInfo,
} from '../../lib/phoneProviders';

const BLANK = { id: '', provider: '', label: '', credentials: {} as Record<string, string>, settings: {} as Record<string, any>, default_country: 'IN', timezone: 'Asia/Kolkata', agent_number: '', caller_id: '', recording_consent: false };
type Form = typeof BLANK;

export default function CallsPhone() {
  const { isOwner } = useOrg();
  const me = useAuth().user?.id || '';
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [ready, setReady] = useState(true);
  const [connections, setConnections] = useState<PhoneConnection[] | null>(null);
  const [canManage, setCanManage] = useState(isOwner);
  const [calls, setCalls] = useState<PhoneCall[]>([]);
  const [installed, setInstalled] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [dial, setDial] = useState({ number: '', agent: '' });

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([phoneApi.providers(), phoneApi.connections()]);
      setProviders(p.providers); setReady(p.ready); setConnections(c.connections); setCanManage(c.can_manage);
      const list = await phoneApi.calls().catch((e) => { if (/relation|does not exist|phone_calls/i.test(e.message)) setInstalled(false); return { calls: [] as PhoneCall[] }; });
      setCalls(list.calls);
    } catch (e: any) {
      setConnections([]); setError(e.message);
      if (/phone_connections|relation|does not exist/i.test(e.message)) setInstalled(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const provider = providers.find((p) => p.name === form?.provider);
  const edit = (c: PhoneConnection) => setForm({ ...BLANK, id: c.id, provider: c.provider, label: c.label, settings: c.settings || {}, default_country: c.default_country, timezone: c.timezone, agent_number: c.agent_number || '', caller_id: c.caller_id || '', recording_consent: !!(c.settings || {}).recording_consent });

  const save = async () => {
    if (!form) return;
    const missing = missingFields(provider, form.credentials, !!form.id);
    if (missing.length) { setError(`Fill in ${missing.join(', ')}.`); return; }
    setBusy(true); setError(''); setNote('');
    const body = { provider: form.provider, label: form.label, credentials: form.credentials, settings: { ...form.settings, recording_consent: form.recording_consent }, default_country: form.default_country, timezone: form.timezone, agent_number: form.agent_number, caller_id: form.caller_id, active: true };
    try {
      if (form.id) await phoneApi.update(form.id, body); else await phoneApi.create(body);
      setForm(null); forgetProviderAvailability(); await load();
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const test = async (c: PhoneConnection) => {
    setError(''); setNote('Checking…');
    try { const r = await phoneApi.test(c.id); setNote(r.ok ? `OK: ${r.detail}` : `Not working: ${r.detail}`); } catch (e: any) { setNote(''); setError(e.message); }
  };
  const remove = async (c: PhoneConnection) => {
    if (!window.confirm(`Remove "${c.label || c.provider}" and its call list? Calls already written into the CRM stay.`)) return;
    try { await phoneApi.remove(c.id); forgetProviderAvailability(); await load(); } catch (e: any) { setError(e.message); }
  };
  const place = async () => {
    setBusy(true); setError(''); setNote('');
    try { const r = await phoneApi.clickToCall({ number: dial.number, agent_number: dial.agent || undefined }); setNote(r.message); await load(); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  if (!installed) return <Page><Needs file={PHONE_SQL} /></Page>;
  const canCall = (connections || []).some((c) => c.active && providers.find((p) => p.name === c.provider)?.click_to_call);

  return (
    <Page>
      <h1 className="ui-title">Phone provider</h1>
      <p className="ui-sub">Connect the phone service your company already uses. Every call it handles is filed on the contact in the CRM: who, when, how long, answered or missed.</p>
      <details style={{ ...small, margin: '-6px 0 16px' }}>
        <summary style={{ cursor: 'pointer' }}>How this works</summary>
        <p style={{ margin: '6px 0 0', maxWidth: 760 }}>When your provider recorded the call, a Raptor desktop app writes it down on that computer. Raptor never keeps the audio. You pay your phone provider as before; Raptor is not a phone company.</p>
      </details>
      <Problem text={error} />
      {note && <div role="status" style={{ ...small, color: 'var(--white)', margin: '6px 0' }}>{note}</div>}
      {!ready && <div style={{ ...small, ...card }}>Phone connections are not switched on for this server yet. Ask the Raptor team to set it up.</div>}

      {(connections || []).map((c) => {
        const info = providers.find((p) => p.name === c.provider);
        return (
          <div key={c.id} style={card}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <strong style={{ ...body, fontSize: '0.98rem', fontWeight: 600 }}>{c.label || info?.label || c.provider}</strong>
              <span style={small}>{info?.label}</span>
              <span style={{ ...small, marginLeft: 'auto' }}>{c.last_event_at ? `Last call heard ${new Date(c.last_event_at).toLocaleString()}` : 'No call heard yet'}</span>
            </div>
            {info && (
              <div style={{ ...small, margin: '8px 0' }}>
                {setupText(info, c.hook_url).split('{url}').join(c.hook_url)}
                <div style={{ marginTop: 6 }}>
                  <input readOnly value={c.hook_url} aria-label="Webhook address" onFocus={(e) => e.currentTarget.select()} style={{ ...fieldInputStyle, marginBottom: 0, fontSize: '0.84rem' }} />
                  <span style={{ display: 'block', marginTop: 4 }}>Keep this address private: anyone who has it can add calls to your list.</span>
                </div>
                {liveSetupText(c) && <div style={{ marginTop: 8, wordBreak: 'break-all' }}>{liveSetupText(c)}</div>}
              </div>
            )}
            {canManage && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {info && info.click_to_call && <button type="button" style={toolBtnStyle} onClick={() => test(c)}>Check keys</button>}
                <button type="button" style={toolBtnStyle} onClick={() => edit(c)}>Change</button>
                <button type="button" style={toolBtnStyle} onClick={() => remove(c)}>Remove</button>
              </div>
            )}
          </div>
        );
      })}

      {canManage && !form && ready && <button type="button" className="cx-btn primary" style={{ marginBottom: 14 }} onClick={() => setForm({ ...BLANK })}>Connect a phone provider</button>}
      {!canManage && !(connections || []).length && <div style={small}>Only an owner or admin can connect a phone provider.</div>}

      {form && (
        <div style={card}>
          <div style={heading}>{form.id ? 'Change connection' : 'Connect a phone provider'}</div>
          {!form.id && (
            <select aria-label="Provider" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value, credentials: {} })} style={fieldInputStyle}>
              <option value="">Choose your provider…</option>
              {providers.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}
            </select>
          )}
          {provider && (
            <>
              <div style={{ ...small, marginBottom: 10 }}>{provider.summary} <em>Written from the provider's documentation and not yet tried against a live account: make one test call and look for it below.</em></div>
              <input aria-label="Name" placeholder="A name for this connection (optional)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} style={fieldInputStyle} />
              {provider.credential_fields.map((f) => (
                <label key={f.name} style={{ display: 'block' }}>
                  <span style={small}>{f.label}{f.required ? '' : ' (optional)'}{f.secret && form.id ? ', leave empty to keep the saved one' : ''}</span>
                  <PasswordInput type={f.secret ? 'password' : 'text'} autoComplete="off" value={form.credentials[f.name] || ''} onChange={(e) => setForm({ ...form, credentials: { ...form.credentials, [f.name]: e.target.value } })} style={fieldInputStyle} />
                  {f.help && <span style={{ ...small, display: 'block', marginTop: -12, marginBottom: 12 }}>{f.help}</span>}
                </label>
              ))}
              {provider.setting_fields.map((f) => (
                <label key={f.name} style={{ display: 'block' }}>
                  <span style={small}>{f.label}{f.required ? '' : ' (optional)'}</span>
                  <input value={form.settings[f.name] ?? ''} onChange={(e) => setForm({ ...form, settings: { ...form.settings, [f.name]: e.target.value } })} style={fieldInputStyle} />
                  {f.help && <span style={{ ...small, display: 'block', marginTop: -12, marginBottom: 12 }}>{f.help}</span>}
                </label>
              ))}
              {provider.name === 'generic' && (
                <label style={{ display: 'block' }}>
                  <span style={small}>Which field of your provider's message is which (JSON). Example: {'{"provider_call_id":"call_id","direction":"type","status":"result","customer_number":"client","started_at":"start","duration_seconds":"duration","recording_url":"recording"}'}</span>
                  <textarea rows={5} value={form.settings.mappingText ?? JSON.stringify(form.settings.mapping || {}, null, 2)} onChange={(e) => { let mapping = form.settings.mapping; try { mapping = JSON.parse(e.target.value); } catch { /* keep typing */ } setForm({ ...form, settings: { ...form.settings, mappingText: e.target.value, mapping } }); }} style={{ ...fieldInputStyle, fontFamily: 'monospace', fontSize: '0.74rem' }} />
                </label>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select aria-label="Country" value={form.default_country} onChange={(e) => setForm({ ...form, default_country: e.target.value })} style={{ ...fieldInputStyle, width: 'auto' }}>
                  {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
                <select aria-label="Time zone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} style={{ ...fieldInputStyle, width: 'auto' }}>
                  {TIME_ZONES.map((z) => <option key={z}>{z}</option>)}
                </select>
              </div>
              <div style={{ ...small, marginBottom: 10 }}>The country is used to read numbers written without a country code. The time zone is used to read the times your provider sends.</div>
              {provider.click_to_call && (
                <>
                  <input aria-label="Your phone number" placeholder="Your own phone number (the provider rings it first)" value={form.agent_number} onChange={(e) => setForm({ ...form, agent_number: e.target.value })} style={fieldInputStyle} />
                  <input aria-label="Caller ID" placeholder="The number customers see (your provider's number)" value={form.caller_id} onChange={(e) => setForm({ ...form, caller_id: e.target.value })} style={fieldInputStyle} />
                </>
              )}
              {provider.recordings && (
                <label style={{ ...small, display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 12 }}>
                  <input type="checkbox" checked={form.recording_consent} onChange={(e) => setForm({ ...form, recording_consent: e.target.checked })} />
                  <span>The people on these calls are told the call is recorded (by my provider's announcement or my own process). Only then will a Raptor desktop app write down the recordings.</span>
                </label>
              )}
              {provider.live_audio && (
                <label style={{ ...small, display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 12 }}>
                  <input type="checkbox" disabled={!form.recording_consent} checked={!!form.settings.live_coaching && form.recording_consent} onChange={(e) => setForm({ ...form, settings: liveSettings(form.settings, e.target.checked, me) })} />
                  <span>
                    Hear calls while they happen, with coaching on screen. A call someone starts with Raptor is coached on their own computer; calls customers make to you go to the computer of whoever ticked this. Raptor has to be open there, with the Mobile Copilot relay switched on in Settings. Needs the box above.
                    {!!form.settings.live_coaching && form.settings.live_user_id !== me && <em style={{ display: 'block' }}>Incoming calls currently go to another person's computer. Untick and tick again to move them to yours.</em>}
                  </span>
                </label>
              )}
            </>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={toolPrimaryStyle} disabled={busy || !form.provider} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" style={toolBtnStyle} onClick={() => { setForm(null); setError(''); }}>Cancel</button>
          </div>
        </div>
      )}

      {canCall && (
        <div style={card}>
          <div style={heading}>Place a call</div>
          <div style={{ ...small, marginBottom: 8 }}>Your provider rings your phone first; when you answer it connects the customer. For a contact, use the Call button on their card.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input aria-label="Number to call" placeholder="Customer's number" value={dial.number} onChange={(e) => setDial({ ...dial, number: e.target.value })} style={{ ...fieldInputStyle, width: 220, marginBottom: 0 }} />
            <input aria-label="Your phone" placeholder="Your phone (if not saved)" value={dial.agent} onChange={(e) => setDial({ ...dial, agent: e.target.value })} style={{ ...fieldInputStyle, width: 220, marginBottom: 0 }} />
            <button type="button" style={toolPrimaryStyle} disabled={busy || !dial.number.trim()} onClick={place}>Call</button>
          </div>
        </div>
      )}

      <div style={card}>
        <div style={heading}>Calls from your phone provider</div>
        {!calls.length ? <div style={small}>Nothing yet. Once a connection is saved and its web address is set in your provider, calls show up here as they happen.</div> : (
          <table style={table}>
            <thead><tr><th style={th}>When</th><th style={th}>Number</th><th style={th}>Direction</th><th style={th}>Result</th><th style={th}>Length</th><th style={th}>Recording</th></tr></thead>
            <tbody>
              {calls.map((c) => (
                <tr key={c.id}>
                  <td style={td}>{c.started_at ? new Date(c.started_at).toLocaleString() : 'Not known'}</td>
                  <td style={td}>{c.contact_id ? <Link to={`/crm/contacts?open=${c.contact_id}`} style={{ color: 'var(--purple)' }}>{c.customer_number || 'Contact'}</Link> : (c.customer_number || 'Not known')}</td>
                  <td style={td}>{c.direction === 'inbound' ? 'Incoming' : c.direction === 'outbound' ? 'Outgoing' : 'Not known'}</td>
                  <td style={td}>{STATUS_TEXT[c.status] || c.status}</td>
                  <td style={td}>{lengthText(c.talk_seconds || c.duration_seconds)}</td>
                  <td style={td}>{transcriptText(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  );
}
