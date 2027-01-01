import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

const AGAIN = 5 * 60 * 1000;

// At the top of Email when Shoonya has stopped this company's sending (db/migrations/2027-01-06_b_stop_sending.sql): why, and what to do. Shows nothing otherwise.
export default function StoppedNotice() {
  const [stop, setStop] = useState<{ reason: string; since: string } | null>(null);
  useEffect(() => {
    let live = true;
    const ask = () => { supabase.rpc('my_sending_stop').then(({ data, error }) => { if (live && !error) setStop(data || null); }); };
    ask();
    const timer = setInterval(ask, AGAIN);
    return () => { live = false; clearInterval(timer); };
  }, []);
  if (!stop) return null;
  return (
    <div role="alert" data-testid="sending-stopped" style={{ border: '1px solid var(--red)', borderRadius: 12, padding: '0.9rem 1.1rem', margin: '0 0 1.2rem', lineHeight: 1.6 }}>
      <strong style={{ color: 'var(--red)' }}>Your email sending is stopped</strong>
      <div style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{stop.reason}</div>
      <div style={{ color: 'var(--dim)', fontSize: '0.86rem', marginTop: 6 }}>
        Stopped by Shoonya on {new Date(stop.since).toLocaleDateString()}. Emails that were waiting are kept. Write to <a href="mailto:service.raptor@shoonyaorigins.com">service.raptor@shoonyaorigins.com</a> when it is fixed.
      </div>
    </div>
  );
}
