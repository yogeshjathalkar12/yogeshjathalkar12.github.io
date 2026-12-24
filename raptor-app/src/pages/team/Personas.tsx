// Sales Personas: how each person sells, what the company knows from all of them together, and the handover when someone leaves.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadPersonas, loadPlaybook, loadRecipes, rebuild, sellerState, setEnabled, setShared, download, SQL_FILE, type PersonaRow, type SellerState } from '../../lib/personaData';
import { howTheyHandle, type PersonaCard } from '../../lib/persona/build';
import { handoverMarkdown, personaMarkdown, startHere } from '../../lib/persona/markdown';
import type { Playbook } from '../../lib/persona/playbook';
import { concernLine, driverLine, gapLine, habitsLine, NOT_YET, recipeLine, type Recipe } from '../../lib/persona/learned';
import { OBJECTION_NAMES } from '../../lib/calls/measuresView';
import { fieldInputStyle } from '../../components/crm/Modal';
import { Page, Problem, Needs, small, body, table, td, th, link } from '../../components/calls/bits';
import Icon from '../../components/crm/Icon';
import { Menu, MenuItem } from '../../components/crm/ui';
import { DesktopPersonaTools } from '../../lib/desktop';
import Practice from '../../components/team/Practice';

const percent = (v: number | null | undefined) => (v === null || v === undefined ? 'too few to tell' : `${Math.round(v * 100)}%`);
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');
const words = (text: string) => text.replace(/_/g, ' ');
const rowName = (r: PersonaRow) => r.card?.name || (r.email || '').split('@')[0] || r.person_id.slice(0, 8);

function Lines({ items }: { items: string[] }) {
  if (!items.length) return <div style={small}>Not enough to tell yet.</div>;
  return <ul className="cx-plain">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
}

