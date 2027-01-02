import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';
import { useCredits } from '../hooks/CreditsContext';
import { useTheme } from '../hooks/ThemeContext';
import { TOOLS } from '../tools/registry';
import { NotificationBell } from '../components/NotificationBell';
import { PaymentModal } from './PaymentModal';
import GlobalSearch from '../components/GlobalSearch';
import { WhatsAppDispatcher } from '../components/crm/WhatsAppDispatcher';
import { SmsDispatcher } from '../components/crm/SmsDispatcher';
import TaskReminders from '../components/crm/TaskReminders';
import { SECTION_NAME } from '../pages/connections/hub/channels';
import { hasFeature, isPaid, planKey, planTitle } from '../lib/plans';
import GoToBox from '../components/GoToBox';
import { menuTarget, rememberTab } from '../lib/lastTab';
import AddAccount from '../components/AddAccount';
import SwitchAccount from '../components/SwitchAccount';
import CalendarWidget from '../components/CalendarWidget';
import NavIcon, { type NavIconName } from '../components/NavIcon';
import Icon from '../components/crm/Icon';
import useCloseOutside from '../hooks/useCloseOutside';
import mark from '../assets/raptor-mark.png';

// Profile photo from the sign-in provider (Google sends `picture`/`avatar_url`).
// Password-only accounts have none, so they keep the initial-letter circle.
function photoUrlOf(user: any): string | null {
  const meta = user?.user_metadata || {};
  const fromIdentity = (user?.identities || [])
    .map((i: any) => i?.identity_data?.avatar_url || i?.identity_data?.picture)
    .find(Boolean);
  return meta.avatar_url || meta.picture || fromIdentity || null;
}

function UserAvatar({ photoUrl, letter, size }: { photoUrl: string | null; letter: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const style = size ? { width: size, height: size, fontSize: size > 34 ? '1rem' : undefined } : undefined;
  return (
    <div className="dash-user-avatar" style={style}>
      {photoUrl && !failed ? (
        <img src={photoUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        letter
      )}
    </div>
  );
}

// The frame around every page. It looks and works like the PC app's (raptor-ui/src/theme/DashboardLayout.js); the look is theme/frame.css.
// The menu lists only pages the web app has: what the Reach plan includes. Calls, Competitors and Desktop Sync are PC app pages (owner, 2026-12-24).
const TOOL_ICON: Record<string, NavIconName> = {
  diagnostics: 'health', threader: 'sms', spintax: 'variations', resolver: 'visitor', chronos: 'history', vad: 'copilot', kmeans: 'groups', validator: 'checker', tracker: 'eye', content: 'content', montecarlo: 'patterns',
};

const keep = {
  read: (key: string, fallback: string) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } },
  write: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* the choice just is not remembered */ } },
};

/** A menu section whose name folds its links away; the choice is remembered. */
function Group({ id, label, tag, children }: { id: string; label: string; tag?: string | null; children: ReactNode }) {
  const key = `raptor_navgroup_${id}`;
  const [open, setOpen] = useState(() => keep.read(key, '1') === '1');
  return (
    <div className="nav-group" data-open={open}>
      <button type="button" className="nav-group-label" aria-expanded={open} onClick={() => { keep.write(key, open ? '0' : '1'); setOpen(!open); }}>
        <span>{label}</span>{tag && <span className="nav-tag">{tag}</span>}<span className="nav-group-chevron" aria-hidden="true">›</span>
      </button>
      {open && children}
    </div>
  );
}

const lastTabs: Record<string, string> = {};      // the tab you were last on in each section

function Item({ to, icon, label, tag, end }: { to: string; icon: NavIconName; label: string; tag?: string | null; end?: boolean }) {
  return <NavLink to={menuTarget(lastTabs, to)} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><NavIcon name={icon} />{label}{tag && <span className="nav-tag">{tag}</span>}</NavLink>;
}

