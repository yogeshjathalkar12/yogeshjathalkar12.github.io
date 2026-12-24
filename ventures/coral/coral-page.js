// The Coral page: menu, theme, windows, and the scroll through the 3D city (city.js). The report form and sign-in are in coral-app.js.
const $ = (id) => document.getElementById(id), root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dark = () => root.getAttribute('data-theme') === 'dark';

// ── top bar ──
const links = $('navLinks'), menuBtn = $('menuBtn'), more = $('toolsBtn'), drop = $('toolsMenu');
const setMenu = (o) => { links.classList.toggle('open', o); menuBtn.setAttribute('aria-expanded', o); if (!o) setDrop(false); }, setDrop = (o) => { drop.hidden = !o; more.setAttribute('aria-expanded', o); };
menuBtn.addEventListener('click', () => setMenu(!links.classList.contains('open'))); more.addEventListener('click', () => setDrop(drop.hidden));
links.addEventListener('click', (e) => { if (e.target.closest('a, .bd-btn')) setMenu(false); });
document.addEventListener('pointerdown', (e) => { if (!more.parentElement.contains(e.target)) setDrop(false); if (!e.target.closest('.c-bar')) setMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!drop.hidden) { setDrop(false); more.focus(); } else if (links.classList.contains('open')) { setMenu(false); menuBtn.focus(); } });
$('themeToggle').addEventListener('click', () => { const d = !dark(); root.setAttribute('data-theme', d ? 'dark' : 'light'); $('themeToggle').setAttribute('aria-pressed', d); try { localStorage.setItem('basis-theme', d ? 'dark' : 'light'); } catch (e) {} wake(); if (still) setTimeout(wake, 60); });

// ── the film and the rover game open in their own windows ──
const filmBox = $('filmBox'), gameBox = $('gameBox'), film = filmBox.querySelector('video');
$('filmBtn').addEventListener('click', () => { filmBox.showModal(); if (!film.src) film.src = 'images/ad_video.webm'; film.play().catch(() => {}); });
filmBox.addEventListener('close', () => film.pause());
let gameLoaded = null; $('gameBtn').addEventListener('click', () => { gameBox.showModal(); gameLoaded ||= new Promise((ok) => { const s = document.createElement('script'); s.src = 'street-game.js?v=1'; s.onload = ok; document.body.append(s); }); gameLoaded.then(() => gameBox.querySelector('.sg-start')?.focus()); });
gameBox.addEventListener('close', () => { const q = gameBox.querySelector('[data-sg="quit"]'); if (q) q.click(); wake(); });
for (const b of [filmBox, gameBox]) { b.addEventListener('click', (e) => { if (e.target === b || e.target.closest('.c-x')) b.close(); }); b.addEventListener('close', () => wake()); }