function Persona({ row, state, onChanged }: { row: PersonaRow; state: SellerState; onChanged: () => void }) {
  const [question, setQuestion] = useState('');
  const [error, setError] = useState('');
  const c = row.card as PersonaCard | null;
  const answers = useMemo(() => (c ? howTheyHandle(c, question) : []), [c, question]);
  if (!c) return <div className="cx-panel"><div style={small}>Nothing has been built for {rowName(row)} yet. Press Rebuild.</div></div>;
  const w = c.writing;
  const f = c.talking.figures;
  return (
    <>
      <div className="cx-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 600 }}>{c.name}{row.status === 'former' && <span style={{ ...small, marginLeft: 8 }}>left {day(row.left_at)}</span>}</h2>
            <div style={small}>Built {day(row.built_at)} from work done in Raptor.</div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Menu label="Download">
              <MenuItem icon="download" onClick={() => download(`${c.name}-persona.md`, personaMarkdown(c))}>Export readable file</MenuItem>
              <MenuItem icon="download" onClick={() => download(`${c.name}-persona.json`, JSON.stringify(c, null, 2), 'application/json')}>Export data file</MenuItem>
              <MenuItem icon="users" onClick={() => download(`${c.name}-handover.md`, handoverMarkdown(c))}>Handover</MenuItem>
            </Menu>
            {state.is_admin && (
              <button type="button" className={`cx-btn${row.shared ? ' on' : ''}`} aria-pressed={row.shared} onClick={() => setShared(row.person_id, !row.shared).then(onChanged).catch((e) => setError(e.message))}>
                {row.shared ? 'Shared with the team' : 'Share with the team'}
              </button>
            )}
          </div>
        </div>
        <Problem text={error} />
        <DesktopPersonaTools personId={row.person_id} shared={row.shared} />
      </div>

      <div className="cx-figs tight">
        {([['Emails sent', c.counts.emails], ['Replies', c.counts.replies], ['Other messages', c.counts.messages], ['Calls', c.counts.calls], ['Deals won', c.counts.deals_won], ['Deals lost', c.counts.deals_lost]] as [string, number][]).map(([l, n]) => <div key={l}><div className="l">{l}</div><div className="n">{n}</div></div>)}
      </div>

      {row.status === 'former' && (
        <div className="cx-panel">
          <h3>{row.handover_to === state.me ? 'Handed over to you: start here' : 'Handover: start here'}</h3>
          <Lines items={startHere(c, new Date())} />
        </div>
      )}

      <div className="cx-panel">
        <h3>How would they handle this?</h3>
        <input aria-label="A concern or question" style={fieldInputStyle} placeholder="For example: they say it is too expensive" value={question} onChange={(e) => setQuestion(e.target.value)} />
        {question.trim() && !answers.length && <div style={small}>Nothing in their calls matches that.</div>}
        {answers.map((a, i) => (
          <p key={i} className="cx-quote">“{a.answer.quote}”<small>{a.concern}: {a.answer.company || 'a call'}, {day(a.answer.at)}{a.answer.outcome === 'won' ? ', deal won' : a.answer.outcome === 'lost' ? ', deal lost' : ''}</small></p>
        ))}
      </div>

      <div className="cx-two">
      <div className="cx-panel">
        <h3>How they write</h3>
        <Lines items={[
          ...(w.median_words ? [`Usual length: about ${w.median_words} words`] : []),
          ...w.openings.map((t) => `Opens with “${t}”`), ...w.closings.map((t) => `Closes with “${t}”`),
          ...w.phrases.map((t) => `Often says “${t}”`), ...w.avoids.map((t) => `Takes out of drafts “${t}”`),
          ...(w.exclamations === 'never' ? ['Never uses exclamation marks'] : []),
        ]} />
      </div>

      <div className="cx-panel">
        <h3>How they talk on calls</h3>
        <Lines items={[
          ...(f.talkShare !== null ? [`Talks ${percent(f.talkShare)} of the time`] : []),
          ...(f.questions !== null ? [`About ${Math.round(f.questions)} questions a call`] : []),
          ...(f.nextStepRate !== null ? [`A next step comes up on ${percent(f.nextStepRate)} of calls`] : []),
        ]} />
        {c.talking.concerns.map((concern) => (
          <div key={concern.kind} style={{ marginTop: 10 }}>
            <div style={small}>When they hear “{concern.name}” ({concern.heard})</div>
            <Lines items={concern.answers.slice(0, 3).map((a) => `“${a.quote}”${a.outcome === 'won' ? ' (deal won)' : ''}`)} />
          </div>
        ))}
      </div>
      </div>

      <div className="cx-panel">
        <h3>How they work, and what got replies</h3>
        <Lines items={[
          ...c.sold_to.slice(0, 5).map((s) => `${s.industry}: ${s.sends} messages`),
          ...(c.working.days.length ? [`Sends most on ${c.working.days[0].day}`] : []),
          ...(c.working.follow_up_days !== null ? [`Follows up after about ${c.working.follow_up_days} days`] : []),
        ]} />
        {c.results.length > 0 && (
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table style={table}>
              <thead><tr><th style={th}>Industry</th><th style={th}>Angle</th><th style={th}>Replies</th><th style={th}>Rate</th></tr></thead>
              <tbody>{c.results.slice(0, 15).map((r) => <tr key={`${r.industry}|${r.angle}`}><td style={td}>{r.industry}</td><td style={td}>{words(r.angle)}</td><td style={td}>{r.replies} of {r.tries}</td><td style={td}>{percent(r.rate)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>

      {row.learned && (
        <div className="cx-panel">
          <h3>What the company model found</h3>
          <div style={small}>Estimates from your company's own trained model on the desktop app{row.learned_at ? `, ${day(row.learned_at)}` : ''}. Work data only.</div>
          <div style={{ ...body, marginTop: 6 }}>{habitsLine(row.learned.habits)}</div>
          <div style={{ ...small, marginTop: 8 }}>Which habits carry their results</div>
          {row.learned.drivers.ready
            ? <Lines items={(row.learned.drivers.drivers || []).map(driverLine)} />
            : <div style={small}>{NOT_YET[row.learned.drivers.reason] || ''}</div>}
          <div style={{ ...small, marginTop: 8 }}>Where they differ from the people who do best</div>
          {row.learned.coaching.ready
            ? <Lines items={[...(row.learned.coaching.gaps || []).map(gapLine), ...(row.learned.coaching.example ? [`An opening ${row.learned.coaching.example.name} uses: “${row.learned.coaching.example.opening}”`] : [])]} />
            : <div style={small}>{NOT_YET[row.learned.coaching.reason] || ''}</div>}
          {row.learned.in_model && <div style={small}>Their approach is part of the company model and stays there if they leave.</div>}
        </div>
      )}

      <div className="cx-panel">
        <h3>Their customers</h3>
        {!c.customers.length && <div style={small}>No customers recorded.</div>}
        {c.customers.slice(0, 40).map((x) => (
          <div key={x.company} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
            <strong style={{ ...body, fontWeight: 600 }}>{x.company}</strong>
            <div style={small}>
              {x.last_at ? `Last contact ${day(x.last_at)}: ${x.last_what}. ` : ''}
              {x.open_deals.map((d) => `Open deal: ${d.title} (${d.stage}). `).join('')}
              {x.open_tasks.map((t) => `To do: ${t.title}. `).join('')}
              {x.next_step ? `Agreed: ${x.next_step}` : ''}
            </div>
            {(x.notes || []).map((n) => <div key={n} style={small}>Note, {n}</div>)}
          </div>
        ))}
      </div>
    </>
  );
}

function Recipes({ recipes }: { recipes: Recipe[] }) {
  return (
    <div className="cx-panel">
      <h3>What worked, to do again</h3>
      <div style={small}>Paths that led to interested answers, meetings and wins, from your company’s own model on the desktop app. “Worked 3 of 5” means 5 prospects got these steps and 3 answered with interest at the end. Follow one from the desktop app’s Patterns page.</div>
      {!recipes.length && <div style={small}>No path has worked twice yet, or no owner or admin has opened the desktop app since.</div>}
      {recipes.slice(0, 12).map((r) => (
        <div key={r.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
          <div style={body}>{r.text}</div>
          <div style={small}>{recipeLine(r)}</div>
          {(r.calls?.concerns || []).map((c) => <div key={c.kind} style={small}>{concernLine(c, OBJECTION_NAMES)}</div>)}
        </div>
      ))}
    </div>
  );
}

function CompanyBook({ book, recipes }: { book: Playbook | null; recipes: Recipe[] }) {
  if (!book) return <><Recipes recipes={recipes} /><div className="cx-panel"><div style={small}>The company playbook is built when an owner or admin presses Rebuild.</div></div></>;
  const concerns = Object.entries(book.concerns).filter(([, list]) => list.length);
  return (
    <>
      <Recipes recipes={recipes} />
      <div className="cx-panel">
        <h3>What gets replies, by situation</h3>
        <div style={small}>From {book.people} people. A person is named only when they do better than the team; their figure is pulled toward the team’s while they have few sends.</div>
        {!book.moves.length && <div style={small}>No situation has enough sends yet.</div>}
        {book.moves.length > 0 && (
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table style={table}>
              <thead><tr><th style={th}>Industry</th><th style={th}>Angle</th><th style={th}>Team</th><th style={th}>Does best</th></tr></thead>
              <tbody>{book.moves.map((m) => (
                <tr key={`${m.industry}|${m.angle}`}>
                  <td style={td}>{m.industry}</td><td style={td}>{words(m.angle)}</td>
                  <td style={td}>{percent(m.team_rate)} ({m.replies} of {m.tries})</td>
                  <td style={td}>{m.best ? `${m.best.name}, about ${percent(m.best.estimate)} (${m.best.replies} of ${m.best.tries})` : 'Nobody stands out yet'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <div className="cx-panel">
        <h3>What people say to concerns</h3>
        {!concerns.length && <div style={small}>No answers from calls yet.</div>}
        {concerns.map(([kind, list]) => (
          <div key={kind} style={{ marginTop: 10 }}>
            <div style={small}>{OBJECTION_NAMES[kind] || kind}</div>
            <Lines items={list.slice(0, 4).map((a) => `${a.name}: “${a.quote}”${a.outcome === 'won' ? ' (deal won)' : ''}`)} />
          </div>
        ))}
      </div>
    </>
  );
}

export default function Personas() {
  const [state, setState] = useState<SellerState | null | undefined>(undefined);
  const [rows, setRows] = useState<PersonaRow[]>([]);
  const [book, setBook] = useState<Playbook | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [open, setOpen] = useState('book');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const s = await sellerState();
      setState(s);
      if (!s) return;
      const [people, playbook, paths] = await Promise.all([loadPersonas(), loadPlaybook(), loadRecipes().catch(() => [])]);
      setRows(people.sort((a, b) => a.status.localeCompare(b.status) || rowName(a).localeCompare(rowName(b))));
      setBook(playbook);
      setRecipes(paths);
    } catch (e: any) {
      setError(e.message);
      setState((s) => s ?? null);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await work(); await load(); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  if (state === undefined) return <Page><div style={small}>Loading…</div></Page>;
  if (state === null) return <Page><Problem text={error} /><Needs file={SQL_FILE} /></Page>;
  const shown = rows.find((r) => r.person_id === open);

  const item = (key: string, label: string, extra = '') => (
    <button key={key} type="button" aria-current={open === key ? 'true' : undefined} onClick={() => setOpen(key)}><span className="w">{label}</span>{extra && <span className="n">{extra}</span>}</button>
  );
  const here = rows.filter((r) => r.status !== 'former');
  const left = rows.filter((r) => r.status === 'former');
  return (
    <Page>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="ui-title">Sales Personas</h1>
          <p className="ui-sub">How each person sells for the company, from what they did in Raptor. It stays with the company when they leave.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {state.is_admin && <button type="button" className={`cx-btn${state.enabled ? '' : ' primary'}`} disabled={busy} onClick={() => act(() => setEnabled(state, !state.enabled))}>{state.enabled ? 'Switch off' : 'Switch on'}</button>}
          <button type="button" className="cx-btn" disabled={busy} onClick={() => act(() => rebuild(state))}><Icon name="refresh" />{busy ? 'Working…' : 'Rebuild'}</button>
        </div>
      </div>
      <p style={{ ...small, margin: '0 0 16px', maxWidth: 860 }}>
        <span className={`cx-pill ${state.enabled ? 'good' : ''}`} style={{ marginRight: 8 }}>{state.enabled ? 'On' : 'Off'}</span>
        {state.enabled
          ? 'Work done through Raptor is recorded for the company, tagged with the person. Each person sees a notice before anything of theirs is kept.'
          : 'Nothing is collected. When on, the text of emails and messages sent through Raptor, and the replies to them, are stored in your company’s cloud data.'}
      </p>
      <Problem text={error} />

      <div className="side-nav">
        <nav aria-label="Personas">
          <div><h4>The company</h4>{item('book', 'Company playbook')}{item('practice', 'Practice')}</div>
          {here.length > 0 && <div><h4>People</h4>{here.map((r) => item(r.person_id, rowName(r), r.person_id === state.me ? 'you' : ''))}</div>}
          {left.length > 0 && <div><h4>No longer here</h4>{left.map((r) => item(r.person_id, rowName(r)))}</div>}
          {!rows.length && <div><h4>People</h4><p style={{ ...small, margin: '4px 10px' }}>No personas yet. <button type="button" style={link} onClick={load}>Refresh</button></p></div>}
        </nav>
        <div className="side-body">
          {open === 'practice' ? <Practice book={book} /> : open === 'book' || !shown ? <CompanyBook book={book} recipes={recipes} /> : <Persona key={shown.person_id} row={shown} state={state} onChanged={load} />}
        </div>
      </div>
    </Page>
  );
}
