import { VENTURES, startModels } from './models.js?v=8';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LIVE = /(^|\.)shoonyaorigins\.com$/.test(location.hostname);          // demo requests and analytics only on the real site
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flat = document.documentElement.classList.contains('flat');              // calm or very short window: nothing is pinned
const narrow = matchMedia('(max-width: 860px) and (orientation: portrait), (max-width: 560px)');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ramp = (p, a, b) => clamp((p - a) / (b - a)), smooth = (x) => x * x * (3 - 2 * x);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const query = new URLSearchParams(location.search);

/* ---- the dial: the eight ventures written around the zero ---- */
function dial(host, star) {
  const NS = 'http://www.w3.org/2000/svg', id = 'arc-' + host.id, R = 460;
  const arc = (n) => { const a = (n * 45 - 112.5) * Math.PI / 180, b = (n * 45 - 67.5) * Math.PI / 180, f = (v) => (v * R).toFixed(2); return `M${f(Math.cos(a))} ${f(Math.sin(a))}A${R} ${R} 0 0 1 ${f(Math.cos(b))} ${f(Math.sin(b))}`; };
  host.innerHTML = `<svg viewBox="-500 -500 1000 1000" xmlns="${NS}"><circle r="427.4"/><g class="spin">` + VENTURES.map((v, i) =>
    `<path id="${id}-${i}" d="${arc(i)}" fill="none"/><a href="#${v.id}"${star ? ' tabindex="-1"' : ''}><text text-anchor="middle"><textPath href="#${id}-${i}" startOffset="50%">${v.name}</textPath></text></a>`).join('') +
    `</g>${star ? '<path class="star" d="M0 -450Q2.5 -430 22.6 -427.4Q2.5 -425 0 -404Q-2.5 -425 -22.6 -427.4Q-2.5 -430 0 -450Z"/>' : ''}</svg>`;
  return { spin: $('.spin', host), links: $$('a', host) };
}
dial($('#heroDial'), false);
const stageDial = dial($('#stageDial'), true);

/* ---- scroll: the zero opens, the human is uncovered, the ventures turn ---- */
const pin = $('.pin'), hero = $('.hero'), voidEl = $('.void'), heroDial = $('#heroDial'), human = $('.human'), why = $('.why-copy'), top = $('.top');
const stage = $('.stage'), chapters = $$('.venture'), bodyState = { reveal: 0, still: calm, pointer: 0 }, modelState = { active: 0, still: calm };
const leadIn = $('.lead-in');
let ring = { x: 0, y: 0 }, geo, tones = [], radius = 0, lastY = scrollY, down = false, at = null, turned = 0, looping = false;

