import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Suspense } from 'react';
import { AuthProvider } from './hooks/AuthContext';
import { ToastProvider } from './hooks/ToastContext';
import { CreditsProvider } from './hooks/CreditsContext';
import { ThemeProvider } from './hooks/ThemeContext';
import { CurrencyProvider } from './hooks/CurrencyContext';
import { OrgProvider } from './hooks/OrgContext';
import { RequireAuth } from './components/RequireAuth';
import OrgGate from './components/OrgGate';
import MfaGate from './components/MfaGate';
import ProGate, { PRO_COPY } from './components/ProGate';
import DashboardHome from './pages/DashboardHome';
import Settings from './pages/Settings';
import { DashboardLayout } from './layouts/DashboardLayout';
import { TOOLS } from './tools/registry';
import { NotificationsProvider } from './hooks/NotificationsContext';
import { NotificationOverlay } from './components/NotificationOverlay';

/* crm files */
import CrmLayout from './layouts/CrmLayout';
import CrmPipeline from './pages/crm/CrmPipeline';
import CrmContacts from './pages/crm/CrmContacts';
import CrmCompanies from './pages/crm/CrmCompanies';
import CrmActivity from './pages/crm/CrmActivity';
import CrmAutomations from './pages/crm/CrmAutomations';
import CrmCampaigns from './pages/crm/CrmCampaigns';
import CrmTickets from './pages/crm/CrmTickets';
import CrmAnalytics from './pages/crm/CrmAnalytics';
import CrmMarketing from './pages/crm/CrmMarketing';
import CrmGuide from './pages/crm/CrmGuide';
import CrmTasks from './pages/crm/CrmTasks';
import CrmReports from './pages/crm/CrmReports';
import CrmForms from './pages/crm/CrmForms';
import CrmBooking from './pages/crm/CrmBooking';
import CrmApi from './pages/crm/CrmApi';
import CrmDashboard from './pages/crm/CrmDashboard';
import CrmQuotes from './pages/crm/CrmQuotes';
import CrmForecast from './pages/crm/CrmForecast';
import CrmAttention from './pages/crm/CrmAttention';
import CrmWeekly from './pages/crm/CrmWeekly';
import CrmInbox from './pages/crm/CrmInbox';
import CrmMail from './pages/crm/CrmMail';
import CrmTrash from './pages/crm/CrmTrash';

/* desktop sync files */
import SyncLayout from './layouts/SyncLayout';
import SyncPipeline from './pages/sync/SyncPipeline';
import SyncDna from './pages/sync/SyncDna';
import SyncDossiers from './pages/sync/SyncDossiers';
import SyncPitches from './pages/sync/SyncPitches';
import SyncCompetitors from './pages/sync/SyncCompetitors';
import TabsLayout, { CALL_TABS, COMPETITOR_TABS } from './layouts/TabsLayout';
import CompetitorList from './pages/competitors/CompetitorList';
import CompetitorDetail from './pages/competitors/CompetitorDetail';
import CompetitorFeed from './pages/competitors/CompetitorFeed';
import CompetitorWinLoss from './pages/competitors/CompetitorWinLoss';
import CompetitorSettings from './pages/competitors/CompetitorSettings';
import CallsList from './pages/calls/CallsList';
import CallDetail from './pages/calls/CallDetail';
import CallsTeam from './pages/calls/CallsTeam';
import CallsAsk from './pages/calls/CallsAsk';
import CallsLibrary from './pages/calls/CallsLibrary';
import CallsPhone from './pages/calls/CallsPhone';
import CallsScorecards from './pages/calls/CallsScorecards';
import CallsWatchWords from './pages/calls/CallsWatchWords';

/* email files */
import EmailLayout from './layouts/EmailLayout';
import EmailConnectionSetup from './pages/email/EmailConnectionSetup';
import EmailCampaigns from './pages/email/EmailCampaigns';
import EmailTriggers from './pages/email/EmailTriggers';
import EmailFollowups from './pages/email/EmailFollowups';
import EmailSequences from './pages/email/EmailSequences';
import EmailSegments from './pages/email/EmailSegments';
import EmailAnalytics from './pages/email/EmailAnalytics';
import EmailGuide from './pages/email/EmailGuide';

/* whatsapp files */
import WhatsappLayout from './layouts/WhatsappLayout';
import WaConnectionSetup from './pages/whatsapp/WaConnectionSetup';
import WaBroadcasts from './pages/whatsapp/WaBroadcasts';
import WaSequences from './pages/whatsapp/WaSequences';
import WaTriggers from './pages/whatsapp/WaTriggers';
import WaInbox from './pages/whatsapp/WaInbox';
import WaFlows from './pages/whatsapp/WaFlows';
import WaFlowBuilder from './pages/whatsapp/WaFlowBuilder';
import WhatsappGuide from './pages/whatsapp/WhatsappGuide';

/* connections */
import SmsSection from './pages/connections/hub/SmsSection';
import Connections from './pages/connections/Connections';

/* playground */
import Playground from './pages/playground/Playground';

