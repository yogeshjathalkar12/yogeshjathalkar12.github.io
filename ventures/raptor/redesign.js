import { RaptorHead } from './assets/raptor-head.js';
import { Brain, TRIGGERS, KINDS, STYLES, LESSONS, TOTAL } from './brain-train.js';
const $ = (id) => document.getElementById(id);
const css = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- colours the canvases need, read again when the theme changes ---- */
let C = {}, year; // year: the head in the learning section, made after the first section is up
function readColours() { C = { headInk: css('--head-ink'), heroShadow: css('--hero-shadow'), wire: css('--wire'), eye: css('--spot') }; }
readColours();

/* ---- the window in the hero: one deal goes from found to won ---- */
const hero = $('heroHead'), app = document.querySelector('.app');
const head = new RaptorHead(hero, { points: false, scale: 0.5, cx: 0.5, cy: 0.5, colors: () => ({ ink: C.headInk, shadow: C.heroShadow, wire: C.wire, dot: '#fff', eye: C.eye }) });
if (!calm) document.querySelector('.hero').addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = hero.getBoundingClientRect(); head.look(Math.max(-1, Math.min(1, (e.clientX - r.left) / innerWidth * 1.6)), Math.max(-1, Math.min(1, (e.clientY - r.top) / innerHeight * 1.6))); }, { passive: true });
hero.addEventListener('click', () => head.bite());
// column, what Raptor did, the detail, the button, seconds before it moves on by itself
const STORY = [
  [0, 'Raptor found a new lead', 'Northfield Logistics opened a second warehouse last month and is hiring in sales.', 'Next', 4.5],
  [0, 'First email is ready', '\u201cHi Meera, congratulations on the Nashik warehouse...\u201d Send it?', 'Approve', 7],
  [1, 'Sent, and they replied', 'Meera: \u201cGood timing. Can we talk on Thursday?\u201d', 'Next', 4.5],
  [2, 'Meeting booked, Thursday 11:00', 'Live tip on the call: ask who copies the data across today.', 'Next', 4.5],
  [3, 'Deal won', 'Raptor learned that the new-warehouse angle works for logistics companies.', 'Play again', 6],
];
const board = $('board'), cols = [...board.children], agent = document.querySelector('.agent'), go = $('agentGo'), track = [...$('track').children];
const deal = document.createElement('div'); deal.className = 'deal live'; deal.innerHTML = '<b>Northfield Logistics</b><span>\u20b94,20,000</span><em>91</em>';
let at_ = -1, timer = 0, seen = false;
function show(n) {
  const [c, did, text, label] = STORY[n], from = deal.isConnected && deal.getBoundingClientRect(), left0 = board.scrollLeft;
  at_ = n; cols[c].insertBefore(deal, cols[c].children[1]);
  board.scrollLeft = Math.max(0, cols[c].offsetLeft - (board.clientWidth - cols[c].offsetWidth) / 2);
  if (!calm && deal.animate) {
    const to = deal.getBoundingClientRect(), z = app.currentCSSZoom || 1; // the window is drawn a little smaller on computers
    if (from && n) deal.animate([{ transform: `translate(${(from.left - to.left) / z}px,${(from.top - to.top) / z}px)` }, { transform: 'none' }], { duration: from.left === to.left && left0 === board.scrollLeft ? 0 : 650, easing: 'cubic-bezier(.3,1.2,.4,1)' });
    else deal.animate([{ transform: 'translateY(-26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'ease-out' });
  }
  $('agentDid').textContent = did; $('agentText').textContent = text; go.textContent = label; agent.classList.toggle('ask', label === 'Approve');
  track.forEach((li, i) => { li.classList.toggle('done', i < n); li.classList.toggle('now', i === n); });
  if (n === 4) head.bite();
  plan();
}
const next = () => show((at_ + 1) % STORY.length);
function plan() { clearTimeout(timer); if (!calm && seen && !app.matches(':hover') && !app.contains(document.activeElement)) timer = setTimeout(next, STORY[at_][4] * 1000); }
go.addEventListener('click', () => { next(); if (matchMedia('(hover: none)').matches) go.blur(); plan(); });
app.addEventListener('pointerleave', plan); app.addEventListener('pointerenter', () => clearTimeout(timer)); app.addEventListener('focusout', () => setTimeout(plan));app.addEventListener('focusin', () => clearTimeout(timer));
show(calm ? 1 : 0);
new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; plan(); }, { threshold: 0.4 }).observe(app);

/* ---- theme lamp (script.js does the switching) ---- */
new MutationObserver(() => { readColours(); head.wake(); year?.wake(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---- six ways: tabs with arrow keys ---- */
const tabs = [...document.querySelectorAll('.six-tabs [role=tab]')];
function pick(t, focus) { tabs.forEach((b) => { const on = b === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; }); if (focus) t.focus(); }
tabs.forEach((b, i) => {
  b.addEventListener('click', () => pick(b));
  b.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } });
});

/* ---- whichever item is nearest the reading line is the current one ---- */
function follow(items, onChange) {
  let cur = -1, near = false, queued = false;
  const run = () => { queued = false; if (!near) return; const line = innerHeight * 0.52; let best = 0; items.forEach((el, i) => { if (el.getBoundingClientRect().top < line) best = i; }); if (best !== cur) { cur = best; items.forEach((el, i) => { el.classList.toggle('on', i === cur); el.classList.toggle('past', i < cur); }); onChange(cur); } };
  new IntersectionObserver((e) => { near = e[e.length - 1].isIntersecting; run(); }, { rootMargin: '30%' }).observe(items[0].parentNode);
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(run); } }, { passive: true });
}