function measure() {
  // phones: the human gets exactly the room the text leaves, whatever the screen or text size
  pin.style.removeProperty('--r0'); pin.style.removeProperty('--cy');
  if (narrow.matches) {
    const copy = $('.hero-copy'), end = copy.offsetTop + copy.offsetHeight + 10, room = $('.hero-screen').clientHeight - end;
    const r = Math.max(92, Math.min(human.offsetHeight / 2.78, room / 2.62));
    pin.style.setProperty('--r0', r + 'px'); pin.style.setProperty('--cy', end + r * 1.27 + 'px');
  }
  const w = pin.clientWidth, h = $('.hero-screen').clientHeight, r0 = human.offsetHeight / 2.78, cx = human.offsetLeft + human.offsetWidth / 2, cy = human.offsetTop + human.offsetHeight / 2;
  tones = $$('.logo, .logo span, .top nav a, .icon, .acts .btn, .menu-btn, .lamp', top).map((el) => {
    const b = el.getBoundingClientRect(), inner = el.matches('.logo') ? el.firstElementChild.offsetWidth : 0;
    return { el, x: b.left + (b.width - inner) / 2 };
  });
  // phones, second half of the opening: he moves into the room under the new text, and fades out where the room ends
  let s = 1.07, dy = 0, fade = 2;
  if (narrow.matches) {
    const end = why.offsetTop + why.offsetHeight + 12, room = h - end;
    s = clamp(room / (r0 * 2.62), 0.72, 1.07); dy = end + r0 * 1.3 * s - cy;
    fade = (h - (cy + dy - r0 * 1.39 * s)) / (r0 * 2.78 * s);
  }
  geo = { r0, cx, cy, s, dy, fade, far: Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 4, travel: hero.offsetHeight - pin.offsetHeight, open: $('.ventures').offsetTop - hero.offsetTop };
  // where the zero comes to rest: the ring that stays through all the ventures
  const c = $('#model');
  Object.assign(geo, { tx: c.offsetLeft, ty: c.offsetTop, tr: c.offsetWidth / 1.92 });
}
function paint() {
  // `at` follows the scroll softly; past the opening it is simply there
  const goal = flat ? 0 : clamp(scrollY, 0, geo.travel);
  if (at === null || goal === geo.travel) at = goal;
  at += (goal - at) * 0.16; if (Math.abs(goal - at) < 0.5) at = goal;
  const pos = clamp(at / geo.open), shut = clamp((at - geo.open) / (geo.travel - geo.open));   // opening 0..1, then closing 0..1
  const landed = flat || shut > 0.86;                                                        // from here on the ventures' own ring is the one you see
  if (!flat) {
    const open = Math.pow(ramp(pos, 0.02, 0.56), 1.7), k = smooth(ramp(shut, 0.04, 0.84)), mix = (a, b) => a + (b - a) * k;
    const r = k ? mix(geo.far, geo.tr) : geo.r0 + (geo.far - geo.r0) * open;
    radius = r; ring = { x: mix(geo.cx, geo.tx), y: mix(geo.cy, geo.ty) };
    for (const [n, v] of [['--r', r], ['--cx', ring.x], ['--cy', ring.y], ['--r0', mix(geo.r0, geo.tr)]]) voidEl.style.setProperty(n, v.toFixed(1) + 'px');
    pin.style.setProperty('--glowing', 1 - k);
    pin.style.visibility = landed ? 'hidden' : '';
    stage.style.setProperty('--lit', smooth(ramp(shut, narrow.matches ? 0.62 : 0.42, 0.86)).toFixed(3));
    stage.style.setProperty('--ringed', ramp(shut, 0.72, 0.86).toFixed(3));
    leadIn.style.setProperty('--say', smooth(ramp(shut, 0.6, 0.82)).toFixed(3));
    heroDial.style.transform = `scale(${(r / geo.r0).toFixed(4)})`;
    heroDial.style.opacity = 1 - ramp(pos, 0.015, 0.1);
    heroDial.style.visibility = pos > 0.1 ? 'hidden' : '';
    const reveal = smooth(ramp(pos, 0.36, 0.9));
    bodyState.reveal = reveal;
    human.style.setProperty('--cut', clamp((-0.12 + 2.15 * reveal) / 1.94) * 100 + '%');
    const m = smooth(ramp(pos, 0.3, 0.62));
    human.style.transform = `translateY(${(geo.dy * m * (1 - k) + ring.y - geo.cy).toFixed(1)}px) scale(${(1 + (geo.s - 1) * m) * (1 - 0.14 * k)})`;
    human.style.opacity = 1 - smooth(ramp(shut, 0.2, narrow.matches ? 0.5 : 0.62));
    human.style.maskImage = human.style.webkitMaskImage = geo.fade < 0.97 && m > 0.02 ? `linear-gradient(#000 ${(geo.fade - 0.2 * m) * 100}%, transparent ${(geo.fade + 0.3 * (1 - m)) * 100}%)` : '';
    const w = smooth(ramp(pos, 0.5, 0.66)) * (1 - ramp(shut, 0.02, 0.24));
    why.style.opacity = w; why.style.visibility = w > 0.01 ? 'visible' : 'hidden';
    const old = $('.hero-copy'); old.style.opacity = 1 - ramp(pos, 0.36, 0.5); old.style.visibility = pos >= 0.5 ? 'hidden' : '';
  }
  stage.classList.toggle('landed', landed);
  // which venture is in front, as a number that also moves between two of them
  const mid = innerHeight * (narrow.matches ? 0.66 : 0.5), mids = chapters.map((c) => { const b = c.getBoundingClientRect(); return b.top + b.height / 2; });
  let f = 0;
  for (let i = 0; i < mids.length - 1; i++) f += clamp((mid - mids[i]) / (mids[i + 1] - mids[i]));
  const want = -45 * (Math.floor(f) + smooth(ramp(f % 1, 0.3, 0.7)));
  turned += (want - turned) * (calm ? 1 : 0.12); if (Math.abs(want - turned) < 0.02) turned = want;
  stageDial.spin.setAttribute('transform', `rotate(${turned.toFixed(2)})`);
  const on = Math.round(f);
  if (on !== modelState.active || !stage.style.getPropertyValue('--day')) {
    modelState.active = on; stage.style.setProperty('--day', VENTURES[on].day); stage.style.setProperty('--night', VENTURES[on].color);
    stageDial.links.forEach((a, i) => a.classList.toggle('on', i === on));
  }
  // the header takes the colour of what is behind it
  const under = document.elementsFromPoint(innerWidth / 2, 38).find((e) => e.closest('[data-tone]'));
  const inHero = !landed;                                                    // the big zero is still on screen
  const dark = under?.closest('[data-tone]').dataset.tone === 'void', reach = Math.sqrt(Math.max(0, radius * radius - (ring.y - 38) ** 2));
  tones.forEach(({ el, x }) => el.classList.toggle('on-void', inHero ? Math.abs(x - ring.x) < reach : dark));
  top.classList.toggle('on-void', !inHero && dark);
  top.classList.toggle('solid', flat ? scrollY > 8 : !inHero);
  $('#ask').classList.toggle('small', scrollY > 200);
  // phones: the chat button steps aside while reading on and over the form, and returns on scrolling back up
  if (Math.abs(scrollY - lastY) > 6) { down = scrollY > lastY; lastY = scrollY; }
  const form = $('#contact').getBoundingClientRect();
  $('#ask').classList.toggle('away', innerWidth <= 960 && $('#chat').hidden && ((down && scrollY > 200) || (form.top < innerHeight * 0.8 && form.bottom > innerHeight * 0.4)));
  if (at !== goal || turned !== want) requestAnimationFrame(paint); else looping = false;
}
const kick = () => { if (!looping) { looping = true; requestAnimationFrame(paint); } };
measure(); kick();
// links into the old homepage still land in the right place
const OLD = { 'raptor-demo': 'raptor', 'rta-demo': 'rta', 'basis-demo': 'coral', 'aura-demo': 'vapus', 'shakti-demo': 'shakti', 'eklavya-demo': 'eklavya', 'aether-demo': 'aether', 'systems-demo': 'systems', 'ventures-detail': 'explore-products' };
function land() {
  const id = location.hash.slice(1);
  if (id === 'why-we-build' && !flat) scrollTo({ top: geo.open, behavior: 'instant' });
  else if (OLD[id]) { history.replaceState(null, '', '#' + OLD[id]); document.getElementById(OLD[id]).scrollIntoView({ behavior: 'instant' }); }
}
addEventListener('hashchange', land);
if (location.hash) requestAnimationFrame(land);
addEventListener('scroll', kick, { passive: true });
addEventListener('resize', () => { measure(); kick(); });
document.fonts?.ready.then(() => { measure(); kick(); });
if (!calm && matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { bodyState.pointer = e.clientX / innerWidth - 0.5; modelState.px = e.clientX / innerWidth - 0.5; modelState.py = e.clientY / innerHeight - 0.5; }, { passive: true });

