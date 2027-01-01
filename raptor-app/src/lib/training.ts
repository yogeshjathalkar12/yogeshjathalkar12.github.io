// "Learn Raptor": a short list of first steps that ticks itself off from what the person really did (db/migrations/2027-01-06_d_training.sql). The same list
// for the web app, the PC app and the phone (the two copies are generated: scripts/port_web_screens.mjs and port_phone_logic.mjs). No score, no ranking.
export type TrainingApp = 'web' | 'pc' | 'phone';
export interface TrainingAnswer { lead: boolean; hidden: boolean; done: Record<string, boolean> }
export interface TrainingStep { key: string; title: string; why: string; to: string; done: boolean }

interface Step { key: string; title: string; why: string; web: string; pc?: string; phone?: string; lead?: boolean; outreach?: boolean }
// to: an address in the web app and the PC app, a screen in the phone app. No address = that app does not show the step.
const STEPS: Step[] = [
  { key: 'contact', title: 'Add a contact', why: 'Calls, emails and deals all start with a person.', web: '/crm/contacts', pc: '/crm/contacts', phone: 'ContactEdit' },
  { key: 'call', title: 'Write down how a call went', why: 'One line after a call, and nobody has to remember it.', web: '/crm/contacts', pc: '/crm/contacts', phone: 'Contacts' },
  { key: 'deal', title: 'Add a deal', why: 'Shows what you are working on and what it is worth.', web: '/crm/pipeline', pc: '/crm/pipeline', phone: 'Deals' },
  { key: 'task', title: 'Make a task with a date', why: 'Raptor reminds you on the day, so no promise is forgotten.', web: '/crm/tasks', pc: '/crm/tasks', phone: 'TaskEdit' },
  { key: 'tick', title: 'Tick off a task', why: 'Keeps your list to what is still open.', web: '/crm/tasks', pc: '/crm/tasks', phone: 'Tasks' },
  { key: 'mailbox', title: 'Connect your mailbox', why: 'Emails go out from your own address.', web: '/email/setup', outreach: true },
  { key: 'email', title: 'Send your first emails', why: 'Start with a few people you know. Raptor shows who answered.', web: '/email/campaigns', pc: '/email', outreach: true },
  { key: 'phone', title: 'Use Raptor on your phone', why: 'Your contacts, tasks and alerts, also away from your desk.', web: 'https://shoonyaorigins.com/ventures/raptor/', pc: 'https://shoonyaorigins.com/ventures/raptor/' },
  { key: 'whatsapp', title: "Connect your company's WhatsApp number", why: 'Chats land in one inbox that the whole team can answer.', web: '/whatsapp/setup', pc: '/whatsapp/setup', lead: true, outreach: true },
  { key: 'team', title: 'Invite a teammate', why: 'Everybody works from the same contacts, and you choose what each may see.', web: '/settings', pc: '/settings', lead: true },
];

/** The steps for this person in this app. outreach: their plan includes email and WhatsApp. A step the database knows nothing about is left out. */
export function trainingSteps(answer: TrainingAnswer | null, app: TrainingApp, outreach = true): TrainingStep[] {
  if (!answer) return [];
  return STEPS.filter((s) => s[app] && s.key in answer.done && (!s.lead || answer.lead) && (!s.outreach || outreach))
    .map((s) => ({ key: s.key, title: s.title, why: s.why, to: s[app]!, done: !!answer.done[s.key] }));
}

/** Shown until everything is done or the person hides it. */
export const trainingOpen = (answer: TrainingAnswer | null, steps: TrainingStep[]): boolean => !!answer && !answer.hidden && steps.some((s) => !s.done);

export const SHOWN = 3;            // open steps at a time, so the list never looks like homework
