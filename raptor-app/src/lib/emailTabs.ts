// What each Email tab is for, in one plain line (shown under the tabs of the web app), and who a campaign goes to.
export const EMAIL_TAB_HELP: Record<string, string> = {
  people: 'Everybody you can email, once each, and who you have not emailed yet. Start here: choose people, then create a campaign.',
  setup: 'The mailbox your emails go out from. Connect it once.',
  campaigns: 'One email to many people. Nothing is sent until you press Send Now.',
  segments: 'Saved groups of people, such as everybody in Pune who did not reply. Make one here, then choose it in a campaign.',
  triggers: 'Emails that go out by themselves when something happens, such as a sign-up or a purchase.',
  followups: 'A second email after a campaign, depending on whether the person opened it or clicked.',
  sequences: 'Several emails to the same person, with time between them. They run by themselves once you add people.',
  analytics: 'What was sent, opened, clicked and bounced, and whether your domain is set up well for email.',
  guide: 'How to connect a mailbox and send your first email, step by step.',
};

export const tabHelp = (path: string): string => EMAIL_TAB_HELP[(path.split('/email/')[1] || '').split(/[/?]/)[0]] || '';

/** A campaign with no segment and no tag goes to the mailbox's whole email list. */
export const goesToEveryone = (c: { segment_id?: unknown; audience_tag?: string | null }): boolean => !c.segment_id && !(c.audience_tag || '').trim();

export const everyoneText = (count: number | null): string =>
  count === null ? 'everyone on this mailbox’s email list' : count === 1 ? 'the 1 person on this mailbox’s email list' : `all ${count.toLocaleString('en-IN')} people on this mailbox’s email list`;
