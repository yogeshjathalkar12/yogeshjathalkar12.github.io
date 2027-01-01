import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { fieldInputStyle, primaryBtnStyle } from '../../components/crm/Modal';
import WaTemplatePicker, { type PickerItem } from '../../components/whatsapp/WaTemplatePicker';
import Ask from '../../components/Ask';
import SaveAsTemplate from '../../components/SaveAsTemplate';
import { useSavedTemplates } from '../../hooks/useSavedTemplates';
import { useOrg } from '../../hooks/OrgContext';
import { MY_TEMPLATES, replyContent, replyFromRow, saveTemplate } from '../../lib/savedTemplates';
import { WA_REPLIES, WA_REPLY_SETS, WA_REPLY_CATEGORIES, replyDetail, replyRow, replySetDetail, triggerBlanks } from '../../lib/waTemplates';

type ReplyKind = 'text' | 'buttons' | 'list' | 'catalog' | 'product' | 'product_list';

interface ButtonRow { id: string; title: string; }
interface ListRow { id: string; title: string; description: string; }
interface ProductSection { title: string; product_retailer_ids: string; } // comma-separated in the UI, split on save

const MAX_BUTTONS = 3;
const MAX_LIST_ROWS = 10;
const MAX_SECTIONS = 10;

function slugify(title: string): string {
  return title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || `opt_${Date.now()}`;
}

