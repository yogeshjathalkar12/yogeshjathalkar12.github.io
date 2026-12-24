// Built parts that wait for something outside the web app. Set one to true and publish once its condition is met; until then people do not see it.
export const RELEASED: { companyMail: boolean; flowFiles: boolean; serverFiles: boolean } = {
  companyMail: false,   // db/migrations/2026-12-23_company_mail.sql has been run
  flowFiles: false,     // files on sequences, triggers and follow-ups: 2026-12-24_email_attachments_flows.sql has been run AND the new desktop app is out
  serverFiles: false,   // campaign files from server mailboxes: the websites-api part (load_attachments) is live
};
