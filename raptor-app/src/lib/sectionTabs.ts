// The tabs of Email and WhatsApp: a short first row, and a small second row where one of them holds several pages. Every page keeps the address it always had.
// `label` is the page's own name (also in the Go to box).
export interface SectionPage { path: string; label: string }
export interface SectionTab { name: string; pages: SectionPage[] }

export const EMAIL_SECTION: SectionTab[] = [
  { name: 'Audience', pages: [{ path: '/email/people', label: 'People' }, { path: '/email/segments', label: 'Segments' }] },
  { name: 'Campaigns', pages: [{ path: '/email/campaigns', label: 'Campaigns' }] },
  { name: 'Automations', pages: [{ path: '/email/sequences', label: 'Sequences' }, { path: '/email/followups', label: 'Follow-ups' }, { path: '/email/triggers', label: 'Triggers' }] },
  { name: 'Analytics', pages: [{ path: '/email/analytics', label: 'Analytics' }] },
  { name: 'Mailbox', pages: [{ path: '/email/setup', label: 'Mailbox' }] },
  { name: 'Guide', pages: [{ path: '/email/guide', label: 'Guide' }] },
];

export const WHATSAPP_SECTION: SectionTab[] = [
  { name: 'Inbox', pages: [{ path: '/whatsapp/inbox', label: 'Inbox' }] },
  { name: 'Broadcasts', pages: [{ path: '/whatsapp/broadcasts', label: 'Broadcasts' }] },
  { name: 'Automations', pages: [{ path: '/whatsapp/sequences', label: 'Sequences' }, { path: '/whatsapp/triggers', label: 'Keyword replies' }, { path: '/whatsapp/flows', label: 'Chat flows' }] },
  { name: 'Connection', pages: [{ path: '/whatsapp/setup', label: 'Connection' }] },
  { name: 'Guide', pages: [{ path: '/whatsapp/guide', label: 'Guide' }] },
];

export const pagesOf = (section: SectionTab[]): SectionPage[] => section.flatMap((t) => t.pages);

const holds = (page: SectionPage, path: string) => path === page.path || path.startsWith(`${page.path}/`);
export const tabOf = (section: SectionTab[], path: string): SectionTab | undefined => section.find((t) => t.pages.some((p) => holds(p, path)));

export const WHATSAPP_TAB_HELP: Record<string, string> = {
  inbox: 'Every chat with your number. Answer here, or let Raptor suggest an answer.',
  broadcasts: 'One approved message to many people who agreed to hear from you. Nothing is sent until you press Send.',
  sequences: 'Several messages to the same person, with time between them. It stops for a person as soon as they answer.',
  triggers: 'An answer that goes out by itself when a message contains a word you choose, such as “price”.',
  flows: 'A whole conversation that runs by itself: questions, buttons and an AI answer, until a person takes over.',
  setup: 'The WhatsApp Business number your messages go out from. Connect it once.',
  guide: 'How to connect a number and send your first message, step by step.',
};
export const whatsappHelp = (path: string): string => WHATSAPP_TAB_HELP[(path.split('/whatsapp/')[1] || '').split(/[/?]/)[0]] || '';