/* ---- the loop: six facets of one hexagon ---- */
const wheel = $('wheel'), word = $('wheelWord'), steps = [...$('loopSteps').children];
const at = (d, r) => [Math.sin(d * Math.PI / 180) * r, -Math.cos(d * Math.PI / 180) * r].map((n) => n.toFixed(1)).join();
wheel.innerHTML = '<g>' + steps.map((_, i) => { const a = i * 60 - 29, b = i * 60 + 29; return `<polygon points="${at(a, 100)} ${at(b, 100)} ${at(b, 52)} ${at(a, 52)}"/><polygon class="lit" points="${at(a, 100)} ${at(b, 100)} ${at(a, 52)}"/><text transform="rotate(${i * 60}) translate(0 -66)" text-anchor="middle">${i + 1}</text>`; }).join('') + '</g>';
const ringG = wheel.firstChild;
follow(steps, (i) => { ringG.style.transform = `rotate(${-60 * i}deg)`; [...ringG.children].forEach((el, k) => el.classList.toggle('on', Math.floor(k / 3) === i)); word.textContent = steps[i].dataset.phase; });

/* ---- the chase: runs only while you can see it, with new screams each lap ---- */
const chase = $('chase'), lane = chase.firstElementChild, says = [...chase.querySelectorAll('.em-says')];
const SCREAMS = [['AAAAH!', 'RUN!', "IT'S HERE!"], ['MANUAL WORK!', 'NOOO!', 'RUN!!'], ["IT WON'T STOP!", 'AAAAH!', 'AUTOMATE!']];
let lap = 0; const shout = () => says.forEach((el, k) => { el.textContent = SCREAMS[lap % 3][k]; }); shout();
lane.addEventListener('animationiteration', (e) => { if (e.target === lane) { lap++; shout(); } });
new IntersectionObserver((e) => chase.classList.toggle('go', e[e.length - 1].isIntersecting)).observe(chase);

/* ---- nav turns solid once the page moves ---- */
const nav = $('nav'), solid = () => nav.classList.toggle('stuck', scrollY > 20); addEventListener('scroll', solid, { passive: true }); solid();
/* ---- the demo recording only plays while it is on screen, and not at all if motion is off ---- */
const vid = document.querySelector('.caps video');
if (vid) { if (calm) { vid.removeAttribute('autoplay'); vid.pause(); vid.controls = true; } else new IntersectionObserver((e) => { e[e.length - 1].isIntersecting ? vid.play().catch(() => {}) : vid.pause(); }).observe(vid); }