export default function WaTriggers() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountId, setAccountId] = useState('');
  const [triggers, setTriggers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState('');
  const [matchType, setMatchType] = useState<'contains' | 'exact'>('contains');
  const [replyKind, setReplyKind] = useState<ReplyKind>('text');

  const [replyText, setReplyText] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [buttons, setButtons] = useState<ButtonRow[]>([{ id: '', title: '' }]);
  const [listButtonLabel, setListButtonLabel] = useState('View options');
  const [listRows, setListRows] = useState<ListRow[]>([{ id: '', title: '', description: '' }]);

  // Catalog-related fields
  const [thumbnailProductId, setThumbnailProductId] = useState('');
  const [singleProductId, setSingleProductId] = useState('');
  const [productSections, setProductSections] = useState<ProductSection[]>([{ title: '', product_retailer_ids: '' }]);

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);      // about the list below, not about the form
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<any | null>(null);        // the reply being changed; null = a new one
  const [removing, setRemoving] = useState('');
  const currentAccount = accounts.find((a) => a.id === accountId);
  const catalogConnected = !!currentAccount?.catalog_id;

  useEffect(() => { fetchAccounts(); }, []);
  useEffect(() => { if (accountId) fetchTriggers(); }, [accountId]);

  async function fetchAccounts() {
    const { data } = await supabase.from('whatsapp_accounts').select('*');
    setAccounts(data || []);
    if (data && data.length > 0) setAccountId(data[0].id);
    setLoading(false);
  }

  async function fetchTriggers() {
    const { data } = await supabase.from('whatsapp_triggers').select('*').eq('account_id', accountId).order('created_at', { ascending: false });
    setTriggers(data || []);
  }

  function resetForm() {
    setEditing(null);
    setKeyword(''); setReplyText(''); setBodyText('');
    setButtons([{ id: '', title: '' }]);
    setListButtonLabel('View options');
    setListRows([{ id: '', title: '', description: '' }]);
    setThumbnailProductId('');
    setSingleProductId('');
    setProductSections([{ title: '', product_retailer_ids: '' }]);
  }

  // Puts a saved reply back into the form.
  function startEdit(t: any) {
    const p = t.reply_payload || {};
    resetForm();
    setEditing(t);
    setError(null);
    setNotice(null);
    setKeyword(t.keyword); setMatchType(t.match_type === 'exact' ? 'exact' : 'contains'); setReplyKind((t.reply_kind || 'text') as ReplyKind);
    setReplyText(t.reply_kind === 'text' || !t.reply_kind ? t.reply_text || '' : '');
    setBodyText(p.body || '');
    if (p.buttons?.length) setButtons(p.buttons.map((b: any) => ({ id: b.id || slugify(b.title || ''), title: b.title || '' })));
    setListButtonLabel(p.button_label || 'View options');
    if (p.rows?.length) setListRows(p.rows.map((r: any) => ({ id: r.id || slugify(r.title || ''), title: r.title || '', description: r.description || '' })));
    setThumbnailProductId(p.thumbnail_product_retailer_id || '');
    setSingleProductId(p.product_retailer_id || '');
    if (p.sections?.length) setProductSections(p.sections.map((x: any) => ({ title: x.title || '', product_retailer_ids: (x.product_retailer_ids || []).join(', ') })));
    document.getElementById('wa-reply-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateButton(idx: number, title: string) {
    setButtons((prev) => prev.map((b, i) => (i === idx ? { id: slugify(title), title } : b)));
  }
  function addButton() { if (buttons.length < MAX_BUTTONS) setButtons((prev) => [...prev, { id: '', title: '' }]); }
  function removeButton(idx: number) { setButtons((prev) => prev.filter((_, i) => i !== idx)); }

  function updateListRow(idx: number, patch: Partial<ListRow>) {
    setListRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch, id: patch.title !== undefined ? slugify(patch.title) : r.id } : r)));
  }
  function addListRow() { if (listRows.length < MAX_LIST_ROWS) setListRows((prev) => [...prev, { id: '', title: '', description: '' }]); }
  function removeListRow(idx: number) { setListRows((prev) => prev.filter((_, i) => i !== idx)); }

  function updateSection(idx: number, patch: Partial<ProductSection>) {
    setProductSections((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }
  function addSection() { if (productSections.length < MAX_SECTIONS) setProductSections((prev) => [...prev, { title: '', product_retailer_ids: '' }]); }
  function removeSection(idx: number) { setProductSections((prev) => prev.filter((_, i) => i !== idx)); }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim()) { setError('Keyword is required.'); return; }

    const row: any = { account_id: accountId, keyword: keyword.trim(), match_type: matchType, reply_kind: replyKind };

    if (replyKind === 'text') {
      if (!replyText.trim()) { setError('Reply text is required.'); return; }
      row.reply_text = replyText.trim();
      row.reply_payload = null;
    } else if (replyKind === 'buttons') {
      const validButtons = buttons.filter((b) => b.title.trim());
      if (!bodyText.trim() || validButtons.length === 0) { setError('Body text and at least one button are required.'); return; }
      row.reply_text = bodyText.trim(); // fallback preview text
      row.reply_payload = { body: bodyText.trim(), buttons: validButtons };
    } else if (replyKind === 'list') {
      const validRows = listRows.filter((r) => r.title.trim());
      if (!bodyText.trim() || validRows.length === 0) { setError('Body text and at least one list option are required.'); return; }
      row.reply_text = bodyText.trim();
      row.reply_payload = { body: bodyText.trim(), button_label: listButtonLabel.trim() || 'View options', rows: validRows };
    } else if (replyKind === 'catalog') {
      if (!bodyText.trim()) { setError('Body text is required.'); return; }
      row.reply_text = bodyText.trim();
      row.reply_payload = { body: bodyText.trim(), thumbnail_product_retailer_id: thumbnailProductId.trim() || undefined };
    } else if (replyKind === 'product') {
      if (!singleProductId.trim()) { setError('Product retailer ID is required.'); return; }
      row.reply_text = `[Product: ${singleProductId.trim()}]`;
      row.reply_payload = { product_retailer_id: singleProductId.trim() };
    } else {
      const validSections = productSections
        .filter((s) => s.title.trim() && s.product_retailer_ids.trim())
        .map((s) => ({ title: s.title.trim(), product_retailer_ids: s.product_retailer_ids.split(',').map((id) => id.trim()).filter(Boolean) }));
      if (!bodyText.trim() || validSections.length === 0) { setError('Body text and at least one section with product IDs are required.'); return; }
      row.reply_text = bodyText.trim();
      row.reply_payload = { body: bodyText.trim(), sections: validSections };
    }

    const blanks = triggerBlanks(row);
    if (blanks.length > 0) {
      setError(`Fill in these parts first: ${blanks.slice(0, 5).join(', ')}.`);
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const { error: insertErr } = editing ? await supabase.from('whatsapp_triggers').update(row).eq('id', editing.id) : await supabase.from('whatsapp_triggers').insert(row);
      if (insertErr) throw insertErr;
      resetForm();
      fetchTriggers();
    } catch (err: any) {
      setError(err.message || 'Could not save the reply. Try again.');
    } finally {
      setCreating(false);
    }
  }

  // A trigger replies by itself, so one that still has a blank in it cannot be switched on.
  async function toggleActive(t: any) {
    if (!t.is_active) {
      const blanks = triggerBlanks(t);
      if (blanks.length > 0) {
        setNotice(null);
        setListError(`Fill in the parts in [square brackets] before switching this on: ${blanks.slice(0, 4).join(', ')}. Press Change to do that.`);
        return;
      }
    }
    setListError(null);
    const { error: failed } = await supabase.from('whatsapp_triggers').update({ is_active: !t.is_active }).eq('id', t.id);
    if (failed) setListError('Could not save that. Try again.');
    fetchTriggers();
  }

  // One template fills the form below; a set creates several triggers, all paused.
  const { can } = useOrg();
  const savedReplies = useSavedTemplates('wa_reply');
  const mineReplies = savedReplies.rows.map(replyFromRow).filter((r): r is NonNullable<typeof r> => !!r);

  // Saves what is in the form (text, buttons or list replies) so the team can start from it.
  async function saveReplyAsTemplate(name: string, description: string) {
    const content = replyContent({
      keyword, match_type: matchType, reply_kind: replyKind as 'text' | 'buttons' | 'list', text: replyText, body: bodyText,
      buttons: buttons.map((b) => b.title), button_label: listButtonLabel, rows: listRows.map((r) => ({ title: r.title, description: r.description })),
    });
    await saveTemplate(supabase, { kind: 'wa_reply', name, description, content });
    await savedReplies.reload();
  }

  function applyReply(id: string) {
    const r = [...mineReplies, ...WA_REPLIES].find((x) => x.id === id);
    if (!r) return;
    setError(null);
    setEditing(null);
    setKeyword(r.keyword); setMatchType(r.match_type); setReplyKind(r.reply_kind);
    setReplyText(r.text || ''); setBodyText(r.body || '');
    setButtons((r.buttons || ['']).map((title) => ({ id: slugify(title), title })));
    setListButtonLabel(r.button_label || 'View options');
    setListRows((r.rows || [{ title: '' }]).map((x) => ({ id: slugify(x.title), title: x.title, description: x.description || '' })));
    setNotice('Template loaded in “New reply” below. Fill in the parts in [square brackets], then create it.');
  }

  async function applyReplySet(id: string) {
    const set = WA_REPLY_SETS.find((x) => x.id === id);
    if (!set) return;
    setError(null);
    const { error: insertErr } = await supabase.from('whatsapp_triggers').insert(set.replies.map((r) => ({ account_id: accountId, ...replyRow(r), is_active: false })));
    if (insertErr) { setNotice(null); setError(insertErr.message || 'Could not create the set.'); return; }
    setNotice(`"${set.name}" was created and is paused. Fill in the parts in [square brackets] with Change, then switch each one on.`);
    fetchTriggers();
  }

  const pickerItems: PickerItem[] = [
    ...mineReplies.map((r) => ({ id: r.id, category: MY_TEMPLATES, name: r.name, when: r.when, detail: replyDetail(r), mine: true, edit: { kind: 'wa_reply' as const, content: replyContent(r as any) } })),
    ...WA_REPLY_SETS.map((s) => ({ id: s.id, category: s.category, name: s.name, when: s.when, badge: `set of ${s.replies.length}`, detail: replySetDetail(s) })),
    ...WA_REPLIES.map((r) => ({ id: r.id, category: r.category, name: r.name, when: r.when, detail: replyDetail(r), edit: { kind: 'wa_reply' as const, content: replyContent(r as any) } })),
  ];

  async function handleRemove(id: string) {
    setRemoving('');
    const { error: failed } = await supabase.from('whatsapp_triggers').delete().eq('id', id);
    if (failed) { setListError('Could not remove it. Try again.'); return; }
    if (editing?.id === id) resetForm();
    fetchTriggers();
  }

  function describeReply(t: any): string {
    if (t.reply_kind === 'buttons') {
      const titles = (t.reply_payload?.buttons || []).map((b: any) => b.title).join(' · ');
      return `[Buttons] ${t.reply_payload?.body || ''} → ${titles}`;
    }
    if (t.reply_kind === 'list') {
      const titles = (t.reply_payload?.rows || []).map((r: any) => r.title).join(' · ');
      return `[List] ${t.reply_payload?.body || ''} → ${titles}`;
    }
    if (t.reply_kind === 'catalog') {
      return `[Catalog] ${t.reply_payload?.body || ''}`;
    }
    if (t.reply_kind === 'product') {
      return `[Product] ${t.reply_payload?.product_retailer_id || ''}`;
    }
    if (t.reply_kind === 'product_list') {
      const count = (t.reply_payload?.sections || []).reduce((sum: number, s: any) => sum + (s.product_retailer_ids?.length || 0), 0);
      return `[Product List] ${t.reply_payload?.body || ''} → ${count} product(s)`;
    }
    return t.reply_text;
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
        Answers only when somebody writes to you, which is when Meta allows free text, buttons and lists. “STOP” and “unsubscribe” are always understood as a wish to stop, so they cannot be used as a word here.
      </div>

      <WaTemplatePicker
        intro="Ready-made replies for greetings, pricing, hours, support and bookings. Pick one to fill the form, or add a whole set at once."
        items={pickerItems}
        categories={[...(mineReplies.length > 0 ? [MY_TEMPLATES] : []), ...WA_REPLY_CATEGORIES]}
        onDelete={can('delete') ? savedReplies.remove : undefined}
        editor={{ canCreate: can('create'), canEdit: can('edit'), onSave: savedReplies.persist, createOwn: { kind: 'wa_reply', content: { keyword: '', match_type: 'contains', reply_kind: 'text', text: '' } } }}
        actionLabel="Use this template"
        onUse={(id) => (id.startsWith('set-') ? applyReplySet(id) : applyReply(id))}
      />
      {notice && <div style={{ color: 'var(--green, #3ecf8e)', fontSize: '0.78rem', marginBottom: '1rem', maxWidth: '100%' }}>{notice}</div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '1.4rem', marginBottom: '1.6rem', maxWidth: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.1rem', marginBottom: '1rem' }}>{editing ? `Change the reply to “${editing.keyword}”` : 'New reply'}</div>
        <form id="wa-reply-form" onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input style={fieldInputStyle} aria-label="Word in the message" placeholder="Word in the message, such as price" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <select style={fieldInputStyle} value={matchType} onChange={(e) => setMatchType(e.target.value as 'contains' | 'exact')}>
            <option value="contains">Message contains this word</option>
            <option value="exact">Message is exactly this</option>
          </select>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {(['text', 'buttons', 'list', 'catalog', 'product', 'product_list'] as ReplyKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setReplyKind(kind)}
                style={{
                  flex: '1 1 auto',
                  minWidth: 90,
                  background: replyKind === kind ? 'var(--grad)' : 'transparent',
                  color: replyKind === kind ? '#fff' : 'var(--dim)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  padding: '0.5rem',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '0.72rem',
                  textTransform: 'none',
                }}
              >
                {kind === 'text' ? 'Plain text' : kind === 'buttons' ? 'Buttons' : kind === 'list' ? 'List' : kind === 'catalog' ? 'Catalog' : kind === 'product' ? 'Product' : 'Product List'}
              </button>
            ))}
          </div>

          {['catalog', 'product', 'product_list'].includes(replyKind) && !catalogConnected && (
            <div style={{ fontSize: '0.72rem', color: 'var(--red)' }}>
              This account has no Commerce Catalog ID set — add one under WhatsApp → Connection before using catalog replies.
            </div>
          )}

          {replyKind === 'text' && (
            <textarea style={{ ...fieldInputStyle, minHeight: 100, resize: 'vertical' }} placeholder="Auto-reply text" value={replyText} onChange={(e) => setReplyText(e.target.value)} />
          )}

          {replyKind === 'buttons' && (
            <>
              <textarea style={{ ...fieldInputStyle, minHeight: 70, resize: 'vertical' }} placeholder="Message body shown above the buttons" value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
              {buttons.map((b, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--dim)', width: 20 }}>{idx + 1}</span>
                  <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Button label (e.g. Pricing)" maxLength={20} value={b.title} onChange={(e) => updateButton(idx, e.target.value)} />
                  {buttons.length > 1 && (
                    <button type="button" onClick={() => removeButton(idx)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}>✕</button>
                  )}
                </div>
              ))}
              {buttons.length < MAX_BUTTONS && (
                <button type="button" onClick={addButton} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.4rem', alignSelf: 'flex-start' }}>
                  + Add button (max {MAX_BUTTONS})
                </button>
              )}
            </>
          )}

          {replyKind === 'list' && (
            <>
              <textarea style={{ ...fieldInputStyle, minHeight: 70, resize: 'vertical' }} placeholder="Message body shown above the list" value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
              <input style={fieldInputStyle} placeholder="List button label (e.g. View options)" maxLength={20} value={listButtonLabel} onChange={(e) => setListButtonLabel(e.target.value)} />
              {listRows.map((r, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--dim)', width: 20 }}>{idx + 1}</span>
                  <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Option title" maxLength={24} value={r.title} onChange={(e) => updateListRow(idx, { title: e.target.value })} />
                  <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Description (optional)" maxLength={72} value={r.description} onChange={(e) => updateListRow(idx, { description: e.target.value })} />
                  {listRows.length > 1 && (
                    <button type="button" onClick={() => removeListRow(idx)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}>✕</button>
                  )}
                </div>
              ))}
              {listRows.length < MAX_LIST_ROWS && (
                <button type="button" onClick={addListRow} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.4rem', alignSelf: 'flex-start' }}>
                  + Add option (max {MAX_LIST_ROWS})
                </button>
              )}
            </>
          )}

          {replyKind === 'catalog' && (
            <>
              <textarea style={{ ...fieldInputStyle, minHeight: 70, resize: 'vertical' }} placeholder="Message body shown above the catalog link" value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
              <input style={fieldInputStyle} placeholder="Thumbnail product retailer ID (optional — shows as the preview image)" value={thumbnailProductId} onChange={(e) => setThumbnailProductId(e.target.value)} />
              <div style={{ fontSize: '0.68rem', color: 'var(--dim2)' }}>
                Sends your whole connected Commerce Catalog with a "View catalog" button. The customer browses everything in it.
              </div>
            </>
          )}

          {replyKind === 'product' && (
            <>
              <input style={fieldInputStyle} placeholder="Product retailer ID (SKU from your catalog)" value={singleProductId} onChange={(e) => setSingleProductId(e.target.value)} />
              <div style={{ fontSize: '0.68rem', color: 'var(--dim2)' }}>
                Sends a single product card — image, name, and price pulled live from your catalog. No body text field; Meta renders the product info itself.
              </div>
            </>
          )}

          {replyKind === 'product_list' && (
            <>
              <textarea style={{ ...fieldInputStyle, minHeight: 70, resize: 'vertical' }} placeholder="Message body shown above the products" value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
              {productSections.map((s, idx) => (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', border: '1px solid var(--border)', borderRadius: '4px', padding: '0.6rem' }}>
                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                    <input style={{ ...fieldInputStyle, marginBottom: 0, flex: 1 }} placeholder="Section title (e.g. Best sellers)" value={s.title} onChange={(e) => updateSection(idx, { title: e.target.value })} />
                    {productSections.length > 1 && (
                      <button type="button" onClick={() => removeSection(idx)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--red)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}>✕</button>
                    )}
                  </div>
                  <input style={{ ...fieldInputStyle, marginBottom: 0 }} placeholder="Product retailer IDs, comma-separated (e.g. SKU1, SKU2, SKU3)" value={s.product_retailer_ids} onChange={(e) => updateSection(idx, { product_retailer_ids: e.target.value })} />
                </div>
              ))}
              {productSections.length < MAX_SECTIONS && (
                <button type="button" onClick={addSection} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', borderRadius: '4px', fontSize: '0.72rem', padding: '0.4rem', alignSelf: 'flex-start' }}>
                  + Add section (max {MAX_SECTIONS})
                </button>
              )}
            </>
          )}

          {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem' }}>{error}</div>}
          {can('create') && (
            <SaveAsTemplate
              onSave={saveReplyAsTemplate}
              defaultName={keyword ? `Reply to "${keyword.trim()}"` : ''}
              disabledReason={!['text', 'buttons', 'list'].includes(replyKind) ? 'Catalog and product replies cannot be saved as templates yet.' : !keyword.trim() || !(replyText.trim() || bodyText.trim()) ? 'Fill in the keyword and the reply first.' : undefined}
            />
          )}
          <button type="submit" style={primaryBtnStyle} disabled={creating}>{creating ? 'Saving…' : editing ? 'Save changes' : 'Create reply'}</button>
          {editing && <button type="button" className="cx-btn" onClick={() => { resetForm(); setError(null); }}>Cancel</button>}
        </form>
      </div>

      <div style={{ fontSize: '0.7rem', letterSpacing: 0, color: 'var(--dim)', textTransform: 'none', marginBottom: '0.8rem' }}>Your replies</div>
      {listError && <div role="alert" style={{ color: 'var(--red)', fontSize: '0.84rem', marginBottom: '0.8rem' }}>{listError}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {triggers.length === 0 ? (
          <div style={{ color: 'var(--dim2)', fontSize: '0.76rem' }}>No replies yet.</div>
        ) : (
          triggers.map((t) => (
            <div key={t.id} data-testid="wa-reply" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem 1.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.8rem', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--white)' }}>“{t.keyword}”</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--dim)' }}>{t.is_active ? 'On' : 'Off'}. {t.match_type === 'exact' ? 'The message is exactly this' : 'The message contains this'}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="cx-btn" onClick={() => toggleActive(t)}>{t.is_active ? 'Switch off' : 'Switch on'}</button>
                  <button type="button" className="cx-btn" onClick={() => startEdit(t)}>Change</button>
                  <button type="button" className="cx-btn" onClick={() => setRemoving(t.id)}>Remove</button>
                </div>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--dim)', marginTop: '0.5rem', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{describeReply(t)}</div>
              {removing === t.id && <Ask label="Remove this reply?" yes="Remove" onYes={() => handleRemove(t.id)} onNo={() => setRemoving('')}>Remove the reply to “{t.keyword}”? People who write this word get no automatic answer any more.</Ask>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}