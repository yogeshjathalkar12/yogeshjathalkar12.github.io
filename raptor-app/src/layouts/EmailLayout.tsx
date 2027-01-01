import { Outlet, useLocation } from 'react-router-dom';
import SectionNav from '../components/SectionNav';
import StoppedNotice from '../components/email/StoppedNotice';
import { tabHelp } from '../lib/emailTabs';
import { EMAIL_SECTION, pagesOf } from '../lib/sectionTabs';

export const TABS = pagesOf(EMAIL_SECTION);

export default function EmailLayout() {
  const help = tabHelp(useLocation().pathname);
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <h1 className="ui-title">Email</h1>
      <p className="ui-sub">Send campaigns from your own mailbox, warm-up paced and varied. Nothing routes through a shared identity or reputation.</p>
      <StoppedNotice />
      <SectionNav section={EMAIL_SECTION} label="Email sections" />
      {help && <p data-testid="tab-help" style={{ margin: '0 0 1.2rem', fontSize: '0.86rem', color: 'var(--dim)' }}>{help}</p>}

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}
