import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { fieldInputStyle, fieldLabelStyle } from '../crm/Modal';
import TemplateSelect from '../whatsapp/TemplateSelect';
import TemplateMedia from '../whatsapp/TemplateMedia';
import type { HeaderMedia } from '../../lib/waTemplateMedia';
import { templateProblem, type ApprovedTemplate } from '../../lib/waTemplateList';
import type { StepKind } from '../../lib/mixedSequences';

export interface OtherStep { wa_account_id: string; wa_template: string; wa_language: string; wa_uses_name: boolean; wa_media: HeaderMedia | null; call_note: string; template?: ApprovedTemplate }
export const EMPTY_STEP: OtherStep = { wa_account_id: '', wa_template: '', wa_language: 'en_US', wa_uses_name: false, wa_media: null, call_note: '' };

/** What still has to be filled in, or ''. */
export function otherStepProblem(kind: StepKind, v: OtherStep): string {
  if (kind !== 'whatsapp') return '';
  if (!v.wa_account_id) return 'Choose the WhatsApp number.';
  if (!v.wa_template.trim()) return 'Choose the WhatsApp template.';
  return templateProblem(v.template, !!v.wa_media);
}
/** The columns of the step. */
export const otherStepRow = (kind: StepKind, v: OtherStep) => (kind === 'call'
  ? { channel: 'call', subject: '', body_html: '', call_note: v.call_note.trim() || null }
  : { channel: 'whatsapp', subject: '', body_html: '', wa_account_id: v.wa_account_id, wa_template: v.wa_template.trim(), wa_language: v.wa_language.trim() || 'en_US', wa_uses_name: v.wa_uses_name, wa_media: v.wa_media });

const note = { margin: '0 0 0.8rem', fontSize: '0.84rem', color: 'var(--dim)', lineHeight: 1.6 } as const;

// The fields of a sequence step that is a WhatsApp message or a call.
export default function OtherStepFields({ kind, value, onChange, onBusy }: { kind: StepKind; value: OtherStep; onChange: (v: OtherStep) => void; onBusy: (busy: boolean) => void }) {
  const [numbers, setNumbers] = useState<{ id: string; label: string }[] | null>(null);
  const set = (patch: Partial<OtherStep>) => onChange({ ...value, ...patch });
  useEffect(() => {
    if (kind !== 'whatsapp') return;
    supabase.from('whatsapp_accounts').select('id, label').order('created_at').then(({ data }) => {
      setNumbers(data || []);
      if (data?.length && !value.wa_account_id) set({ wa_account_id: data[0].id });
    });
  }, [kind]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (kind === 'call') {
    return (
      <div>
        <p style={note}>The person is put in your tasks under CRM, with their number and your note. The sequence goes on when you tick the task off, or after 3 days.</p>
        <label style={fieldLabelStyle} htmlFor="call-note">What to talk about (optional)</label>
        <textarea id="call-note" maxLength={1000} style={{ ...fieldInputStyle, minHeight: 80, resize: 'vertical', fontFamily: 'inherit' }} value={value.call_note} onChange={(e) => set({ call_note: e.target.value })}
          placeholder="Ask if they saw the price list, and offer a 15 minute demo." />
      </div>
    );
  }
  if (!numbers) return <p style={note} role="status">Loading…</p>;
  if (!numbers.length) return <p style={note}>No WhatsApp number is connected yet. <Link className="cx-link" to="/whatsapp/setup">Connect one</Link> first.</p>;
  return (
    <div>
      <p style={note}>Goes only to people in your CRM with a phone number who agreed to WhatsApp messages. Anybody else skips this step and the sequence goes on.</p>
      {numbers.length > 1 && <>
        <label style={fieldLabelStyle} htmlFor="wa-number">Send from</label>
        <select id="wa-number" style={fieldInputStyle} value={value.wa_account_id} onChange={(e) => set({ wa_account_id: e.target.value, wa_template: '', template: undefined })}>{numbers.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
      </>}
      {value.wa_account_id && <TemplateSelect accountId={value.wa_account_id} name={value.wa_template} language={value.wa_language}
        onChange={(name, language, template) => set({ wa_template: name, wa_language: language, template, ...(template ? { wa_uses_name: template.variables === 1 } : {}) })} />}
      {!value.template && !!value.wa_template && <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem', marginBottom: '0.8rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={value.wa_uses_name} onChange={(e) => set({ wa_uses_name: e.target.checked })} /> The template has one blank, {'{{1}}'}: fill in the first name</label>}
      <TemplateMedia value={value.wa_media} onChange={(m) => set({ wa_media: m })} onBusy={onBusy} />
      {templateProblem(value.template, !!value.wa_media) && <p style={{ ...note, color: 'var(--amber, #b7791f)' }}>{templateProblem(value.template, !!value.wa_media)}</p>}
    </div>
  );
}