function ToolFallback() {
  return (
    <div style={{ padding: '3rem', textAlign: 'center' }}>
      <span className="arsenal-spinner" />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <HashRouter>
        <AuthProvider>
          <OrgProvider>
          <ToastProvider>
            <CreditsProvider>
              <CurrencyProvider>
              <NotificationsProvider>
                <NotificationOverlay />
                <Routes>
                  <Route element={<RequireAuth><MfaGate><OrgGate><DashboardLayout /></OrgGate></MfaGate></RequireAuth>}>
                    <Route path="/dashboard" element={<DashboardHome />} />

                    <Route path="/competitors" element={<ProGate {...PRO_COPY.competitors}><TabsLayout tabs={COMPETITOR_TABS} /></ProGate>}>
                      <Route index element={<CompetitorList />} />
                      <Route path="updates" element={<CompetitorFeed />} />
                      <Route path="win-loss" element={<CompetitorWinLoss />} />
                      <Route path="settings" element={<CompetitorSettings />} />
                      <Route path=":id" element={<CompetitorDetail />} />
                    </Route>

                    <Route path="/calls" element={<ProGate {...PRO_COPY.calls}><TabsLayout tabs={CALL_TABS} /></ProGate>}>
                      <Route index element={<CallsList />} />
                      <Route path="ask" element={<CallsAsk />} />
                      <Route path="team" element={<CallsTeam />} />
                      <Route path="library" element={<CallsLibrary />} />
                      <Route path="phone" element={<CallsPhone />} />
                      <Route path="scorecards" element={<CallsScorecards />} />
                      <Route path="watch-words" element={<CallsWatchWords />} />
                      <Route path=":id" element={<CallDetail />} />
                    </Route>
                    <Route path="/settings" element={<Settings />} />

                    <Route path="/crm" element={<CrmLayout />}>
                      <Route index element={<Navigate to="dashboard" replace />} />
                      <Route path="overview" element={<Navigate to="/crm/dashboard" replace />} />      {/* the old Overview tab is now the top of the Dashboard */}
                      <Route path="pipeline" element={<CrmPipeline />} />
                      <Route path="contacts" element={<CrmContacts />} />
                      <Route path="companies" element={<CrmCompanies />} />
                      <Route path="tasks" element={<CrmTasks />} />
                      <Route path="reports" element={<CrmReports />} />
                      <Route path="forms" element={<CrmForms />} />
                      <Route path="booking" element={<CrmBooking />} />
                      <Route path="api" element={<CrmApi />} />
                      <Route path="dashboard" element={<CrmDashboard />} />
                      <Route path="quotes" element={<CrmQuotes />} />
                      <Route path="forecast" element={<CrmForecast />} />
                      <Route path="attention" element={<CrmAttention />} />
                      <Route path="weekly" element={<CrmWeekly />} />
                      <Route path="inbox" element={<CrmInbox />} />
                      <Route path="mail" element={<CrmMail />} />
                      <Route path="trash" element={<CrmTrash />} />
                      <Route path="activity" element={<CrmActivity />} />
                      <Route path="automations" element={<CrmAutomations />} />
                      <Route path="campaigns" element={<CrmCampaigns />} />
                      <Route path="tickets" element={<CrmTickets />} />
                      <Route path="analytics" element={<CrmAnalytics />} />
                      <Route path="marketing" element={<CrmMarketing />} />
                      <Route path="guide" element={<CrmGuide />} />
                    </Route>

                    <Route path="/sync" element={<ProGate {...PRO_COPY.sync}><SyncLayout /></ProGate>}>
                      <Route index element={<Navigate to="pipeline" replace />} />
                      <Route path="pipeline" element={<SyncPipeline />} />
                      <Route path="dna" element={<SyncDna />} />
                      <Route path="dossiers" element={<SyncDossiers />} />
                      <Route path="pitches" element={<SyncPitches />} />
                      <Route path="competitors" element={<SyncCompetitors />} />
                    </Route>

                    <Route path="/email" element={<ProGate {...PRO_COPY.email}><EmailLayout /></ProGate>}>
                      <Route index element={<Navigate to="setup" replace />} />
                      <Route path="setup" element={<EmailConnectionSetup />} />
                      <Route path="campaigns" element={<EmailCampaigns />} />
                      <Route path="triggers" element={<EmailTriggers />} />
                      <Route path="followups" element={<EmailFollowups />} />
                      <Route path="sequences" element={<EmailSequences />} />
                      <Route path="segments" element={<EmailSegments />} />
                      <Route path="analytics" element={<EmailAnalytics />} />
                      <Route path="guide" element={<EmailGuide />} />
                    </Route>

                    <Route path="/whatsapp" element={<ProGate {...PRO_COPY.whatsapp}><WhatsappLayout /></ProGate>}>
                      <Route index element={<Navigate to="setup" replace />} />
                      <Route path="setup" element={<WaConnectionSetup />} />
                      <Route path="inbox" element={<WaInbox />} />
                      <Route path="flows" element={<WaFlows />} />
                      <Route path="flows/:flowId" element={<WaFlowBuilder />} />
                      <Route path="broadcasts" element={<WaBroadcasts />} />
                      <Route path="sequences" element={<WaSequences />} />
                      <Route path="triggers" element={<WaTriggers />} />
                      <Route path="guide" element={<WhatsappGuide />} />
                    </Route>

                    <Route path="/sms" element={<ProGate {...PRO_COPY.sms}><SmsSection /></ProGate>} />

                    <Route path="/connections" element={<ProGate {...PRO_COPY.connections}><Connections /></ProGate>} />

                    <Route path="/playground" element={<ProGate {...PRO_COPY.playground}><Playground /></ProGate>} />

                    {TOOLS.map((tool) => {
                      const ToolComponent = tool.component;
                      return (
                        <Route
                          key={tool.slug}
                          path={tool.route}
                          element={
                            <Suspense fallback={<ToolFallback />}>
                              <ProGate {...(tool.slug === 'content' ? PRO_COPY.content : PRO_COPY.tools)}><ToolComponent /></ProGate>
                            </Suspense>
                          }
                        />
                      );
                    })}
                  </Route>

                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </NotificationsProvider>
              </CurrencyProvider>
            </CreditsProvider>
          </ToastProvider>
          </OrgProvider>
        </AuthProvider>
      </HashRouter>
    </ThemeProvider>
  );
}