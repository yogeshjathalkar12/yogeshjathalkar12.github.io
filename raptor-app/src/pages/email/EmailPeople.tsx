// Email > People on the web: the shared list, with the email list of one of the person's web mailboxes behind it.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { loadEmailOnly, loadHistory, putOnList } from '../../lib/emailPeopleData';
import PeopleBoard, { type PeopleSource } from '../../components/email/PeopleBoard';

export default function EmailPeople() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<{ id: string; label: string; from_email: string }[] | null>(null);
  const [accountId, setAccountId] = useState('');
  useEffect(() => {
    supabase.from('email_accounts').select('id, label, from_email').order('created_at', { ascending: false }).then(({ data }) => { setAccounts(data || []); setAccountId((data || [])[0]?.id || ''); });
  }, []);
  const source = useMemo<PeopleSource>(() => ({
    emailOnly: loadEmailOnly,
    history: loadHistory,
    put: (tag, people) => putOnList(accountId, tag, people),
    openCampaign: (tag, name, count) => navigate(`/email/campaigns?${new URLSearchParams({ account: accountId, people: tag, name, count: String(count) })}`),
    blocked: accountId ? '' : 'Connect a mailbox under Connection to add people or start a campaign.',
  }), [accountId, navigate]);
  if (!accounts) return null;
  return (
    <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, paddingRight: 4 }}>
      <PeopleBoard source={source} extra={accounts.length > 1 && (
        <select className="cx-input" style={{ width: 'auto' }} aria-label="Send from" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>From {a.from_email || a.label}</option>)}
        </select>
      )} />
    </div>
  );
}
