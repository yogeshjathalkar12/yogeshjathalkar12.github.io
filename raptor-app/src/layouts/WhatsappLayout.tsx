import { Outlet, useLocation } from 'react-router-dom';
import SectionNav from '../components/SectionNav';
import { WHATSAPP_SECTION, pagesOf, whatsappHelp } from '../lib/sectionTabs';

export const TABS = pagesOf(WHATSAPP_SECTION);

export default function WhatsappLayout() {
  const help = whatsappHelp(useLocation().pathname);
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <h1 className="ui-title">WhatsApp</h1>
      <p className="ui-sub">Chats, broadcasts and automatic replies on your own WhatsApp Business number, connected directly to Meta: no middleman, no shared number.</p>
      <SectionNav section={WHATSAPP_SECTION} label="WhatsApp sections" />
      {help && <p data-testid="tab-help" style={{ margin: '0 0 1.2rem', fontSize: '0.86rem', color: 'var(--dim)' }}>{help}</p>}

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}
