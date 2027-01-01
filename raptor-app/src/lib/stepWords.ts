// The words for the steps of a sequence and the people in it. Pure: tested in tests/section_tabs.test.mjs.
export type StepKind = 'email' | 'whatsapp' | 'call';
export const STEP_KINDS: { key: StepKind; label: string }[] = [{ key: 'email', label: 'Email' }, { key: 'whatsapp', label: 'WhatsApp message' }, { key: 'call', label: 'Call' }];
export const kindOf = (step: any): StepKind => (step?.channel === 'whatsapp' || step?.channel === 'call' ? step.channel : 'email');

/** What a step is called in lists. */
export const stepTitle = (step: any): string => {
  const kind = kindOf(step);
  return kind === 'whatsapp' ? `WhatsApp: ${step.wa_template}` : kind === 'call' ? 'Call them' : step.subject;
};

/** "after 2 days", "after 36 hours", "at once" */
export function waitText(hours: number): string {
  if (!hours) return 'at once';
  if (hours % 24 === 0) return `after ${hours / 24} ${hours === 24 ? 'day' : 'days'}`;
  return `after ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

const DID: Record<string, string> = { sent: 'WhatsApp message sent', task: 'Call added to your tasks', skipped: 'Skipped', failed: 'Did not work' };
export const actionText = (a: { status: string; note?: string | null }): string => `${DID[a.status] || a.status}${a.note && a.status !== 'sent' ? `: ${a.note}` : ''}`;

/** Where one person is. `steps` is the number of steps the sequence has. */
export function personState(e: { status: string; current_step: number; next_send_at?: string | null; stop_reason?: string | null; wait_task_id?: string | null }, steps: number, now = Date.now()): string {
  if (e.status === 'completed') return 'Finished';
  if (e.status === 'stopped') return e.stop_reason ? `Stopped: ${e.stop_reason}` : 'Stopped';
  if (e.wait_task_id) return 'Waiting for your call';
  const next = `Step ${Math.min(e.current_step + 1, Math.max(steps, 1))} of ${steps}`;
  const at = e.next_send_at ? Date.parse(e.next_send_at) : NaN;
  return Number.isFinite(at) && at > now ? `${next}, ${new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : `${next}, due now`;
}
