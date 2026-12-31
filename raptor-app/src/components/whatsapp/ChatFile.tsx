import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { toolApiBase } from '../../lib/config';
import { type ChatMessage, kindOf, waRequest } from '../../lib/waChat';
import Icon from '../crm/Icon';

/** A photo, voice note, video or document in a chat. Photos show by themselves; anything else is fetched when somebody asks for it. */
export default function ChatFile({ message }: { message: ChatMessage }) {
  const [file, setFile] = useState<{ url: string; mime: string; name: string } | null>(null);
  const [state, setState] = useState<'' | 'busy' | string>('');
  const kind = kindOf(message);
  const picture = message.message_type === 'image' || message.message_type === 'sticker';
  const load = useCallback(async () => {
    setState('busy');
    try {
      setFile(await waRequest(supabase, toolApiBase('whatsapp'), `/files/${message.id}`));
      setState('');
    } catch (e: any) { setState(e.message); }
  }, [message.id]);
  useEffect(() => { if (picture) load(); }, [picture, load]);
  if (file) {
    if (file.mime.startsWith('image/')) return <a href={file.url} target="_blank" rel="noopener noreferrer"><img className="wa-pic" src={file.url} alt={message.body_text || kind} /></a>;
    if (file.mime.startsWith('audio/')) return <audio controls autoPlay src={file.url} style={{ display: 'block', width: 260, maxWidth: '100%' }} />;
    if (file.mime.startsWith('video/')) return <video controls src={file.url} className="wa-pic" />;
    return <a className="cx-btn small" href={file.url} target="_blank" rel="noopener noreferrer"><Icon name="download" size={14} />Open {file.name}</a>;
  }
  return (
    <div>
      <button type="button" className="cx-btn small" disabled={state === 'busy'} onClick={load}>
        <Icon name={message.message_type === 'audio' || message.message_type === 'video' ? 'play' : 'file'} size={14} />{state === 'busy' ? 'Loading…' : message.message_type === 'document' ? message.media?.name || kind : kind}
      </button>
      {state && state !== 'busy' && <div className="wa-meta">{state}</div>}
    </div>
  );
}