/** Drag the menu's edge to the width you like (remembered); double-click puts it back. */
const MENU = { key: 'raptor_sidebar_width', min: 190, max: 270, initial: 232 };
const setMenuWidth = (w: number) => { const n = Math.max(MENU.min, Math.min(MENU.max, w || MENU.initial)); document.body.style.setProperty('--sidebar-width', `${n}px`); return n; };
function MenuEdge() {
  useEffect(() => { setMenuWidth(Number(keep.read(MENU.key, String(MENU.initial)))); }, []);
  const start = (e: React.MouseEvent) => {
    e.preventDefault();
    document.body.classList.add('is-resizing');
    const move = (ev: MouseEvent) => setMenuWidth(ev.clientX);
    const up = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
      document.body.classList.remove('is-resizing');
      keep.write(MENU.key, String(setMenuWidth(ev.clientX)));
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  return <div className="sidebar-resizer" role="separator" aria-orientation="vertical" title="Drag to resize the menu, double-click to reset" onMouseDown={start} onDoubleClick={() => keep.write(MENU.key, String(setMenuWidth(MENU.initial)))} />;
}

// phones and small tablets: the menu lies over the page and closes when a page is picked
const isPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 900px)').matches;

export function DashboardLayout() {
  const { user, signOut } = useAuth();
  const { credits, totalCredits, plan, planLoaded } = useCredits();
  const { isLight, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const userBox = useCloseOutside(menuOpen, setMenuOpen);
  const [showPayment, setShowPayment] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);
  // Same behaviour as the desktop app: hide the sidebar, bring it back with the
  // "Menu" tab, and remember the choice.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (isPhone()) return true;                 // on a phone the menu lies over the page, so it starts closed
    try {
      return localStorage.getItem('raptor_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const { pathname } = useLocation();
  rememberTab(lastTabs, pathname);
  useEffect(() => { if (isPhone()) setSidebarCollapsed(true); }, [pathname]);
  useEffect(() => {
    if (isPhone()) return;                      // opening and closing on a phone does not change what the computer remembers
    try {
      localStorage.setItem('raptor_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // storage blocked - the choice just won't persist
    }
  }, [sidebarCollapsed]);

  // Screens that lock a feature behind Pro (Email automation) ask for the
  // upgrade dialog with this event instead of owning a payment flow.
  useEffect(() => {
    const open = () => setShowPayment(true);
    window.addEventListener('raptor:open-payment', open);
    return () => window.removeEventListener('raptor:open-payment', open);
  }, []);

  const displayName = (user?.user_metadata?.full_name || user?.email || 'User').split(' ')[0];
  const fullName = user?.user_metadata?.full_name || displayName;
  const photoUrl = photoUrlOf(user);
  const initial = displayName[0]?.toUpperCase() ?? '';
  const isPro = isPaid(plan);
  // The tag names the plan that opens the page, and shows only where the current plan does not (hidden until the plan is known).
  const reachTag = planLoaded && !hasFeature(plan, 'automation') ? 'REACH' : null;

  // "Intelligence Suite" tools vs "automation" tools
  const intelligenceTools = TOOLS.filter((t) => (t.category ?? 'intelligence') === 'intelligence');
  const automationTools = TOOLS.filter((t) => t.category === 'automation');

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : null;

  return (
    <div>
      <header className="dash-topbar">
        <button type="button" className="cx-btn plain icon dash-menu-btn" aria-label={sidebarCollapsed ? 'Show the menu' : 'Hide the menu'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((v) => !v)}><Icon name="list" size={19} /></button>
        <div className="dash-topbar-logo">
          <img className="dash-brand-mark" src={mark} alt="" width="32" height="32" />
          <div className="dash-brand-text">
            <span className="dash-brand-name">Raptor</span>
            <span className="dash-brand-plan">{planLoaded ? `${planTitle(plan)} plan` : '\u00a0'}</span>
          </div>
        </div>
        <div className="dash-topbar-right">
          <GlobalSearch />
          <CalendarWidget userId={user?.id} />
          <NotificationBell />
          <button type="button" className="cx-btn plain icon" title={isLight ? 'Dark mode' : 'Light mode'} aria-label={isLight ? 'Dark mode' : 'Light mode'} onClick={toggle}><Icon name={isLight ? 'moon' : 'sun'} /></button>

          <div style={{ position: 'relative' }} ref={userBox}>
            <button type="button" className="dash-user" aria-haspopup="true" aria-expanded={menuOpen} aria-label="Your account" onClick={() => setMenuOpen((v) => !v)}>
              <UserAvatar photoUrl={photoUrl} letter={initial} />
              <span className="dash-user-name">{displayName}</span>
              <Icon name="down" size={13} />
            </button>

            {menuOpen && (
              <div className="dash-drop account" onClick={(e) => { if ((e.target as HTMLElement).closest('button, a')) setMenuOpen(false); }}>
                <div className="who">
                  <UserAvatar photoUrl={photoUrl} letter={initial} size={36} />
                  <div><b>{fullName}</b><span>{user?.email}</span></div>
                </div>
                <dl className="facts">
                  <dt>Plan</dt><dd>{planTitle(plan)}</dd>
                  <dt>Credits</dt><dd style={credits !== null && credits <= 5 ? { color: 'var(--amber)' } : undefined}>{credits ?? '—'} of {totalCredits}</dd>
                  {memberSince && <><dt>Member since</dt><dd>{memberSince}</dd></>}
                </dl>
                <hr />
                <button type="button" className="item" onClick={() => setShowPayment(true)}><Icon name="coins" />{isPro ? 'Buy more credits' : 'See plans'}</button>
                {planKey(plan) !== 'brain' && <NavLink to="/settings" className="item"><Icon name="up" />Upgrade</NavLink>}
                <NavLink to="/email/setup" className="item"><Icon name="mail" />Email account</NavLink>
                <NavLink to="/whatsapp/setup" className="item"><Icon name="whatsapp" />WhatsApp account</NavLink>
                <NavLink to="/settings" className="item"><Icon name="settings" />Settings</NavLink>
                <SwitchAccount userId={user?.id} onAdd={() => { setMenuOpen(false); setAddingAccount(true); }} onSwitched={() => window.location.reload()} onSignOut={signOut} />
                <hr />
                <button type="button" className="item" onClick={signOut}><Icon name="logout" />Sign out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {addingAccount && <AddAccount userId={user?.id} onClose={() => setAddingAccount(false)} />}
      <div className={`dash-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
        <nav className="dash-sidebar" aria-label="Main menu" aria-hidden={sidebarCollapsed}>
          <div className="sidebar-head">
            <span className="nav-group-label">Command Center</span>
            <button type="button" className="cx-btn plain icon small" title="Hide the menu" aria-label="Hide the menu" onClick={() => setSidebarCollapsed(true)}><Icon name="panel" /></button>
          </div>
          <Item to="/dashboard" end icon="home" label="Home" />
          <Item to="/crm" icon="crm" label="CRM" />

          <Group id="outreach" label="Outreach">
            <Item to="/email" icon="email" label="Email" tag={reachTag} />
            <Item to="/whatsapp" icon="whatsapp" label="WhatsApp" tag={reachTag} />
            <Item to="/sms" icon="sms" label="SMS" tag={reachTag} />
            <Item to="/connections" icon="channels" label={SECTION_NAME} tag={reachTag} />
          </Group>

          <Group id="ai" label="AI">
            {automationTools.map((tool) => <Item key={tool.slug} to={tool.route} icon={TOOL_ICON[tool.slug] ?? 'tools'} label={tool.navLabel} tag={reachTag} />)}
            <Item to="/playground" icon="discovery" label="AI Playground" tag={reachTag} />
          </Group>

          <Group id="tools" label="Tools" tag={reachTag}>
            {intelligenceTools.map((tool) => <Item key={tool.slug} to={tool.route} icon={TOOL_ICON[tool.slug] ?? 'tools'} label={tool.navLabel} />)}
          </Group>

          <div className="nav-group-label">Account</div>
          <Item to="/settings" icon="settings" label="Settings" />

          <div className="sidebar-foot">
            <NavLink to="/settings" className={() => 'nav-item'}><Icon name="users" size={17} />Add team members</NavLink>
            {!isPro && planLoaded && <button type="button" className="nav-item" onClick={() => setShowPayment(true)}><Icon name="coins" size={17} />See plans</button>}
            {planLoaded && planKey(plan) !== 'brain' && <NavLink to="/settings" className="cx-btn primary">Upgrade</NavLink>}
          </div>
        </nav>
        {!sidebarCollapsed && <MenuEdge />}
        {!sidebarCollapsed && <div className="dash-menu-back" onClick={() => setSidebarCollapsed(true)} />}
        {sidebarCollapsed && <button type="button" className="dash-sidebar-restore-tab" title="Show the menu" onClick={() => setSidebarCollapsed(false)}>Menu</button>}

        <main className="dash-main">
          <WhatsAppDispatcher />
          <SmsDispatcher />
          <TaskReminders />
          <GoToBox />
          <Outlet />
        </main>
      </div>

      {showPayment && <PaymentModal plan={plan} onClose={() => setShowPayment(false)} />}
    </div>
  );
}