/* ---- everything below is far down the page: it starts once the browser has drawn the first section ---- */
(window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1200 }) : (f) => setTimeout(f, 200))(() => {
/* ---- the brain: a small model trains on 400 made-up deals while you watch ---- */
year = new RaptorHead($('yearHead'), { fill: 0.08, scale: 0.5, cx: 0.5, cy: 0.52, colors: () => ({ ink: null, pupil: '#1c0e2a', wire: C.wire, dot: '#fff', eye: C.eye }) });
const MARKS = [1, 15, 50, 120, 230, TOTAL], marks = [...$('when').children], stage = $('yearStage'), trainGo = $('trainGo');
const CORNERS = [[-0.6, -0.35], [0.55, -0.3], [-0.5, 0.5], [0.3, 0.4]];
const makeBars = (el) => { el.innerHTML = LESSONS.map((l) => `<p><span>${l}</span><i></i></p>`).join(''); return [...el.querySelectorAll('i')]; };
const barsA = makeBars($('barsYours')), barsB = makeBars($('barsTheirs')), pct = (n) => Math.round(n * 100) + '%';
let mine, theirs, curve, last, trainTimer = 0, onScreen = false, paused = false;
function paintBars(els, w) { els.forEach((el, i) => { const v = Math.max(-1, Math.min(1, w[i] / 2.2)); el.style.setProperty('--x', v); el.classList.toggle('no', v < 0); }); }
function paint() {
  const n = mine.n, m = MARKS.reduce((s, k, i) => (n >= k ? i : s), 0), pts = curve.map(([x, y]) => [x, 110 - (y - 0.5) * 200]);
  $('dealNo').textContent = `Deal ${Math.max(1, n)} of ${TOTAL}`; $('tScore').textContent = pct(curve[curve.length - 1][1]);
  const d = pts.map((p) => p.map((q) => q.toFixed(1)).join()).join(' L');
  $('tLine').setAttribute('d', 'M' + d); $('tArea').setAttribute('d', `M0,110 L${d} L${pts[pts.length - 1][0]},110 Z`);
  marks.forEach((li, i) => { li.classList.toggle('past', i < m); li.classList.toggle('on', i === m); });
  const a = MARKS[m], b = MARKS[m + 1] || a; year.setFill(0.1 + 0.18 * (m + (b > a ? Math.max(0, n - a) / (b - a) : 0)));
  paintBars(barsA, mine.lessons()); paintBars(barsB, theirs.lessons());
  $('vYours').textContent = pct(mine.score()); $('vTheirs').textContent = pct(mine.score(theirs.w));
}
function tell({ d, guess, won, err }, part) {
  $('tSee').textContent = `${KINDS[d[1] - 4]} that ${TRIGGERS[d[0]]}. Email: ${STYLES[d[2] - 7]}.`; $('tGuess').textContent = `${pct(guess)} chance of a reply`;
  const h = $('tHappened'), l = $('tLearn'); h.className = part ? (won ? 'yes' : 'none') : ''; h.textContent = part ? (won ? 'They replied' : 'No answer') : 'Waiting for the answer';
  l.textContent = part < 2 ? '\u2026' : Math.abs(err) < 0.2 ? 'It expected that. Small correction.' : won ? 'Better than it thought. Rate these higher.' : 'Worse than it thought. Rate these lower.';
}
function learnOne() { last = mine.learn(); theirs.learn(); if (mine.n < 40 || mine.n % 4 === 0) curve.push([mine.n, mine.score()]); }
const later = (f, ms) => { clearTimeout(trainTimer); trainTimer = setTimeout(f, ms); };
// the first deals are slow enough to read, then it speeds up; it waits while you are elsewhere
function turn(part = 0) {
  if (!onScreen || paused || document.hidden) return;
  if (mine.n >= TOTAL) { finish(); return; }
  if (mine.n < 4) {
    if (part === 0) { learnOne(); tell(last, 0); CORNERS.forEach((c) => year.pulse(...c, '#ffffff', 1000)); later(() => turn(1), 1250); }
    else if (part === 1) { tell(last, 1); later(() => turn(2), 850); }
    else { tell(last, 2); year.pulse(...CORNERS[mine.n % 4], last.won ? '#7dffb8' : '#ffb35c', 800, true); paint(); later(turn, 1500); }
    return;
  }
  const step = mine.n < 15 ? 1 : mine.n < 60 ? 2 : 5; for (let i = 0; i < step && mine.n < TOTAL; i++) learnOne();
  if (mine.n % 10 < step || mine.n < 15) tell(last, 2);
  year.pulse(...CORNERS[mine.n % 4], last.won ? '#7dffb8' : '#ffb35c', 700); paint(); later(turn, mine.n < 15 ? 520 : 230);
}
function finish() { tell(last, 2); trainGo.textContent = 'Train it again'; if (!calm) year.bite(); }
function restart() { mine = new Brain('yours', 7); theirs = new Brain('theirs', 21); curve = [[0, 0.5]]; last = null; trainGo.textContent = 'Pause'; paused = false; paint(); }
restart();
if (calm) { while (mine.n < TOTAL) learnOne(); paint(); tell(last, 2); trainGo.hidden = true; }
trainGo.addEventListener('click', () => { if (mine.n >= TOTAL) { restart(); turn(); return; } paused = !paused; trainGo.textContent = paused ? 'Continue' : 'Pause'; if (paused) clearTimeout(trainTimer); else turn(last && mine.n < 4 ? 2 : 0); });
const wakeTraining = () => { clearTimeout(trainTimer); if (!calm && mine.n < TOTAL) turn(last && mine.n < 4 && mine.n ? 2 : 0); };
new IntersectionObserver((e) => { const now = e[e.length - 1].isIntersecting; if (now !== onScreen) { onScreen = now; wakeTraining(); } }, { rootMargin: '-15%' }).observe(document.querySelector('.year'));
document.addEventListener('visibilitychange', wakeTraining);
if (!calm) stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); year.look((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); });
});
