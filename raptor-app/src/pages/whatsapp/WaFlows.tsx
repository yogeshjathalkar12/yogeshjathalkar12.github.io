import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import WaTemplatePicker, { type PickerItem } from '../../components/whatsapp/WaTemplatePicker';
import SaveAsTemplate from '../../components/SaveAsTemplate';
import { useSavedTemplates } from '../../hooks/useSavedTemplates';
import { useOrg } from '../../hooks/OrgContext';
import { MY_TEMPLATES, flowFromRow, promptFromRow, saveTemplate } from '../../lib/savedTemplates';
import { WA_FLOWS, WA_FLOW_CATEGORIES, WA_PROMPTS, buildFlowDefinition, definitionBlanks, findBlanks, flowDetail } from '../../lib/waTemplates';

export default function WaFlows() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [flows, setFlows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [entryKeyword, setEntryKeyword] = useState('');
  const [matchType, setMatchType] = useState<'contains' | 'exact'>('contains');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);      // about the list below, not about the form

  const [, setAiSettings] = useState<any | null>(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [savingAi, setSavingAi] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSaved, setAiSaved] = useState(false);

  useEffect(() => { fetchAccounts(); }, []);
  useEffect(() => {
    if (accountId) {
      fetchFlows();
      fetchAiSettings();
    }
  }, [accountId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('whatsapp_accounts').select('*');
    setAccounts(data || []);
    if (data && data.length > 0) setAccountId(data[0].id);
    setLoading(false);
  }

  async function fetchFlows() {
    const { data } = await supabase.from('whatsapp_flows').select('*').eq('account_id', accountId).order('created_at', { ascending: false });
    setFlows(data || []);
  }

  async function fetchAiSettings() {
    const { data } = await supabase.from('whatsapp_ai_settings').select('*').eq('account_id', accountId).maybeSingle();
    setAiSettings(data);
    setAiPrompt(data?.system_prompt || 'You are a helpful assistant answering questions on behalf of this business over WhatsApp. Keep replies short — 1-3 sentences.');
    setAiEnabled(data?.is_enabled ?? true);
  }

  async function handleSaveAiSettings() {
    const blanks = findBlanks(aiPrompt);
    if (blanks.length > 0) {
      setAiError(`Fill in the parts in [square brackets] first: ${blanks.slice(0, 4).join(', ')}.`);
      return;
    }
    setAiError(null);
    setSavingAi(true);
    setAiSaved(false);
    try {
      const { error: failed } = await supabase.from('whatsapp_ai_settings').upsert(
        { account_id: accountId, system_prompt: aiPrompt.trim(), is_enabled: aiEnabled, updated_at: new Date().toISOString() },
        { onConflict: 'account_id' }
      );
      if (failed) { setAiError('Could not save the settings. Try again.'); return; }
      setAiSaved(true);
      fetchAiSettings();
    } finally {
      setSavingAi(false);
    }
  }

  const { can } = useOrg();
  const savedFlows = useSavedTemplates('wa_flow');
  const mineFlows = savedFlows.rows.map(flowFromRow).filter((f): f is NonNullable<typeof f> => !!f);
  const savedPrompts = useSavedTemplates('wa_prompt');
  const minePrompts = savedPrompts.rows.map(promptFromRow).filter((p): p is NonNullable<typeof p> => !!p);
  const [flowToSave, setFlowToSave] = useState('');

  // Saves an existing flow exactly as the builder holds it, so the team can create new ones from it.
  async function saveFlowAsTemplate(name: string, description: string) {
    const flow = flows.find((f) => f.id === flowToSave);
    if (!flow) throw new Error('Choose a flow first.');
    await saveTemplate(supabase, { kind: 'wa_flow', name, description, content: { entry_keyword: flow.entry_keyword, match_type: flow.match_type, definition: flow.definition } });
    await savedFlows.reload();
  }

  async function saveAiAsTemplate(name: string, description: string) {
    await saveTemplate(supabase, { kind: 'wa_prompt', name, description, content: { prompt: aiPrompt.trim() } });
    await savedPrompts.reload();
  }

  // A template creates the flow, paused, and opens it in the builder so the blanks can be filled in.
  async function applyFlow(id: string) {
    const saved = mineFlows.find((x) => x.id === id);
    const t = saved ? undefined : WA_FLOWS.find((x) => x.id === id);
    if (!saved && !t) return;
    setListError(null);
    const { data, error: insertErr } = await supabase.from('whatsapp_flows').insert(saved ? {
      account_id: accountId, name: saved.name, entry_keyword: saved.entry_keyword, match_type: saved.match_type,
      definition: JSON.parse(JSON.stringify(saved.definition)), is_active: false,
    } : {
      account_id: accountId, name: t!.name, entry_keyword: t!.entry_keyword, match_type: t!.match_type,
      definition: buildFlowDefinition(t!), is_active: false,
    }).select().single();
    if (insertErr) { setListError(insertErr.message || 'Could not create the flow.'); return; }
    navigate(`/whatsapp/flows/${data.id}`);
  }

  const flowItems: PickerItem[] = [
    ...mineFlows.map((f) => ({ id: f.id, category: MY_TEMPLATES, name: f.name, when: f.when, mine: true,
      detail: `Starts when the message ${f.match_type === 'exact' ? 'is exactly' : 'contains'} "${f.entry_keyword}".\n${f.definition.nodes.length - 1} steps.`,
      edit: { kind: 'wa_flow' as const, content: { entry_keyword: f.entry_keyword, match_type: f.match_type, definition: f.definition } } })),
    ...WA_FLOWS.map((t) => ({ id: t.id, category: t.category, name: t.name, when: t.when, detail: flowDetail(t),
      edit: { kind: 'wa_flow' as const, content: { entry_keyword: t.entry_keyword, match_type: t.match_type, definition: buildFlowDefinition(t) } } })),
  ];
  const promptItems: PickerItem[] = [
    ...minePrompts.map((p) => ({ id: p.id, category: MY_TEMPLATES, name: p.name, when: p.when, detail: p.prompt, mine: true, edit: { kind: 'wa_prompt' as const, content: { prompt: p.prompt } } })),
    ...WA_PROMPTS.map((p) => ({ id: p.id, category: p.category, name: p.name, when: p.when, detail: p.prompt, edit: { kind: 'wa_prompt' as const, content: { prompt: p.prompt } } })),
  ];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !entryKeyword.trim()) { setError('Name and entry keyword are both required.'); return; }
    setCreating(true);
    setError(null);
    try {
      const startNodeId = 'start_1';
      const { data, error: insertErr } = await supabase.from('whatsapp_flows').insert({
        account_id: accountId,
        name: name.trim(),
        entry_keyword: entryKeyword.trim(),
        match_type: matchType,
        is_active: false,                       // it has no steps yet: switched on from the list or the builder
        definition: {
          nodes: [{ id: startNodeId, type: 'flowNode', position: { x: 250, y: 50 }, data: { kind: 'start', label: 'Start', branches: [] } }],
          edges: [],
        },
      }).select().single();
      if (insertErr) throw insertErr;
      navigate(`/whatsapp/flows/${data.id}`);
    } catch (err: any) {
      setError(err.message || 'Could not create flow.');
    } finally {
      setCreating(false);
    }
  }

  // A flow talks to customers by itself, so one that still has a blank in it cannot be switched on.
  async function toggleActive(f: any) {
    if (!f.is_active) {
      const blanks = definitionBlanks(f.definition);
      if (blanks.length > 0) {
        setListError(`Open the flow and fill in the parts in [square brackets] before switching it on: ${blanks.slice(0, 4).join(', ')}.`);
        return;
      }
    }
    setListError(null);
    if (!f.is_active && !(f.definition?.edges || []).length) { setListError('This flow has no steps yet. Open it and connect Start to a first step before you switch it on.'); return; }
    const { error: failed } = await supabase.from('whatsapp_flows').update({ is_active: !f.is_active }).eq('id', f.id);
    if (failed) setListError('Could not save that. Try again.');
    fetchFlows();
  }

  async function handleRemove(id: string) {
    if (!confirm('Delete this flow? People who are in the middle of it get no more questions from it.')) return;
    const { error: failed } = await supabase.from('whatsapp_flows').delete().eq('id', id);
    if (failed) setListError('Could not delete the flow. Try again.');
    fetchFlows();
  }

  if (loading) return <div style={{ padding: '2rem', color: 'var(--dim)' }}>Loading…</div>;
  if (accounts.length === 0) {
    return <div style={{ padding: '2rem', color: 'var(--dim)', fontSize: '0.8rem' }}>Connect a WhatsApp number first.</div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.4rem' }}>
        <select style={{ ...fieldInputStyle, marginBottom: 0, width: 240 }} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (<option key={a.id} value={a.id}>{a.label}</option>))}
        </select>
      </div>

      <div style={{ fontSize: '0.72rem', color: 'var(--dim)', marginBottom: '1.2rem', maxWidth: 900 }}>
        A flow starts when somebody writes its starting word and is not already in another flow. If a word starts a flow and also has a keyword reply, the flow goes first.
      </div>

      <WaTemplatePicker
        intro="Ready-made flows for qualifying leads, booking demos, support and feedback. A flow is created paused and opens in the builder so you can fill in your details."
        items={flowItems}
        categories={[...(mineFlows.length > 0 ? [MY_TEMPLATES] : []), ...WA_FLOW_CATEGORIES]}
        onDelete={can('delete') ? savedFlows.remove : undefined}
        editor={{ canCreate: can('create'), canEdit: can('edit'), onSave: savedFlows.persist }}
        actionLabel="Create this flow"
        onUse={applyFlow}
      />
      {listError && <div role="alert" style={{ color: 'var(--red)', fontSize: '0.84rem', marginBottom: '0.8rem' }}>{listError}</div>}

      <div style={{ marginBottom: '1.6rem', maxWidth: '100%' }}>
        <button
          onClick={() => setShowAiSettings((v) => !v)}
          style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.5rem 0.9rem', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.72rem', textTransform: 'none', marginBottom: '0.8rem' }}
        >
          {showAiSettings ? '▾' : '▸'} AI answers
        </button>
        {showAiSettings && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.2rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--dim)', marginBottom: '0.8rem' }}>
              Used by every “AI reply” step in your flows. It runs on your own Anthropic account: save that key once under <Link className="cx-link" to="/tools/content">AI Content Suite</Link>.
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.76rem', marginBottom: '0.8rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
              Let the AI answer in the flows of this number
            </label>
            <WaTemplatePicker
              title="AI instruction templates"
              intro="Ready-made instructions for a sales, support or booking assistant. Fill in your business facts, because the AI only knows what you tell it."
              items={promptItems}
              categories={[...(minePrompts.length > 0 ? [MY_TEMPLATES] : []), 'AI assistant']}
              actionLabel="Use these instructions"
              onDelete={can('delete') ? savedPrompts.remove : undefined}
              editor={{ canCreate: can('create'), canEdit: can('edit'), onSave: savedPrompts.persist, createOwn: { kind: 'wa_prompt', content: { prompt: '' } } }}
              onUse={(id) => { const p = [...minePrompts, ...WA_PROMPTS].find((x) => x.id === id); if (p) { setAiPrompt(p.prompt); setAiError(null); } }}
            />
            <textarea
              style={{ ...fieldInputStyle, minHeight: 90, resize: 'vertical' }}
              aria-label="Instructions for the AI" placeholder="What the AI should know and how it should answer"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
            />
            {aiError && <div style={{ color: 'var(--red)', fontSize: '0.76rem', marginBottom: '0.6rem' }}>{aiError}</div>}
            {can('create') && <SaveAsTemplate label="Save these instructions as team template" onSave={saveAiAsTemplate} disabledReason={aiPrompt.trim().length < 20 ? 'Write the instructions first.' : undefined} />}
            <button onClick={handleSaveAiSettings} style={primaryBtnStyle} disabled={savingAi}>{savingAi ? 'Saving…' : 'Save'}</button>
            {aiSaved && <span role="status" style={{ marginLeft: '0.8rem', fontSize: '0.84rem', color: 'var(--dim)' }}>Saved.</span>}
          </div>
        )}
      </div>

      {/* Flows on the left (moved up), the New Flow card on the right. Narrow windows stack them. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '2rem', alignItems: 'start' }}>
        <div>
      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Flows</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {flows.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No flows yet.</div>
        ) : (
          flows.map((f) => (
            <div key={f.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ cursor: 'pointer', flex: 1 }} onClick={() => navigate(`/whatsapp/flows/${f.id}`)}>
                <div style={{ fontSize: '0.84rem', color: 'var(--white)' }}>{f.name}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--dim)' }}>
                  Starts with “{f.entry_keyword}”. {Math.max(0, (f.definition?.nodes || []).length - 1)} steps. {f.is_active ? 'On' : 'Off'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => toggleActive(f)} style={{ background: 'transparent', border: '1px solid var(--border)', color: f.is_active ? 'var(--accent)' : 'var(--dim)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}>
                  {f.is_active ? 'Switch off' : 'Switch on'}
                </button>
                <button onClick={() => navigate(`/whatsapp/flows/${f.id}`)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}>
                  Edit
                </button>
                <button onClick={() => handleRemove(f.id)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
        </div>
        <div>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: 0 }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>New flow</div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} placeholder="Flow name (e.g. Lead Qualification)" value={name} onChange={(e) => setName(e.target.value)} />
          <input style={fieldInputStyle} aria-label="Starting word" placeholder="Starting word, such as hello" value={entryKeyword} onChange={(e) => setEntryKeyword(e.target.value)} />
          <select style={fieldInputStyle} value={matchType} onChange={(e) => setMatchType(e.target.value as 'contains' | 'exact')}>
            <option value="contains">Message contains this word</option>
            <option value="exact">Message is exactly this</option>
          </select>
          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          <button type="submit" style={primaryBtnStyle} disabled={creating}>{creating ? 'Creating…' : 'Create and open'}</button>
        </form>
      </div>
      {can('create') && flows.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.5rem' }}>Share a flow with your team</div>
          <select style={{ ...fieldInputStyle, marginBottom: '0.4rem' }} value={flowToSave} onChange={(e) => setFlowToSave(e.target.value)}>
            <option value="">Choose a flow to save as a template…</option>
            {flows.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <SaveAsTemplate label="Save as team template" onSave={saveFlowAsTemplate} defaultName={flows.find((f) => f.id === flowToSave)?.name || ''} disabledReason={!flowToSave ? 'Choose a flow first.' : undefined} />
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
