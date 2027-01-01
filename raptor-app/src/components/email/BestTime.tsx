// "Send to each person at the time they usually read email" (the server works it out: websites-api raptor/email/best_time.py).
export default function BestTime({ checked, onChange, disabled }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <div data-testid="best-time">
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.86rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        Send to each person at the time they usually read email
      </label>
      <p style={{ margin: '0.3rem 0 0 1.5rem', fontSize: '0.8rem', color: 'var(--dim)', lineHeight: 1.6 }}>
        Worked out from when they opened and clicked your earlier emails; opens are estimates. Nobody waits longer than a day. For somebody Raptor knows too little about, it uses the hour most of your people read, or simply sends.
      </p>
    </div>
  );
}
