// The small symbols beside the menu entries: the same drawings as the PC app's menu (raptor-ui/src/theme/NavIcon.js), plus the pages only the web has.
const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  crm: 'M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2V4zM9 9h6M9 13h6',
  email: 'M3 6h18v12H3zM3 7l9 7 9-7',
  whatsapp: 'M4 20l1.4-4.2A8 8 0 1112 20a8 8 0 01-3.6-.9L4 20zM9 9.5c.4 2.2 2.3 4.1 5.3 5l1.2-1.4-1.6-.9-.9.7c-.9-.4-1.6-1.100-2-2l.7-.9-.9-1.600z',
  sdr: 'M12 3v3M8 3h8M5 7h14v11H5zM9.500 12h.01M14.500 12h.01M9 15.500h6M2 11v4M22 11v4',
  sms: 'M4 5h16v11H9l-5 4zM8 10h8M8 13h5',
  channels: 'M12 13a1 1 0 100-2 1 1 0 000 2zM8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.5 5.5a9 9 0 000 13M18.5 5.5a9 9 0 010 13',
  prospects: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5.200-5.200',
  discovery: 'M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200zM19 3v4M17 5h4',
  copilot: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6',
  history: 'M3 12a9 9 0 109-9 9 9 0 00-6.400 2.600L3 8M3 3v5h5M12 7v5l3 2',
  scripts: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  patterns: 'M3 17l5-6 4 3 5-8 4 5M3 21h18',
  intelligence: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c.600.600 1 1.400 1 2.500h6c0-1.100.400-1.900 1-2.500A6 6 0 0012 3z',
  competitors: 'M5 21V4M5 4h12l-2.500 4L17 12H5',
  dna: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.500L12 22.500l9-5',
  enricher: 'M4 6c0-1.700 3.600-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3zM4 6v6c0 1.700 3.600 3 8 3s8-1.300 8-3V6M4 12v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 5v4M7 15v4',
  sync: 'M4 8h14l-3.500-3.500M20 16H6l3.500 3.500',
  content: 'M5 19l.8-3.700L15.500 5.500l3 3-9.800 9.700zM13.500 7.500l3 3',
  tools: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v5H4zM14 15h6v5h-6z',
  health: 'M3 12h4l3-7 4 14 3-7h4',
  variations: 'M6 4v5a4 4 0 0 0 4 4h8M6 20v-3a4 4 0 0 1 4-4M15 10l3.500 3-3.500 3',
  visitor: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20a7.500 7.500 0 0 1 15 0',
  groups: 'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM2.500 19.500a6.500 6.500 0 0 1 13 0M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.200a6.500 6.500 0 0 1 3.500 5.300',
  checker: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM8.500 12l2.500 2.500 4.500-5',
  eye: 'M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6ZM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z',
  coins: 'M9 5a5 5 0 1 0 0 10A5 5 0 0 0 9 5ZM14 9.200a5 5 0 1 1-4.800 7.300',
} as const;

export type NavIconName = keyof typeof PATHS;

export default function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
