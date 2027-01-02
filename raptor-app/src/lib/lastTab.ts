// The left menu goes back to the tab you were last on in a section (as in the PC app): CRM > Companies, then Email, then CRM = Companies again.
// The first time it opens the section's own first tab. Kept until the page is loaded again; only the tab, never an opened record.
export const REMEMBERED = ['/crm', '/email', '/whatsapp'];

export function rememberTab(seen: Record<string, string>, pathname: string): void {
  const [, section, tab] = pathname.split('/');
  if (tab && REMEMBERED.includes(`/${section}`)) seen[`/${section}`] = `/${section}/${tab}`;
}

export function menuTarget(seen: Record<string, string>, to: string): string {
  return seen[to] ?? to;
}
