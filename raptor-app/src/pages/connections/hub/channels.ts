// The channels of the Connections section: one tab each, plus Home. `providers` are the connection types that belong to the tab.

export interface Channel { key: string; label: string; short: string; providers: string[]; blurb: string }

// What this whole section is called in the sidebar, its page title and the upgrade screen. Change it here and everywhere follows.
export const SECTION_NAME = 'Channels';

export const HOME = 'home';

export const CHANNELS: Channel[] = [
  { key: 'youtube', label: 'YouTube', short: 'YouTube', providers: ['youtube_public', 'youtube_account'], blurb: 'Your channel, your videos and what viewers say about them.' },
  { key: 'instagram', label: 'Instagram', short: 'Instagram', providers: ['instagram_public', 'meta_instagram'], blurb: 'Your followers and posts, and the direct messages and comments people send you.' },
  { key: 'facebook', label: 'Facebook', short: 'Facebook', providers: ['meta_page'], blurb: 'Your Page’s followers and posts, and the messages and comments people send you.' },
  { key: 'leads', label: 'Lead Ads', short: 'Lead Ads', providers: ['meta_leads'], blurb: 'People who fill in your Facebook and Instagram lead forms, the moment they do.' },
  { key: 'analytics', label: 'Google Analytics', short: 'Analytics', providers: ['ga4'], blurb: 'Who visits your website, what they read and where they come from.' },
  { key: 'reviews', label: 'Reviews', short: 'Reviews', providers: ['google_reviews'], blurb: 'Your Google star rating and what customers write about you.' },
  { key: 'payments', label: 'Payments & Webhooks', short: 'Payments', providers: ['razorpay', 'stripe', 'webhook'], blurb: 'Money coming in, from Razorpay, Stripe or any tool that can send a webhook.' },
  { key: 'alerts', label: 'Slack & Teams', short: 'Slack & Teams', providers: ['slack', 'teams'], blurb: 'Tell your team the moment something worth knowing happens.' },
  { key: 'telegram', label: 'Telegram', short: 'Telegram', providers: ['telegram'], blurb: 'Alerts in Telegram, and a bot people can message.' },
  { key: 'sms', label: 'SMS', short: 'SMS', providers: ['sms_twilio'], blurb: 'Text people one at a time from your own Twilio number: an inbox, follow-ups that stop when they reply, and automatic answers.' },
  { key: 'crm', label: 'HubSpot', short: 'HubSpot', providers: ['hubspot'], blurb: 'Adds new contacts both ways and puts call summaries on HubSpot contacts. Nothing is ever changed or deleted.' },
  { key: 'news', label: 'News', short: 'News', providers: ['news_feed'], blurb: 'Headlines about your competitors, customers and topics.' },
];

export const channelOf = (provider: string): Channel | undefined => CHANNELS.find((c) => c.providers.includes(provider));
export const allProviders = (): string[] => CHANNELS.flatMap((c) => c.providers);
