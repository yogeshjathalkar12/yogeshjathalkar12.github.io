// The CRM's icons: one set, one line weight, drawn in the colour of the text beside them.
const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  down: 'm6 9 6 6 6-6', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  phone: 'M6.6 3.5h2.7l1.5 4.2-2 1.5a12 12 0 0 0 6 6l1.5-2 4.2 1.5v2.7a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  whatsapp: 'M4 20l1.2-4A8 8 0 1 1 8 18.9L4 20ZM9.200 9c.3 2.800 2.600 5.200 5.600 5.700l1-1.300-2-1-.9.700a4.500 4.500 0 0 1-1.900-1.900l.7-.9-1-2L9.200 9Z',
  message: 'M4 5h16v11H11l-4 3.500V16H4zM8 9.500h8M8 12.500h5',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3.500V7M15 3.500V7',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4.500l3 1.500',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20a7.500 7.500 0 0 1 15 0',
  users: 'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM2.500 19.500a6.500 6.500 0 0 1 13 0M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.200a6.500 6.500 0 0 1 3.500 5.300',
  building: 'M5 20V5h9v15M14 10h5v10M3 20h18M8 9h3M8 12.500h3M8 16h3',
  filter: 'M4 6h16M7 12h10M10 18h4',
  columns: 'M4 5h16v14H4zM9.500 5v14M14.500 5v14',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  board: 'M4 5h4.500v14H4zM10 5h4.500v9H10zM16 5h4v6h-4z',
  upload: 'M12 16V5M7.500 9 12 4.500 16.500 9M5 19.500h14',
  download: 'M12 4.500v11M7.500 11.500 12 16l4.500-4.500M5 19.500h14',
  history: 'M4.500 12a7.500 7.500 0 1 0 2.400-5.500L4.500 9M4.500 4.500V9H9M12 8.500V12l2.500 1.500',
  settings: 'M5 7h8M17 7h2M5 17h2M11 17h8M15 5v4M9 15v4',
  trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v6M13.500 10.500v6',
  alert: 'M12 4.500 3.500 19.500h17zM12 10v4.500M12 17h.01',
  note: 'M6 4h9l4 4v12H6zM14.500 4v4.500H19M9 12h6M9 15.500h4',
  meeting: 'M4 6h16v10H4zM9 20h6M12 16v4',
  file: 'M7 3.500h7l4 4V20.500H7zM13.500 3.500V8H18',
  edit: 'M5 19l.8-3.700L15.500 5.500l3 3-9.800 9.700zM13.500 7.500l3 3',
  up: 'M12 19V5.500M6.500 11 12 5.500 17.500 11', downArrow: 'M12 5v13.500M6.500 13 12 18.500 17.500 13',
  bolt: 'M13 3.500 5.500 13.500H12l-1 7L18.500 10.500H12z',
  coins: 'M9 5a5 5 0 1 0 0 10A5 5 0 0 0 9 5ZM14 9.200a5 5 0 1 1-4.800 7.300',
  fold: 'M4 12h6M7.500 9l3 3-3 3M20 12h-6M16.500 9l-3 3 3 3',
  tag: 'M4 4.500h7.500L20 13l-7 7-8.500-8.500zM8 8.500h.01',
  link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
  merge: 'M6 4v5a4 4 0 0 0 4 4h8M6 20v-3a4 4 0 0 1 4-4M15 10l3.500 3-3.500 3',
  star: 'm12 4 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5zM10 20.5h4',
  panel: 'M4 5h16v14H4zM9.5 5v14',
  logout: 'M14 5H6v14h8M10.5 12H20M16.5 8.5 20 12l-3.5 3.5',
  external: 'M10 5H5v14h14v-5M13.5 4.5h6v6M19 5l-8 8',
  mic: 'M12 3.5a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v3.5',
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M8.5 5.5v13M15.5 5.5v13', stop: 'M6.5 6.5h11v11h-11z',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5L19.5 9M19.5 4.5V9H15',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  globe: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM4 12h16M12 4c2.2 2.3 3.3 5 3.3 8s-1.1 5.7-3.3 8c-2.2-2.3-3.3-5-3.3-8s1.1-5.7 3.3-8Z',
  spark: 'M12 4l1.9 5.1L19 11l-5.1 1.9L12 18l-1.9-5.1L5 11l5.1-1.9zM18.5 16.5v4M16.5 18.5h4',
  pin: 'M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11ZM12 7.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 12h.01',
  send: 'M20 4 3.5 10.5l6.5 3 3 6.5zM10 13.5 20 4',
  headphones: 'M4.5 14v-2a7.5 7.5 0 0 1 15 0v2M4.5 14h3v5.5h-3zM16.5 14h3v5.5h-3z',
  speaker: 'M4.5 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9a4.2 4.2 0 0 1 0 6',
  copy: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9',
  linkedin: 'M5 9.5V19M5 5.5h.01M10 19V9.5M10 13.5c0-2.5 1.5-4 3.8-4s3.7 1.4 3.7 4V19',
  eye: 'M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 11v5M12 8h.01',
  inbox: 'M4 13.500 6.500 5h11l2.500 8.500V19H4zM4 13.500h4.500l1.500 2.500h4l1.500-2.500H20',
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="cx-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.6 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

const KIND: Record<string, IconName> = { email: 'mail', call: 'phone', meeting: 'meeting', note: 'note', whatsapp: 'whatsapp', sms: 'message' };
/** The icon of one kind of activity (call, email, meeting...). */
export const kindIcon = (type?: string | null): IconName => KIND[type || ''] || 'note';
const NAMES: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'Text message' };
export const kindName = (type?: string | null): string => NAMES[type || ''] || (type ? type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ') : 'Note');
