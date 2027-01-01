// lib/moreDetails.ts
// More than one email, phone, address or website on a company or contact. The first of each stays in the record's own box (everything that
// sends or calls reads that one); further ones are kept in the record under custom_fields.more, which needs no database change.

export type DetailKind = 'email' | 'phone' | 'address' | 'website';
export interface MoreDetail { kind: DetailKind; label: string; value: string }

export const DETAIL_KINDS: { key: DetailKind; label: string; placeholder: string }[] = [
  { key: 'email', label: 'Email', placeholder: 'accounts@theircompany.com' },
  { key: 'phone', label: 'Phone', placeholder: '+1 555 000 0000' },
  { key: 'address', label: 'Address', placeholder: 'Street, area, city' },
  { key: 'website', label: 'Website', placeholder: 'theircompany.com' },
];
export const MOST_DETAILS = 50;

/** The record's own box for the first one of a kind; '' = it has none. */
export const MAIN_BOX: Record<'companies' | 'contacts', Record<DetailKind, string>> = {
  companies: { email: 'email', phone: 'phone', address: 'address', website: 'website_url' },
  contacts: { email: 'email', phone: 'phone', address: '', website: '' },
};

const isKind = (k: unknown): k is DetailKind => DETAIL_KINDS.some((d) => d.key === k);

export function readMore(fields: any): MoreDetail[] {
  const list = fields && typeof fields === 'object' ? fields.more : null;
  return (Array.isArray(list) ? list : []).filter((d) => d && isKind(d.kind) && typeof d.value === 'string' && d.value.trim())
    .map((d) => ({ kind: d.kind, label: typeof d.label === 'string' ? d.label : '', value: d.value }));
}

/** The website as an address that is safe to open, or '' (never "javascript:" and the like). */
export function webAddress(value: string): string {
  const text = value.trim();
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (/\s/.test(text) || (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:\/\//i.test(text) && !/^[^:/]+\.[^:/]+:\d+/.test(text))) return '';
  try {
    const url = new URL(full);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') && !url.username ? url.href : '';
  } catch { return ''; }
}

/** What is wrong with it, in plain words, or ''. */
export function detailProblem(kind: DetailKind, value: string): string {
  const v = value.trim();
  if (!v) return 'Type something first.';
  if (v.length > 500) return 'That is too long.';
  if (kind === 'email' && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)) return `"${v}" is not a valid email address.`;
  if (kind === 'phone' && (v.replace(/\D/g, '').length < 6 || /[a-z]{4,}/i.test(v))) return `"${v}" is not a phone number.`;
  if (kind === 'website' && !webAddress(v)) return `"${v}" is not a website address.`;
  return '';
}

const same = (kind: DetailKind, a: string, b: string): boolean => {
  const plain = (s: string) => (kind === 'phone' ? s.replace(/\D/g, '') : kind === 'website' ? webAddress(s).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').toLowerCase() : s.trim().toLowerCase().replace(/\s+/g, ' '));
  return plain(a) === plain(b);
};

/** What to write to add one: the record's own box when that is still empty, otherwise the list. Throws Error(message). */
export function addDetail(table: 'companies' | 'contacts', record: any, next: MoreDetail): Record<string, unknown> {
  const value = next.value.trim();
  const wrong = detailProblem(next.kind, value);
  if (wrong) throw new Error(wrong);
  const box = MAIN_BOX[table][next.kind];
  const more = readMore(record.custom_fields);
  const main = box ? String(record[box] || '') : '';
  if ((main && same(next.kind, main, value)) || more.some((d) => d.kind === next.kind && same(next.kind, d.value, value))) throw new Error('That is already saved here.');
  const label = next.label.trim().slice(0, 40);
  if (box && !main && !label) return { [box]: value };
  if (more.length >= MOST_DETAILS) throw new Error(`A record holds up to ${MOST_DETAILS} extra details.`);
  return { custom_fields: { ...(record.custom_fields || {}), more: [...more, { kind: next.kind, label, value }] } };
}

export function removeDetail(record: any, gone: MoreDetail): Record<string, unknown> {
  const { more: _old, ...rest } = record.custom_fields || {};
  const list = readMore(record.custom_fields);
  const at = list.findIndex((d) => d.kind === gone.kind && d.value === gone.value && d.label === gone.label);
  const left = list.filter((_, i) => i !== at);
  return { custom_fields: left.length ? { ...rest, more: left } : rest };
}
