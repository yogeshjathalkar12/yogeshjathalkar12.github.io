import { useEffect, useId, useState } from 'react';
import { approvedTemplates, type ApprovedTemplate } from '../../lib/waTemplateList';
import { fieldInputStyle, fieldLabelStyle } from '../crm/Modal';

interface Props {
  accountId: string;
  name: string;
  language: string;
  /** `template` is there only when it was chosen from Meta's list. */
  onChange: (name: string, language: string, template?: ApprovedTemplate) => void;
}

// Choosing an approved message template from the list Meta keeps. When the list cannot be read, or the name is not in it yet, it can still be typed.
export default function TemplateSelect({ accountId, name, language, onChange }: Props) {
  const [list, setList] = useState<ApprovedTemplate[] | null>(null);
  const [problem, setProblem] = useState('');
  const [typing, setTyping] = useState(false);
  const id = useId();

  async function load(fresh = false) {
    setProblem('');
    setList(null);
    try { setList(await approvedTemplates(accountId, fresh)); } catch (err: any) { setList([]); setProblem(err.message || 'Your templates could not be read from Meta.'); }
  }
  useEffect(() => { if (accountId) load(); }, [accountId]);   // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = list?.find((t) => t.name === name && t.language === language);
  const byHand = list !== null && (typing || !list.length || (!!name && !chosen));
  return (
    <div data-testid="template-select">
      <label style={fieldLabelStyle} htmlFor={id}>Approved message template</label>
      {list === null ? <div style={{ fontSize: '0.84rem', color: 'var(--dim)', marginBottom: '0.8rem' }} role="status">Reading your templates from Meta…</div> : byHand ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input id={id} style={{ ...fieldInputStyle, marginBottom: 0, flex: '2 1 200px' }} placeholder="Name, exactly as in WhatsApp Manager" value={name} onChange={(e) => onChange(e.target.value.trim(), language)} />
          <input aria-label="Template language" style={{ ...fieldInputStyle, marginBottom: 0, flex: '1 1 110px' }} placeholder="Language, such as en_US" value={language} onChange={(e) => onChange(name, e.target.value.trim())} />
        </div>
      ) : (
        <select id={id} style={{ ...fieldInputStyle, marginBottom: 0 }} value={chosen ? `${chosen.name}|${chosen.language}` : ''} onChange={(e) => { const t = list.find((x) => `${x.name}|${x.language}` === e.target.value); if (t) onChange(t.name, t.language, t); }}>
          <option value="">Choose a template…</option>
          {list.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.language}){t.category ? ` · ${t.category.toLowerCase()}` : ''}</option>)}
        </select>
      )}
      <div style={{ fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.6, margin: '0.35rem 0 0.9rem', display: 'flex', gap: '0 0.9rem', flexWrap: 'wrap' }}>
        {problem && <span>{problem} You can type the name instead.</span>}
        {list && !list.length && !problem && <span>This number has no approved template yet. Make one in WhatsApp Manager, or type the name of one that is on its way.</span>}
        {chosen?.body && <span style={{ flexBasis: '100%', whiteSpace: 'pre-wrap', borderLeft: '3px solid var(--border)', paddingLeft: '0.7rem' }}>{chosen.body}</span>}
        {!!list?.length && <button type="button" className="ui-link" onClick={() => { setTyping(!byHand); if (byHand) onChange('', 'en_US'); }}>{byHand ? 'Choose from the list' : 'Type the name instead'}</button>}
        {list && <button type="button" className="ui-link" onClick={() => load(true)}>Read the list again</button>}
      </div>
    </div>
  );
}
