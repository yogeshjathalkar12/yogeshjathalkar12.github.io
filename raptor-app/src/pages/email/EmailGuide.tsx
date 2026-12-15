import GuidePanel, { type GuideSection } from '../../components/guide/GuidePanel';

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
        Email automation is a <strong>Pro</strong> feature. You connect <strong>your own mailbox</strong> (Google Workspace, Microsoft 365, Zoho or any
        provider that gives you SMTP details). Every email goes out from that mailbox, at a human pace,
        under your name. Contacts reach the email system through a <strong>CRM broadcast</strong>, a{' '}
        <strong>sequence enrolment</strong> or a <strong>trigger event</strong>. A scheduler calls this
        server every 1–3 minutes to send the next batch, respecting your daily limit, business hours
        (09:00–18:59 India time) and the suppression list. Every non-transactional email must include
        an unsubscribe link — Raptor refuses to send one that doesn't.
      </>
    ),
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
        The form is on <a href="https://shoonyaorigins.com/ventures/raptor/app/#/email/setup" style={{ color: 'var(--purple)' }}>Email → Setup</a>.
        It takes about 5 minutes. A <strong>personal Gmail</strong> needs two extra steps first, described in 1a. An address on your <strong>own domain</strong> is described in 1b.
      </>
    ),
    steps: [
      { title: 'Open Email → Setup', body: 'In the Raptor web app, open Email in the sidebar, then the Setup tab. If you already connected a mailbox, press "Add another mailbox" or "Change mailbox settings".' },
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
      { title: 'Paste it into Raptor', body: <><LinkButton href="https://shoonyaorigins.com/ventures/raptor/app/#/email/setup" external={false}>Open Email → Setup</LinkButton><br />Choose <strong>Gmail / Google Workspace</strong>, type your Gmail address, and paste the code into <strong>App password</strong>. Remove the spaces to be safe. Leave Username empty. The servers fill in by themselves: smtp.gmail.com, port 587, STARTTLS, and imap.gmail.com.</> },
      { title: 'Make sure IMAP is on', body: 'In Gmail, click the gear icon, choose See all settings, then the Forwarding and POP/IMAP tab. If you see "IMAP access", choose Enable IMAP and press Save changes. Raptor needs it to see replies and bounces.' },
    ],
    table: {
      headers: ['What you see', 'Why it happens', 'What to do'],
      rows: [
        ['The App passwords page says it is not available, or you cannot find it', '2-Step Verification is off, or the only second step is a security key, or the account is in Google\'s Advanced Protection Program.', 'Turn on 2-Step Verification with a phone number (Part A). For security-key-only or Advanced Protection accounts, connect a different mailbox to Raptor.'],
        ['It is a work or school account (Google Workspace)', 'Your administrator manages it. Since 1 May 2025 Google no longer supports signing in with only a username and password for these accounts, and the administrator decides whether app passwords are available.', <>Ask your administrator. Google's guide for administrators is <a href="https://knowledge.workspace.google.com/kb/how-to-create-app-passwords-000009237" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--purple)' }}>how to create app passwords</a>. If it is not allowed, connect a different mailbox to Raptor, such as a free Gmail address or an address with another provider.</>],
        ['It worked, then stopped', 'Changing your Google password cancels every app password.', 'Make a new app password (Part B) and enter it again in Raptor (Email → Setup, same address).'],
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
      { title: 'Fill in the form', body: 'Enter the values below in Email → Setup, tick the responsibilities box and save. Then open the desktop app and send a test email to your own address.' },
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
    label: '2. Get contacts in',
    heading: '2. Get contacts into the email system',
    intro: <>There is no import screen in Email itself. Contacts arrive one of three ways:</>,
    steps: [
      { title: 'A broadcast from the CRM (easiest)', body: <>CRM → Marketing → build an audience segment (by status/lead score) → Send Broadcast. This is the fastest route to a first real send.</> },
      { title: 'Sequence enrolment', body: 'On a sequence card, press Enroll Contacts and type emails or an audience tag.' },
      { title: 'A trigger event', body: 'An external event (signup, purchase) posted to your account\'s webhook creates the contact and can fire an email or start a sequence.' },
    ],
    note: <>Only the email address carries over automatically. <code>{'{{first_name}}'}</code> and <code>{'{{company}}'}</code> will show as blank or "there" unless the contact already exists in the email system with those fields set.</>,
  },
  {
    id: 'send',
    label: '3. Send your first email',
    heading: '3. Send your first broadcast',
    steps: [
      { title: 'CRM → Marketing', body: 'Create an audience segment (a status and, optionally, a minimum lead score).' },
      { title: 'Fill in the broadcast', body: <>Pick your mailbox, the segment, a subject, and the body. <strong>The body box is plain HTML</strong> — write paragraphs as <code>{'<p>text</p>'}</code>, not plain line breaks.</> },
      { title: 'Send Broadcast', body: 'Raptor adds an unsubscribe footer automatically if you forgot one, sends the first batch immediately, and the rest follows on the next scheduler ticks.' },
    ],
  },
  {
    id: 'more-tools',
    label: 'Campaigns, sequences, triggers',
    heading: 'Campaigns, Sequences, Triggers and Follow-ups',
    steps: [
      { title: 'Campaigns', body: <>One-off sends with a full block editor, spintax (<code>{'{Hi|Hello|Hey}'}</code>), merge tags, and optional A/B testing. <strong>Send Now</strong> sends one batch of 3 immediately; the scheduler continues it after that.</> },
      { title: 'Segments', body: 'Filter by tag or email engagement (opened/clicked), for use inside a campaign.' },
      { title: 'Sequences', body: 'A multi-step drip, each step with its own delay in hours, with optional branching on open/click.' },
      { title: 'Triggers', body: <>Send an email — or enrol someone into a sequence — when an event arrives at your account's webhook. Copy the <code>X-Webhook-Secret</code> when you generate it; it is shown once.</> },
      { title: 'Follow-ups', body: 'Branch off an existing campaign: "if not opened after 48h, send this." Each rule fires exactly once per recipient.' },
    ],
  },
  {
    id: 'limits',
    label: 'Limits to know',
    heading: 'Worth knowing before you rely on this',
    steps: [
      { title: 'Sending hours', body: 'Fixed at 09:00–18:59 India time. Not adjustable from this screen yet.' },
      { title: 'Personalisation', body: 'Limited to the email address by default — see the note in section 2.' },
      { title: 'Provider limits', body: 'If your mailbox reports "limit reached," a campaign pauses for about 15 minutes and retries automatically. Sequences, triggers and follow-ups currently treat that as a failed send for that one recipient.' },
      { title: 'Transactional flag', body: 'Skips the daily cap, business hours and the unsubscribe requirement — use only for genuine service messages (a receipt, an OTP), never for marketing.' },
    ],
  },
];

export default function EmailGuide() {
  return (
    <GuidePanel
      eyebrow="Email Automation · Guide"
      title="Set up and use email automation"
      intro="A working path from zero to a real send, using only what is live in this build today."
      sections={SECTIONS}
    />
  );
}
