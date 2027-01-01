// Words for the figures of a WhatsApp broadcast. Pure.
export interface BroadcastFigures { broadcast_id: string; total: number; waiting: number; sent: number; failed: number; left_out: number; delivered: number; read: number; answered: number }

const share = (part: number, of: number) => (of ? ` (${Math.round((part / of) * 100)}%)` : '');
/** "40 of 200 sent, 38 delivered (95%), 21 read (53%), 4 answered (10%)" */
export function figuresText(f: BroadcastFigures | undefined): string {
  if (!f || !f.total) return 'not sent yet';
  return [`${f.sent} of ${f.total} sent`, f.sent ? `${f.delivered} delivered${share(f.delivered, f.sent)}` : '', f.sent ? `${f.read} read${share(f.read, f.sent)}` : '', f.sent ? `${f.answered} answered${share(f.answered, f.sent)}` : '',
    f.failed ? `${f.failed} failed` : '', f.left_out ? `${f.left_out} left out (asked to stop)` : ''].filter(Boolean).join(', ');
}

export const peopleText = (n: number | null): string => (n === null ? 'everyone on this number’s list who agreed' : n === 1 ? 'the 1 person on this number’s list who agreed' : `all ${n.toLocaleString('en-IN')} people on this number’s list who agreed`);
