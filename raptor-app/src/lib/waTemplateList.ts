// The approved message templates of a WhatsApp number, read from Meta by the server (GET /whatsapp/accounts/{id}/templates), so nobody types a name exactly.
import { toolApiBase } from './config';
import { requireSession } from './session';

import type { ApprovedTemplate } from './waTemplateRules';
export * from './waTemplateRules';

const kept = new Map<string, { at: number; list: Promise<ApprovedTemplate[]> }>();
/** Kept for five minutes; a failed answer is not kept. */
export function approvedTemplates(accountId: string, fresh = false): Promise<ApprovedTemplate[]> {
  const old = kept.get(accountId);
  if (old && !fresh && Date.now() - old.at < 300_000) return old.list;
  const list = (async () => {
    const session = await requireSession();
    const resp = await fetch(`${toolApiBase('whatsapp')}/accounts/${accountId}/templates`, { headers: { Authorization: `Bearer ${session.access_token}` } });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(out.detail || 'Your templates could not be read from Meta.');
    return (out.templates || []) as ApprovedTemplate[];
  })();
  kept.set(accountId, { at: Date.now(), list });
  list.catch(() => { kept.delete(accountId); });
  return list;
}
