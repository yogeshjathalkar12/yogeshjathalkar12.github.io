import { WHATSAPP_TAB_HELP } from '../../lib/sectionTabs';
import GuidePanel, { type GuideSection } from '../../components/guide/GuidePanel';

const SECTIONS: GuideSection[] = [
  {
    id: 'overview',
    label: 'How it works',
    heading: 'How it works',
    intro: (
      <>
        You connect your own WhatsApp Business number, directly to Meta: no reseller and no shared number. One rule of Meta shapes everything here. The first message to
        somebody, such as a broadcast or a sequence, must be a <strong>template that Meta approved before</strong>. For 24 hours after a person writes to you, you may answer
        with free text: by hand in the Inbox, or by itself with a keyword reply or a chat flow.
      </>
    ),
    table: {
      headers: ['Tab', 'What it is for'],
      rows: [
        ['Inbox', WHATSAPP_TAB_HELP.inbox],
        ['Broadcasts', WHATSAPP_TAB_HELP.broadcasts],
        ['Automations: Sequences', WHATSAPP_TAB_HELP.sequences],
        ['Automations: Keyword replies', WHATSAPP_TAB_HELP.triggers],
        ['Automations: Chat flows', WHATSAPP_TAB_HELP.flows],
        ['Connection', WHATSAPP_TAB_HELP.setup],
      ],
    },
  },
  {
    id: 'meta-setup',
    label: '1. Meta setup',
    heading: '1. Set up your Meta WhatsApp Business app',
    steps: [
      { title: 'Create a Meta app', body: 'In Meta Business Manager / developers.facebook.com, create an app with the WhatsApp product added, on your own Business Manager account.' },
      { title: 'Get a phone number', body: 'Add and verify a phone number for WhatsApp Business in that app (a test number works for trying this out; a real number needs its own verification).' },
      { title: 'Create and approve templates', body: <>Any broadcast or sequence message needs a template approved in Meta first — <strong>WhatsApp Manager → Message Templates</strong>. Approval can take from minutes to a day. Plan this before you plan a send date.</> },
      { title: 'Collect three values', body: <>From the app: the <strong>Phone Number ID</strong>, the <strong>WhatsApp Business Account (WABA) ID</strong>, and a permanent <strong>Access Token</strong> (System User token, not a 24-hour test token).</> },
    ],
  },
  {
    id: 'connect',
    label: '2. Connect in Raptor',
    heading: '2. Connect the account in Raptor',
    steps: [
      { title: 'Go to the Connection tab', body: 'Open WhatsApp in the sidebar, then Connection.' },
      { title: 'Fill in the form', body: 'A name, the two IDs, the access token and the app secret. Under each box it says where to find the value.' },
      { title: 'Connect', body: 'Your token is encrypted before it is stored.' },
      { title: 'If sending stops later', body: 'When Raptor says Meta no longer accepts the access token, make a new permanent token and paste it on the Connection tab, next to Save token. Your chats, broadcasts and sequences stay.' },
    ],
    note: <>Sending starts small and grows a little every day up to the limit shown on the number. Meta has its own limit too, which starts at about 250 new people in 24 hours and grows while people do not block or report you</>,
  },
  {
    id: 'webhook',
    label: '3. Connect the webhook',
    heading: '3. Connect the inbound webhook (required for replies and triggers)',
    intro: 'Without this step you can send, but you never see a reply, STOP is not noticed, and keyword replies and chat flows never answer.',
    steps: [
      { title: 'In your Meta app', body: 'Go to WhatsApp → Configuration → Webhook.' },
      { title: 'Callback URL', body: 'Copy it from the Connection tab: it is shown above your connected numbers.' },
      { title: 'Verify token', body: 'Copy it from the same place.' },
      { title: 'App Secret', body: 'In your Meta app open App settings, then Basic, copy the App Secret and save it on the Connection tab. Without it, replies and STOP messages are refused.' },
      { title: 'Subscribe to messages', body: 'Subscribe the webhook to the "messages" field so inbound texts, button taps and delivery statuses all arrive.' },
    ],
  },
  {
    id: 'broadcast',
    label: '4. Send a broadcast',
    heading: '4. Send your first broadcast',
    steps: [
      { title: 'Put people on the list', body: 'On the Broadcasts tab, add your CRM contacts and confirm that they agreed to get WhatsApp messages from you. Nobody else is sent anything.' },
      { title: 'New broadcast', body: 'Give it a name and choose one of your approved templates from the list. If the template has one blank, each person gets their own first name there. If it starts with a picture, video or PDF, add that file.' },
      { title: 'Choose who gets it', body: 'Type a tag to reach only those people. With no tag it goes to everyone on the list who agreed, and Raptor asks you first.' },
      { title: 'Send a test', body: 'Type your own number and press Send a test to see it on your phone.' },
      { title: 'Press Send', body: 'The first 5 go at once. The rest follow by themselves in small groups, inside your sending hours and daily limit. You can pause it, and see how many were delivered, read and answered.' },
    ],
    note: 'When messages fail, the template is usually not approved yet, was paused by Meta, or needs a picture, video or PDF that is missing.',
  },
  {
    id: 'more-tools',
    label: 'Inbox and automations',
    heading: 'The inbox and the automations',
    steps: [
      { title: 'Inbox', body: 'Every chat with your number. Answer, let Raptor suggest an answer that you read first, hand a chat to a colleague, or mark it done. Chats that wait for an answer are on top, and CRM, Today lists them too.' },
      { title: 'Sequences', body: 'Several templates to the same person with hours between them. It stops for a person as soon as they answer. You can see who is in it and take somebody out. To mix WhatsApp with emails and calls, use Email, Automations, Sequences.' },
      { title: 'Keyword replies', body: <>An answer by itself when a message contains a word you choose: text, buttons, a list or products (products need a catalog ID on the number).</> },
      { title: 'Chat flows', body: 'A conversation with several steps: questions, buttons, an AI answer on your own Anthropic account, and a hand-over to a person.' },
      { title: 'STOP', body: 'Somebody who writes “stop”, “unsubscribe” or “opt out” is never sent a broadcast, sequence or reply again.' },
    ],
  },
  {
    id: 'crm-link',
    label: 'CRM linkage',
    heading: 'How this connects to the CRM',
    intro: <>Raptor finds the CRM contact by phone number and puts the chat on that contact. Somebody who is not in the CRM yet still shows in the Inbox, where you can add them with one click</>,
  },
];

export default function WhatsappGuide() {
  return (
    <GuidePanel
      eyebrow="WhatsApp · Guide"
      title="Set up and use WhatsApp"
      intro="Meta has more rules for WhatsApp than there are for email. Read how templates work in the first section before you plan a campaign."
      sections={SECTIONS}
    />
  );
}
