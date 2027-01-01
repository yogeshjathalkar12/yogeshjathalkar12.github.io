import GuidePanel, { type GuideSection } from '../../components/guide/GuidePanel';
import { EMAIL_TAB_HELP } from '../../lib/emailTabs';

// A link shown as a button under a step title, for the pages people must open (Google's account pages, Raptor's setup form).
function LinkButton({ href, children, external = true }: { href: string; children: React.ReactNode; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      style={{ display: 'inline-block', margin: '0.1rem 0 0.6rem', padding: '0.5rem 0.9rem', background: 'var(--grad)', color: '#fff', borderRadius: 4, textDecoration: 'none', fontSize: '0.7rem', fontWeight: 600 }}
    >
      {children} →
    </a>
  );
}

const SECTIONS: GuideSection[] = [
  {
    id: 'overview',
    label: 'How it works',
    heading: 'How it works',
    intro: (
      <>
        You connect <strong>your own mailbox</strong> and every email goes out from it, slowly and under your name. Raptor keeps to your daily limit and sending
        hours, never emails anyone who asked to stop, and refuses a marketing email without an unsubscribe link. Email needs the <strong>Reach</strong> plan or above.
      </>
    ),
    table: {
      headers: ['Tab', 'What it is for'],
      rows: [
        ['People', EMAIL_TAB_HELP.people],
        ['Connection', EMAIL_TAB_HELP.setup],
        ['Campaigns', EMAIL_TAB_HELP.campaigns],
        ['Segments', EMAIL_TAB_HELP.segments],
        ['Triggers', EMAIL_TAB_HELP.triggers],
        ['Follow-ups', EMAIL_TAB_HELP.followups],
        ['Sequences', EMAIL_TAB_HELP.sequences],
        ['Analytics', EMAIL_TAB_HELP.analytics],
      ],
    },
    note: <><strong>Follow-up or sequence?</strong> A follow-up belongs to one campaign and depends on what the person did with it. A sequence stands on its own: you add people and they get the whole series.</>,
  },
  {
    id: 'who',
    label: 'Your responsibilities',
    heading: 'You are responsible for who you email',
    intro: (
      <>
        Raptor sends what you tell it to, to whom you tell it to. It does not check whether recipients
        have agreed to hear from you, and it cannot make an email lawful. Before connecting a mailbox you
        confirm you understand this.
      </>
    ),
    table: {
      headers: ['Lower risk', 'Higher risk'],
      rows: [
        ['Your customers and past customers', 'Contacts bought or scraped in bulk'],
        ['People who asked for a demo, quote or call', 'Anyone with no connection to your business'],
        ['Businesses you have a real, relevant reason to write to, with an honest sender and an easy opt-out', 'Guessed email addresses'],
      ],
    },
    note: <>Laws differ by country: India (DPDP Act and IT rules), the EU (GDPR and ePrivacy) and the US (CAN-SPAM) treat unsolicited email very differently. If you are unsure, take advice before a campaign. Separately, Gmail, Microsoft and your mail host can limit or suspend a mailbox that sends unwanted mail, and that risk is yours.</>,
  },
  {
    id: 'connect',
    label: '1. Connect a mailbox',
    heading: '1. Connect your mailbox',
    intro: (
      <>
        You connect <strong>one mailbox of your own</strong>. Every email goes out from it, never from a shared address, so your sending reputation stays yours.
        The form is on <a href="https://shoonyaorigins.com/ventures/raptor/app/#/email/setup" style={{ color: 'var(--purple)' }}>Email → Connection</a>.
        It takes about 5 minutes. A <strong>personal Gmail</strong> needs two extra steps first, described in 1a. An address on your <strong>own domain</strong> is described in 1b.
      </>
    ),
    steps: [
      { title: 'Open Email → Connection', body: 'In the Raptor web app, open Email in the sidebar, then the Connection tab. If you already connected a mailbox, press "Add another mailbox" or "Change mailbox settings".' },
      { title: 'Choose your provider', body: <>The list has <strong>Gmail / Google Workspace</strong>, <strong>Outlook / Microsoft 365</strong>, <strong>Zoho Mail</strong>, <strong>Yahoo Mail</strong> and <strong>Another provider</strong>. The mail server, inbox server, port and connection type fill in for you, and you can still edit them. If your email is on your own domain, choose whoever hosts it (see 1b).</> },
      { title: 'Enter your address and the name people see', body: 'Your email address is the one that sends. "Name recipients see" is what appears as the sender, for example "Ravi from Acme".' },
      { title: 'Enter the app password', body: <>Gmail and Microsoft accounts need an <strong>app password</strong>, not your normal password (1a shows how for Gmail). Other mailboxes use their mailbox password. Leave <strong>Username</strong> empty unless your host says it is different from your address.</> },
      { title: 'Add your signature', body: 'Your business name and postal address. Raptor adds it to every email. It makes your emails look genuine and helps if anyone complains.' },
      { title: 'Check the sending rules', body: 'The defaults are safe for a new mailbox: 10 emails on the first day, growing by 5 a day up to 20, sent between 9 and 19 on weekdays. Leave them as they are at first.' },
      { title: 'Confirm your responsibilities and save', body: 'Tick the box (the button will not work without it) and press "Save and connect mailbox". Your password is encrypted on the server before it is stored.' },
      { title: 'Open the Raptor desktop app', body: 'The web page saves your settings. The Raptor desktop app on your computer does the sending, so keep it open and signed in with the same account. It checks the login the first time it sends. Emails you write in the web app wait up to 48 hours for the desktop app to pick them up.' },
      { title: 'Check Domain Health', body: 'On the Analytics tab, confirm SPF, DKIM and DMARC are found for your sending domain. A separate sending domain protects your main one.' },
    ],
    note: <>A new mailbox starts at 10 emails a day and grows by 5 a day up to 20. This is deliberately human-paced. Gmail and Microsoft flag mailboxes that jump in volume, often far below their published limits. You can connect one mailbox per account; a second one needs approval.</>,
  },
  {
    id: 'gmail',
    label: '1a. Gmail: 2-step and app password',
    heading: '1a. Gmail: turn on 2-Step Verification and make an app password',
    intro: (
      <>
        Google will not let Raptor sign in with your normal Gmail password. It needs an <strong>app password</strong>: a 16-character code that works for one app only and can be cancelled at any time without touching your real password.
        Google only lets you make one when <strong>2-Step Verification</strong> is on. Both parts take about 5 minutes. This is for a personal Gmail address (name@gmail.com). A work or school account is different, see the table below.
      </>
    ),
    steps: [
      { title: 'Part A. Sign in to the right Google account', body: <><LinkButton href="https://myaccount.google.com">Open your Google Account</LinkButton><br />Check the picture or initial at the top right is the account you want Raptor to send from. If not, click it and switch account.</> },
      { title: 'Open the Security page', body: <><LinkButton href="https://myaccount.google.com/security">Open Google's Security page</LinkButton><br />Or click <strong>Security</strong> in the left menu of your Google Account.</> },
      { title: 'Find 2-Step Verification', body: 'Under "How you sign in to Google" (some versions say "Signing in to Google"), click 2-Step Verification. If it already says On, skip to Part B.' },
      { title: 'Press Get started and follow the screens', body: 'Google asks for your password, then asks you to add a second step. The simplest is your phone: Google prompts you on your phone, or sends a code by text or call. Use a phone number you always have with you. Google may take up to 7 days to fully trust a new phone number.' },
      { title: 'Turn it on, and save your backup codes', body: <>Finish with <strong>Turn on</strong>. Then, in the same 2-Step Verification page, create <strong>backup codes</strong> and keep them somewhere safe. They are the only way back in if you lose your phone. Google's own help is here: <a href="https://support.google.com/accounts/answer/185839" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--purple)' }}>Turn on 2-Step Verification</a>.</> },
      { title: 'Part B. Open the App passwords page', body: <><LinkButton href="https://myaccount.google.com/apppasswords">Open Google's App passwords page</LinkButton><br />Sign in again if Google asks. The address is myaccount.google.com/apppasswords. If the page says app passwords are not available, see the table below.</> },
      { title: 'Name it and press Create', body: 'In "App name" type Raptor and press Create.' },
      { title: 'Copy the 16-character code', body: <>Google shows the code in a box, in four groups of four letters. <strong>Copy it straight away: Google shows it only once.</strong> Then press Done. If you lose it, delete that app password and make a new one.</> },
      { title: 'Paste it into Raptor', body: <><LinkButton href="https://shoonyaorigins.com/ventures/raptor/app/#/email/setup" external={false}>Open Email → Connection</LinkButton><br />Choose <strong>Gmail / Google Workspace</strong>, type your Gmail address, and paste the code into <strong>App password</strong>. Remove the spaces to be safe. Leave Username empty. The servers fill in by themselves: smtp.gmail.com, port 587, STARTTLS, and imap.gmail.com.</> },
      { title: 'Make sure IMAP is on', body: 'In Gmail, click the gear icon, choose See all settings, then the Forwarding and POP/IMAP tab. If you see "IMAP access", choose Enable IMAP and press Save changes. Raptor needs it to see replies and bounces.' },
    ],
    table: {
      headers: ['What you see', 'Why it happens', 'What to do'],
      rows: [
        ['The App passwords page says it is not available, or you cannot find it', '2-Step Verification is off, or the only second step is a security key, or the account is in Google\'s Advanced Protection Program.', 'Turn on 2-Step Verification with a phone number (Part A). For security-key-only or Advanced Protection accounts, connect a different mailbox to Raptor.'],
        ['It is a work or school account (Google Workspace)', 'Your administrator manages it. Since 1 May 2025 Google no longer supports signing in with only a username and password for these accounts, and the administrator decides whether app passwords are available.', <>Ask your administrator. Google's guide for administrators is <a href="https://knowledge.workspace.google.com/kb/how-to-create-app-passwords-000009237" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--purple)' }}>how to create app passwords</a>. If it is not allowed, connect a different mailbox to Raptor, such as a free Gmail address or an address with another provider.</>],
        ['It worked, then stopped', 'Changing your Google password cancels every app password.', 'Make a new app password (Part B) and enter it again in Raptor (Email → Connection, same address).'],
        ['You lost the code', 'Google shows an app password only once.', 'Delete it on the App passwords page and make a new one.'],
      ],
    },
    note: <>Google itself says app passwords are less secure than "Sign in with Google" and should be used only when an app has no other way in. Raptor connects through your mail server, so an app password is the way in today. Google's own page: <a href="https://support.google.com/accounts/answer/185833" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--purple)' }}>Sign in with app passwords</a>.</>,
  },
  {
    id: 'own-domain',
    label: '1b. Your own domain or another provider',
    heading: '1b. Your own address on your own domain',
    intro: (
      <>
        If your address looks like <strong>name@yourcompany.com</strong>, the settings depend on who hosts your email. Choose that provider in the list. If it is not there, choose <strong>Another provider</strong> and fill in the servers yourself. If your company email is on Google Workspace, read the work-account row in 1a first.
      </>
    ),
    steps: [
      { title: 'Find who hosts your email', body: 'Ask whoever set up your company email, or look at the invoices for it. Common hosts are Zoho Mail, Microsoft 365 and web hosting companies.' },
      { title: 'Find the IMAP and SMTP settings', body: 'Sign in to the host\'s webmail or control panel and look for "IMAP and SMTP settings", "Email client setup" or "Configure mail app". The host lists the mail server (SMTP), the inbox server (IMAP), the port and the connection type.' },
      { title: 'Make sure IMAP access is on', body: 'Some hosts switch it off by default for each mailbox. Without it Raptor cannot see replies and bounces.' },
      { title: 'Create an app password if two-step login is on', body: 'If the mailbox uses two-step login, make an app-specific password in the account\'s security settings and use that in Raptor instead of the normal password.' },
      { title: 'Fill in the form', body: 'Enter the values below in Email → Connection, tick the responsibilities box and save. Then open the desktop app and send a test email to your own address.' },
    ],
    table: {
      headers: ['In the Raptor form', 'What to enter'],
      rows: [
        ['Provider', 'Whoever hosts the mailbox, or "Another provider"'],
        ['Mail server (SMTP)', 'The sending server your host gives you'],
        ['Inbox server (IMAP)', 'The receiving server your host gives you'],
        ['Connection type and Port', 'STARTTLS with port 587, or SSL/TLS with port 465, exactly as your host says'],
        ['Username', 'Usually your full email address. Leave it empty if so'],
        ['App password', 'The mailbox password, or an app password if two-step login is on'],
      ],
    },
    note: <>The list fills these in for you. Gmail: smtp.gmail.com (587, STARTTLS), imap.gmail.com. Outlook / Microsoft 365: smtp.office365.com (587, STARTTLS), outlook.office365.com. Zoho Mail: smtp.zoho.com (465, SSL/TLS), imap.zoho.com. Yahoo: smtp.mail.yahoo.com (465, SSL/TLS), imap.mail.yahoo.com. <strong>Zoho accounts in India use .in servers</strong>: after choosing Zoho, change the two server names to smtp.zoho.in and imap.zoho.in.</>,
  },
  {
    id: 'fix-connect',
    label: '1c. If it will not connect',
    heading: '1c. If it will not connect or send',
    intro: 'Find your symptom, then try the fix. Most problems are the password or the server settings.',
    table: {
      headers: ['What you see', 'Usual cause', 'Fix'],
      rows: [
        ['Login failed or wrong password', 'You used your normal password instead of an app password, the app password was mistyped, 2-Step Verification is off, or the username should be your full address.', 'Make a new app password and paste it with no spaces. Leave Username empty so it uses your address.'],
        ['Cannot connect, or it times out', 'The mail server, port or connection type is wrong.', 'Match them to your host: STARTTLS goes with port 587 and SSL/TLS with port 465.'],
        ['Emails go out but replies and bounces never show', 'IMAP is off, or the inbox server is wrong.', 'Switch IMAP on for the mailbox and check the Inbox server field.'],
        ['Saved, but nothing sends', 'The desktop app is closed or signed in as someone else, it is outside sending hours (9 to 19, weekdays), or today\'s limit was reached.', 'Open the Raptor desktop app signed in with the same account, and wait for the next sending window.'],
        ['"Not sending: this extra mailbox needs approval"', 'A second mailbox on the same account needs approval.', 'Ask Shoonya Origins to approve it.'],
      ],
    },
  },
  {
    id: 'contacts',
    label: '2. Choose who to email',
    heading: '2. Choose who to email',
    intro: <>Everything starts in <strong>Email → People</strong>. It shows your CRM contacts and the people you only email, once each.</>,
    steps: [
      { title: 'Open Email → People', body: 'The groups at the top show where to start: never emailed, emailed without a reply, quiet for a while, or an open deal without a recent email.' },
      { title: 'Add people who are not in your CRM', body: 'Press "Add people" and paste their addresses. They can be emailed without becoming CRM contacts.' },
      { title: 'Tick the people you want', body: 'Filter by city, tag, category or owner first if the list is long. Then press "Create campaign".' },
      { title: 'For a group you use often, make a segment', body: 'Email → Segments saves a group by tag, city, whether they replied, or whether they opened or clicked an earlier campaign. You then choose it in the campaign form.' },
    ],
    note: <>A segment only looks at people already on <strong>this mailbox's email list</strong>. People get onto it when you choose them in People for a campaign, or when you add them there.</>,
  },
  {
    id: 'send',
    label: '3. Send your first email',
    heading: '3. Send your first campaign to yourself',
    steps: [
      { title: 'Choose two or three of your own addresses', body: 'In Email → People, press "Add people", paste your own addresses, tick only those and press "Create campaign".' },
      { title: 'Write the email', body: <>Start from a template or write your own. <code>{'{{first_name}}'}</code> and <code>{'{{company}}'}</code> are filled in for each person; without a first name it says "there".</> },
      { title: 'Choose the days', body: '"How many days before the same person may be emailed again" stops people getting too many emails from you. For a test to yourself, choose "No wait".' },
      { title: 'Create it, then press Send Now', body: 'Creating only saves a draft. Send Now starts it: the first few go out and the rest follow, within your daily limit and sending hours.' },
      { title: 'Check it arrived', body: 'Look in your inbox and your spam folder. If it is in spam, check Domain Health on the Analytics tab before you email customers.' },
    ],
    note: <><strong>No segment and no tag means everyone</strong> on this mailbox's email list. Raptor tells you how many people that is and asks again before it sends.</>,
  },
  {
    id: 'more-tools',
    label: 'Emails that send themselves',
    heading: 'Follow-ups, sequences and triggers',
    steps: [
      { title: 'Follow-ups', body: 'Belong to one campaign: "if it was not opened after 48 hours, send this." Each person gets a follow-up once.' },
      { title: 'Sequences', body: 'A series of emails, each a set number of hours after the one before. Add people to it by address or by tag. An email can also lead to a different next one, depending on whether it was opened or clicked.' },
      { title: 'Triggers', body: <>Send an email, or start a sequence, when something happens in Raptor or in another system such as Shopify. For another system, copy the <code>X-Webhook-Secret</code> when you make it: it is shown once.</> },
      { title: 'They respect your days too', body: 'Somebody another campaign, sequence or trigger emailed recently waits until your number of days is over. Receipts, and emails about something the person just did, go out at once.' },
    ],
  },
  {
    id: 'limits',
    label: 'Limits to know',
    heading: 'Worth knowing before you rely on this',
    steps: [
      { title: 'Sending hours and daily limit', body: 'You set both on the Connection tab. Nothing but receipts and similar service messages goes out outside them.' },
      { title: 'Opens are an estimate', body: 'Some mail apps hide opens and some open every email by themselves. A reply is the surest sign.' },
      { title: 'Provider limits', body: 'If your mailbox says its own limit is reached, a campaign waits and tries again by itself.' },
      { title: 'The transactional tick box', body: 'Skips the daily limit, sending hours and the unsubscribe link. Use it only for real service messages such as a receipt, never for marketing.' },
    ],
  },
];

export default function EmailGuide() {
  return (
    <GuidePanel
      eyebrow="Email Automation · Guide"
      title="Set up and use email automation"
      intro="From connecting your mailbox to your first email, in the order to do it."
      sections={SECTIONS}
    />
  );
}