startModels($('#model'), modelState).catch(() => {});
// The live 3D human: computers on a normal connection. Phones, data saver and slow lines keep the still pictures, which open the same way.
const net = navigator.connection || {};
const strong = (navigator.deviceMemory || 8) >= 4 && (navigator.hardwareConcurrency || 8) >= 4;
if (query.has('live') || (strong && !net.saveData && !/2g$/.test(net.effectiveType || '') && matchMedia('(min-width: 861px)').matches)) {
  // the still picture is already there, so the download waits until the page has settled
  const go = () => (window.requestIdleCallback || setTimeout)(() => import('./body.js').then((m) => m.startBody($('#human'), bodyState)).then(() => human.classList.add('live')).catch(() => {}));
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
}

/* ---- lamp ---- */
const lamp = $('#lamp');
const light = (on) => { document.body.classList.toggle('dark-mode', on); lamp.setAttribute('aria-pressed', on); };
light(store.get('so-lamp') === 'on');
lamp.addEventListener('click', () => {
  if (lamp.classList.contains('pulled')) return;
  lamp.classList.add('pulled');
  setTimeout(() => { const on = !document.body.classList.contains('dark-mode'); light(on); store.set('so-lamp', on ? 'on' : 'off'); lamp.classList.remove('pulled'); }, 230);
});