// ── one scroll through one city ──
// [data-shots] chapters hold their shots while their words stay; a [data-shot] block is in shot when it is in the middle
const scene = $('city'), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k), upright = matchMedia('(max-width: 900px) and (orientation: portrait), (max-width: 640px)');
const beats = [...document.querySelectorAll('.c-beat')], tags = [...document.querySelectorAll('.c-tag')];
let city = null, SHOTS = null, stops = [], order = [], now = '', lastScroll = 0, reports = 100;
const sway = { x: 0, y: 0, tx: 0, ty: 0 };
function measure() {
  const vh = innerHeight; stops = [];
  document.querySelectorAll('[data-shots], [data-shot]').forEach((el) => { const b = el.getBoundingClientRect(), top = b.top + scrollY;
    if (el.dataset.shots) { const names = el.dataset.shots.split(' '), part = Math.max(0, b.height - vh) / names.length; names.forEach((name, i) => stops.push({ name, a: top + part * (i + (i ? 0.3 : 0.06)), b: top + part * (i + (i < names.length - 1 ? 0.7 : 0.94)) })); }
    else { const mid = top + b.height / 2 - vh * 0.5, extra = Math.max(0, b.height - vh) / 2 * (el.classList.contains('c-report') ? 1 : 0); stops.push({ name: el.dataset.shot, a: mid - extra - vh * 0.14, b: mid + extra + vh * 0.14 }); } });
  stops.sort((p, q) => p.a - q.a); order = stops.map((s) => s.name);
}
const view = (name) => { const s = upright.matches ? { ...SHOTS[name], ...SHOTS[name].m } : { ...SHOTS[name] }; if (name === 'many') { s.pins = reports; s.grow = reports < 2 ? 0 : 0.14 + 0.86 * Math.pow(clamp((reports - 1) / 99), 0.62); } return s; };
function goal() {
  const y = scrollY; let i = 0; while (i < stops.length - 1 && y > stops[i].b) i++;
  const s = stops[i], p = stops[i - 1]; if (!p || y >= s.a) return { near: s.name, state: SHOTS && view(s.name) };
  const k = clamp((y - p.b) / Math.max(1, s.a - p.b)), near = k < 0.5 ? p.name : s.name; if (!SHOTS) return { near }; if (still) return { near, state: view(near) };
  const A = view(p.name), B = view(s.name), e = ease(k), out = {}; for (const q in A) if (q !== 'm') out[q] = A[q] + (B[q] - A[q]) * e; return { near, state: out };
}
function words(near) {
  if (near === now) return; now = near; const at = order.indexOf(near);
  beats.forEach((b) => { const i = order.indexOf(b.dataset.at); b.classList.toggle('on', b.dataset.at === near || (i < at && b === b.parentElement.lastElementChild) || (i > at && b === b.parentElement.firstElementChild)); b.classList.toggle('past', i < at); });
  tags.forEach((t) => t.classList.toggle('on', t.dataset.at === near));
  document.querySelectorAll('#stills img').forEach((im) => { const i = order.indexOf(im.dataset.at); if (Math.abs(i - at) < 3 && !im.src) im.src = im.dataset.src; im.classList.toggle('on', im.dataset.at === near); });
}
let raf = 0, last = 0, slow = 0, count = 0, skip = false;
const covered = () => document.hidden || filmBox.open || gameBox.open;
function tick(ms) {
  raf = 0; if (!city || covered()) return; const calm = ms - lastScroll > 900; if (!still) raf = requestAnimationFrame(tick); if (calm && !still && (skip = !skip)) return;   // nothing is being scrolled: half the frames are enough
  const gap = ms - last, dt = clamp(gap / 1000, 0.001, 0.05); last = ms; if (!calm && gap < 200) { slow += gap; if (++count === 45) { if (slow / count > 25) city.slower(); slow = count = 0; } }
  sway.x += (sway.tx - sway.x) * 0.06; sway.y += (sway.ty - sway.y) * 0.06; const g = goal(); words(g.near); const S = city.draw(g.state, ms / 1000, dt, sway); scene.style.opacity = S.fade.toFixed(3); root.classList.add('ready');
  for (const t of tags) if (t.classList.contains('on')) { const [x, y, ok] = city.place(...city.spots[t.dataset.spot]); t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; t.style.visibility = ok ? '' : 'hidden'; }
}
function wake() { if (!raf) raf = requestAnimationFrame(tick); }
function noModel() { // no 3D on this computer: pictures of the same shots
  const d = document.createElement('div'); d.id = 'stills'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = [...new Set(order)].map((n) => `<img alt="" data-at="${n}" data-src="stills/${n}${upright.matches ? '-tall' : ''}.webp">`).join(''); document.body.prepend(d); scene.remove(); now = ''; words(goal().near);
}
let queued = false;
addEventListener('scroll', () => { lastScroll = performance.now(); if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (!city && stops.length) words(goal().near); if (still) wake(); }); } }, { passive: true });
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { sway.tx = e.clientX / innerWidth * 2 - 1; sway.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
document.addEventListener('visibilitychange', wake);
let wide = innerWidth, high = innerHeight; addEventListener('resize', () => { if (innerWidth === wide && Math.abs(innerHeight - high) < 130) return; wide = innerWidth; high = innerHeight; if (city) city.size(); measure(); now = ''; wake(); });
new ResizeObserver(() => { measure(); wake(); }).observe(document.querySelector('main'));
root.classList.add('has3d'); measure(); words(goal().near);
import('./city.js?v=1').then((m) => { SHOTS = m.SHOTS; city = m.startCity(scene, { still, dark }); wake(); }).catch((e) => { console.warn('3D not available:', e.message); noModel(); });
scene.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (city) { city = null; noModel(); } });

// ── how many reports: the coral grows with them ──
function counted() { const r = $('reports'); reports = +r.value; r.style.setProperty('--at', `${(reports - 1) / 1.49}%`); const say = reports === 1 ? 'A complaint.' : reports < 15 ? 'Not enough yet.' : reports < 100 ? 'Enough to act on.' : 'A case.'; $('nReports').value = `${reports} ${reports === 1 ? 'report' : 'reports'}`; $('nSay').value = say; r.setAttribute('aria-valuetext', `${reports} reports. ${say}`); wake(); }
$('reports').addEventListener('input', counted); counted();

// a link to one part of the page: land again once the letters have loaded, because they change the height above it
{ let moved = false; ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((n) => addEventListener(n, () => { moved = true; }, { once: true, passive: true }));
  addEventListener('load', () => document.fonts.ready.then(() => requestAnimationFrame(() => { const t = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (t && !moved) t.scrollIntoView({ behavior: 'instant' }); }))); }