/* ---- menu, dialogs, panels ---- */
const menuBtn = $('.menu-btn');
const menu = (on) => { top.classList.toggle('menu', on); menuBtn.setAttribute('aria-expanded', on); menuBtn.textContent = on ? 'Close' : 'Menu'; };
menuBtn.addEventListener('click', () => menu(!top.classList.contains('menu')));
$('.top nav').addEventListener('click', () => menu(false));
$$('[data-open]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); menu(false); $('#' + b.dataset.open).showModal(); }));
$$('dialog').forEach((d) => {
  $('.x', d).addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) { const b = d.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close(); } });
});
// the demos play silently while they are on screen; calm mode and data saver keep the still picture
if (!calm && !net.saveData) {
  const watch = new IntersectionObserver((list) => list.forEach(({ target: v, isIntersecting }) => {
    if (!isIntersecting) return v.pause();
    if (!v.src) v.src = v.dataset.src;
    v.play().catch(() => {});
  }), { threshold: 0.35 });
  $$('.media video').forEach((v) => watch.observe(v));
}
const film = $('#film'), video = $('video', film);
$$('[data-film]').forEach((b) => b.addEventListener('click', () => { video.src = b.dataset.film; video.setAttribute('aria-label', b.dataset.title); film.showModal(); video.play().catch(() => {}); }));
film.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); });

const bell = $('#bell'), updates = $('#updates'), dot = $('i', bell);
let sig = '';
fetch('updates.json', { cache: 'no-cache' }).then((r) => r.json()).then((list) => {
  const live = list.filter((u) => u && u.active !== false && u.title);
  sig = live.map((u) => u.title).join('|'); dot.hidden = !sig || store.get('so-notif-seen') === sig; bell.hidden = !live.length;
  for (const u of live) {
    const a = document.createElement('article'), add = (t, x) => { const n = document.createElement(t); n.textContent = x; a.append(n); return n; };
    if (u.badge) add('small', u.badge);
    add('h3', u.title); if (u.text) add('p', u.text);
    if (u.button_label && /^(https:\/\/|[a-z0-9_\-\/#.?=&]+$)/i.test(u.button_href || '')) { const l = add('a', u.button_label); l.href = u.button_href; l.className = 'link'; }
    updates.append(a);
  }
}).catch(() => { bell.hidden = true; });
const showUpdates = (on) => { updates.hidden = !on; bell.setAttribute('aria-expanded', on); if (on) { store.set('so-notif-seen', sig); dot.hidden = true; } };
bell.addEventListener('click', () => showUpdates(updates.hidden));

const ask = $('#ask'), chat = $('#chat'), log = $('.log', chat), say = $('input', chat);
let known = [];
const line = (text, me) => { const p = document.createElement('p'); p.textContent = text; if (me) p.className = 'me'; log.append(p); log.scrollTop = log.scrollHeight; };
const showChat = (on) => { chat.hidden = !on; ask.setAttribute('aria-expanded', on); if (on) { say.focus(); if (!known.length) fetch('knowledge.json').then((r) => r.json()).then((d) => { known = d; }).catch(() => {}); } };
ask.addEventListener('click', () => showChat(chat.hidden));
$('form', chat).addEventListener('submit', (e) => {
  e.preventDefault();
  const q = say.value.trim(); if (!q) return;
  line(q, true); say.value = '';
  let best = 0, reply = 'I am a local knowledge assistant. Try asking about our ventures like Vapus, rta, or Raptor.';
  known.forEach((k) => { const n = k.tags.filter((t) => q.toLowerCase().includes(t)).length; if (n > best) { best = n; reply = k.response; } });
  setTimeout(() => line(reply), 350);
});
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!chat.hidden) { showChat(false); ask.focus(); } if (!updates.hidden) { showUpdates(false); bell.focus(); } menu(false); });
addEventListener('pointerdown', (e) => { if (!updates.hidden && !updates.contains(e.target) && !bell.contains(e.target)) showUpdates(false); });

/* ---- demo requests: same address and same fields as the current homepage ---- */
const COUNTRIES = [['India', '+91'], ['United States', '+1'], ['United Kingdom', '+44'], ['United Arab Emirates', '+971'], ['Singapore', '+65'], ['Australia', '+61'], ['Canada', '+1'], ['Germany', '+49'], ['France', '+33'], ['Saudi Arabia', '+966'], ['Qatar', '+974'], ['Kuwait', '+965'], ['Oman', '+968'], ['Bahrain', '+973'], ['Bangladesh', '+880'], ['Nepal', '+977'], ['Sri Lanka', '+94'], ['Pakistan', '+92'], ['Malaysia', '+60'], ['Indonesia', '+62'], ['Thailand', '+66'], ['Vietnam', '+84'], ['Philippines', '+63'], ['Japan', '+81'], ['South Korea', '+82'], ['China', '+86'], ['Hong Kong', '+852'], ['New Zealand', '+64'], ['South Africa', '+27'], ['Nigeria', '+234'], ['Kenya', '+254'], ['Egypt', '+20'], ['Turkey', '+90'], ['Italy', '+39'], ['Spain', '+34'], ['Netherlands', '+31'], ['Switzerland', '+41'], ['Sweden', '+46'], ['Ireland', '+353'], ['Brazil', '+55'], ['Mexico', '+52'], ['Russia', '+7']];
$$('select[name=country]').forEach((s) => COUNTRIES.forEach(([n, c]) => s.add(new Option(`${c} ${n}`, n))));
$$('form[data-source]').forEach((form) => {
  const err = $('.err', form), btn = $('button[type=submit]', form), label = btn.textContent, f = form.elements, needsName = f.namedItem('name');
  const bad = (el, msg) => { el.setAttribute('aria-invalid', 'true'); err.textContent = msg; el.focus(); };
  form.addEventListener('input', (e) => { e.target.removeAttribute('aria-invalid'); err.textContent = ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (k) => (f.namedItem(k)?.value || '').trim(), full = !!needsName, digits = val('phone').replace(/\D/g, '').length, okMail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val('email'));
    if (val('_honey')) return;
    if (full && !val('name')) return bad(f.namedItem('name'), 'Please enter your name.');
    if (full ? digits < 6 || digits > 14 : digits && (digits < 6 || digits > 14)) return bad(f.namedItem('phone'), full ? 'Please enter a valid contact number.' : 'That number does not look right. You can also leave it empty.');
    if (!val('venture')) { err.textContent = 'Choose the venture you are curious about.'; return; }
    if (full ? val('email') && !okMail : !okMail) return bad(f.namedItem('email'), full ? 'That email address does not look right.' : 'Please enter a valid email address.');
    if (!LIVE) { err.textContent = 'This is the draft, so nothing was sent. On the live site this request reaches you.'; return; }
    btn.disabled = true; btn.textContent = 'Sending...';
    const code = (COUNTRIES.find((c) => c[0] === val('country')) || [])[1] || '';
    try {
      const r = await fetch('https://formsubmit.co/ajax/yogesh@shoonyaorigins.com', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
        _subject: 'Demo request: ' + val('venture'), _template: 'table', _captcha: 'false', name: val('name') || '(not given)', phone: digits ? `${code} ${val('phone')}` : '(not given)',
        country: digits ? val('country') : '(not given)', venture: val('venture'), email: val('email') || '(not given)', message: '(none)', source: form.dataset.source, page: location.href }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) !== 'true') throw new Error('send failed');
      form.reset(); form.hidden = true; form.nextElementSibling.hidden = false;
    } catch { err.textContent = 'Could not send that just now. Please try again in a moment.'; }
    btn.disabled = false; btn.textContent = label;
  });
});

if (LIVE) addEventListener('load', () => setTimeout(window.loadTrackers, 4000));
