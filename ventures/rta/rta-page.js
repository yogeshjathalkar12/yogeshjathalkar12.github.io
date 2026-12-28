// The rta page: side menu, lamp, demo film, the scroll through the 3D site (site.js), the estimate and the hidden drone game (press RTA five times).
const body = document.body, $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (still) document.documentElement.classList.add('still');

// ── side menu ──
const sidebarToggle = $('sidebarToggle'), sysMonitor = $('sysMonitor'), sidebarBackdrop = $('sidebarBackdrop');
function setSidebarOpen(open) {
  sysMonitor.classList.toggle('sidebar-open', open);
  sysMonitor.inert = !open;
  sidebarBackdrop.classList.toggle('visible', open);
  sidebarToggle.setAttribute('aria-expanded', open);
  $('hamburgerIcon').alt = open ? 'Close menu' : 'Open menu';
}
setSidebarOpen(false);
sidebarToggle.addEventListener('click', () => setSidebarOpen(!sysMonitor.classList.contains('sidebar-open')));
sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setSidebarOpen(false);
  if ((e.key === 'Enter' || e.key === ' ') && (e.target === sidebarToggle || e.target === $('lightSwitch'))) { e.preventDefault(); e.target.click(); }
});
const menu = [...document.querySelectorAll('.sys-item')];
menu.forEach((a) => a.addEventListener('click', () => setSidebarOpen(false)));
sysMonitor.querySelector('.r-btn').addEventListener('click', () => setSidebarOpen(false));

// ── download: opens to the three programs ──
const dl = $('dl'), dlBtn = $('dlBtn'), dlMenu = $('dlMenu');
function setDl(open) { dlMenu.hidden = !open; dlBtn.setAttribute('aria-expanded', open); }
dlBtn.addEventListener('click', () => setDl(dlMenu.hidden));
document.addEventListener('pointerdown', (e) => { if (!dl.contains(e.target)) setDl(false); });
dl.addEventListener('focusout', (e) => { if (e.relatedTarget && !dl.contains(e.relatedTarget)) setDl(false); });
dl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlMenu.hidden) { setDl(false); dlBtn.focus(); } });
dlMenu.addEventListener('click', (e) => { if (e.target.closest('a')) setDl(false); });

// ── lamp: light and dark ──
let isAnimating = false;
$('lightSwitch').addEventListener('click', () => {
  if (isAnimating) return;
  isAnimating = true;
  $('lightSwitch').classList.add('pulled');
  setTimeout(() => { body.classList.toggle('dark-mode'); $('lightSwitch').classList.remove('pulled'); isAnimating = false; lampLit(); }, 250);
});

// ── every "book a demo" button opens the same form as the one in the header ──
document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => document.querySelector('.bd-btn').click()));

// ── demo films: each plays silently while it is on screen; a click plays it from the start in a large window, with sound ──
const films = [...document.querySelectorAll('.r-film video')], box = $('filmBox'), big = box.querySelector('video'), seen = new Set();
const roll = () => films.forEach((v) => { if (seen.has(v) && !still && !box.open) v.play().catch(() => {}); else v.pause(); });
const eye = new IntersectionObserver((all) => { all.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); roll(); }, { threshold: 0.2 });
films.forEach((v) => { eye.observe(v); v.closest('.r-film').addEventListener('click', () => { box.showModal(); roll(); big.poster = v.poster; big.src = v.currentSrc || v.src; big.muted = false; big.play().catch(() => {}); }); });
box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('button')) box.close(); });
box.addEventListener('close', () => { big.pause(); roll(); });

// ── one scroll through one building site ──
// Every [data-shots] chapter holds its shots while its words stay; every [data-shot] block is in shot when it is in the middle.
const root = document.documentElement, scene = $('site3d'), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k);
const upright = matchMedia('(max-width: 900px) and (orientation: portrait), (max-width: 640px)');
const beats = [...document.querySelectorAll('.r-beat')], tags = [...document.querySelectorAll('.r-tag')], mods = [...document.querySelectorAll('.r-mod')], rail = [...document.querySelectorAll('#rail li')], minis = [...document.querySelectorAll('.r-mini')];
let site = null, SHOTS = null, stops = [], order = [], now = '', spin = 0, lastScroll = 0;
const sway = { x: 0, y: 0, tx: 0, ty: 0 };
function measure() {
  const vh = innerHeight; stops = [];
  document.querySelectorAll('[data-shots], [data-shot]').forEach((el) => {
    const b = el.getBoundingClientRect(), top = b.top + scrollY;
    if (el.dataset.shots) {
      const names = el.dataset.shots.split(' '), room = Math.max(0, b.height - vh), part = room / names.length;
      names.forEach((name, i) => stops.push({ name, a: top + part * (i + (i ? 0.3 : 0.06)), b: top + part * (i + (i < names.length - 1 ? 0.7 : 0.94)) }));
    } else {
      const mid = top + b.height / 2 - vh * (upright.matches && el.classList.contains('r-mod') ? 0.36 : 0.5) - (el.matches('.r-film') ? 45 : 0);
      const more = el.matches('.r-get') ? Math.max(0, b.height - vh * 0.8) / 2 : 0;   // a block taller than the screen keeps its shot to the end
      stops.push({ name: el.dataset.shot, a: mid - more - vh * 0.13, b: mid + more + vh * 0.13 });
    }
  });
  stops.sort((p, q) => p.a - q.a); order = stops.map((s) => s.name);
  minis.forEach((c) => { const d = Math.min(devicePixelRatio || 1, 1.6); c.width = Math.round(c.clientWidth * d); c.height = Math.round(c.clientHeight * d); });
}
const view = (name) => (upright.matches ? { ...SHOTS[name], ...SHOTS[name].m } : SHOTS[name]);
function goal() {
  const y = scrollY; let i = 0; while (i < stops.length - 1 && y > stops[i].b) i++;
  // between two stops: a blend; inside one: exactly that shot
  const s = stops[i], p = stops[i - 1];
  if (!p || y >= s.a) return { near: s.name, state: SHOTS && view(s.name) };
  const k = clamp((y - p.b) / Math.max(1, s.a - p.b)), near = k < 0.5 ? p.name : s.name;
  if (!SHOTS) return { near };
  if (still) return { near, state: view(near) };
  const A = view(p.name), B = view(s.name), e = ease(k), out = {};
  for (const q in A) if (q !== 'm') out[q] = A[q] + (B[q] - A[q]) * e;
  return { near, state: out };
}
function words(near) {
  if (near === now) return; now = near; const at = order.indexOf(near);
  beats.forEach((b) => { const i = order.indexOf(b.dataset.at); b.classList.toggle('on', b.dataset.at === near || (i < at && b === b.parentElement.lastElementChild) || (i > at && b === b.parentElement.firstElementChild)); b.classList.toggle('past', i < at); });
  tags.forEach((t) => t.classList.toggle('on', t.dataset.at === near));
  document.querySelectorAll('#stills img').forEach((im) => { const i = order.indexOf(im.dataset.at); if (Math.abs(i - at) < 3 && !im.src) im.src = im.dataset.src; im.classList.toggle('on', im.dataset.at === near); });
}
const menuMarks = menu.map((a) => $(a.hash.slice(1)));
function where() {
  let cur = 0, best = -Infinity;
  menuMarks.forEach((el, i) => { const y = el.getBoundingClientRect().top; if (y < innerHeight * 0.4 && y > best) { best = y; cur = i; } });
  menu.forEach((a, i) => a.classList.toggle('active', i === cur));
  // how far through the five phases
  $('rail').classList.toggle('gone', $('lifecycle-section').getBoundingClientRect().bottom < innerHeight + 4);
  const mid = innerHeight * 0.5; let f = 0;
  const y = mods.map((m) => { const b = m.getBoundingClientRect(); return [b.top, b.bottom, +m.dataset.phase]; });
  rail.forEach((li, p) => { const own = y.filter((m) => m[2] === p), v = clamp((mid - own[0][0]) / (own.at(-1)[1] - own[0][0])); li.style.setProperty('--f', v.toFixed(3)); if (v > 0) f = p; });
  rail.forEach((li, p) => li.classList.toggle('on', p === f && y[0][0] < mid));
}
let raf = 0, last = 0, slow = 0, count = 0, skip = false, near = '';
const covered = () => document.hidden || box.open || body.classList.contains('active-game');
function tick(ms) {
  raf = 0; if (!site || covered()) return;
  const calm = ms - lastScroll > 900;                                     // nothing is being scrolled: half the frames are enough
  if (!still) raf = requestAnimationFrame(tick);
  if (calm && !still && (skip = !skip)) return;
  const gap = ms - last, dt = clamp(gap / 1000, 0.001, 0.05); last = ms;
  if (!calm && gap < 200) { slow += gap; if (++count === 45) { if (slow / count > 25) site.slower(); slow = count = 0; } }
  sway.x += (sway.tx - sway.x) * 0.06; sway.y += (sway.ty - sway.y) * 0.06;
  const g = goal(); words(g.near); near = g.near;
  spin += dt; for (const c of minis) { const b = c.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) site.mini(c.dataset.mini, c, spin + minis.indexOf(c)); }
  const S = site.draw(g.state, ms / 1000, dt, sway); scene.style.opacity = S.fade.toFixed(3);
  for (const t of tags) if (t.classList.contains('on')) { const [x, y, ok] = site.place(...site.spots[t.dataset.spot]); t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${t.classList.contains('word') ? '-50%' : 'calc(-100% - 22px)'})`; t.style.visibility = ok ? '' : 'hidden'; }
}
function wake() { if (!raf) raf = requestAnimationFrame(tick); }
function lampLit() { wake(); if (still) setTimeout(wake, 60); }
function noModel() {                                                        // no 3D on this computer: pictures of the same shots
  root.classList.remove('has3d'); const d = document.createElement('div'); d.id = 'stills'; d.setAttribute('aria-hidden', 'true');
  d.innerHTML = [...new Set(order)].filter((n) => n !== 'apps' && !n.startsWith('film')).map((n) => `<img alt="" data-at="${n}" data-src="stills/${n}${upright.matches ? '-tall' : ''}.webp">`).join(''); body.prepend(d); scene.remove(); now = ''; root.classList.add('has3d'); words(goal().near);
  minis.forEach((c) => { const im = new Image(); im.src = `stills/app-${c.dataset.mini}.webp`; im.alt = ''; im.className = 'r-mini'; im.style.objectFit = 'contain'; c.replaceWith(im); });
}
let queued = false;
addEventListener('scroll', () => { lastScroll = performance.now(); if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; where(); if (!site && stops.length) words(goal().near); if (still) wake(); }); } }, { passive: true });
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { sway.tx = e.clientX / innerWidth * 2 - 1; sway.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
document.addEventListener('visibilitychange', wake); box.addEventListener('close', wake);
let wide = innerWidth, high = innerHeight;
addEventListener('resize', () => { if (innerWidth === wide && Math.abs(innerHeight - high) < 130) return; wide = innerWidth; high = innerHeight; if (site) site.size(); measure(); now = ''; wake(); });
new ResizeObserver(() => { measure(); wake(); }).observe(document.querySelector('main'));
root.classList.add('has3d'); measure(); words(goal().near); where();
import('./site.js?v=5').then((m) => { SHOTS = m.SHOTS; site = m.startSite(scene, { still, dark: () => body.classList.contains('dark-mode') }); window.rtaSite = site; wake(); }).catch((e) => { console.warn('3D not available:', e.message); noModel(); });
scene.addEventListener('webglcontextlost', (e) => { e.preventDefault(); site = null; noModel(); });

// a link to one part of the page: land again once the letters have loaded, because they change the height above it
{ let moved = false; const mine = () => { moved = true; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((n) => addEventListener(n, mine, { once: true, passive: true }));
  const land = () => { const t = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (t && !moved) t.scrollIntoView({ behavior: 'instant' }); };
  addEventListener('load', () => document.fonts.ready.then(() => requestAnimationFrame(land))); }

// ── estimate: 6.4% of contract value, the average direct rework in Love (2002) ──
let cur = 'inr';
const tidy = (n) => (n >= 10 ? Math.round(n) : +n.toFixed(1)).toLocaleString(cur === 'inr' ? 'en-IN' : 'en-US');
// inr is counted in crore, usd in millions
const money = (n) => (cur === 'inr' ? (n >= 1 ? `₹${tidy(n)} crore` : `₹${tidy(n * 100)} lakh`) : n >= 1000 ? `$${tidy(n / 1000)} billion` : n >= 1 ? `$${tidy(n)} million` : `$${tidy(n * 1000)},000`);
function estimate() {
  const r = $('eValue'), raw = 2.5 * 400 ** (r.value / 100), step = 10 ** Math.floor(Math.log10(raw)) / 2, v = Math.round(raw / step) * step;
  r.style.setProperty('--at', `${r.value}%`); $('oValue').value = money(v); $('oLoss').value = money(v * 0.064); r.setAttribute('aria-valuetext', `${money(v)}, rework about ${money(v * 0.064)}`);
}
$('est').addEventListener('input', estimate);
document.querySelectorAll('[data-cur]').forEach((b) => b.addEventListener('click', () => { cur = b.dataset.cur; document.querySelectorAll('[data-cur]').forEach((x) => x.setAttribute('aria-pressed', x === b)); estimate(); }));
estimate();

// ── drone game (unchanged) ──
const gameTrigger = document.getElementById('gameTrigger');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gameOverlay = document.getElementById('gameOverlay');
const startBtn = document.getElementById('startGameBtn');
const scoreEl = document.getElementById('scoreVal');
const healthEl = document.getElementById('healthVal');

let clickCount = 0;
let clickTimer;
let gameActive = false;
let animId;
let drone = { x: 0, y: 0, angle: 0 };
let targets = []; 
let score = 0;
let health = 100;
let spawnTimer = 0;

gameTrigger.addEventListener('click', () => {
    clickCount++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { clickCount = 0; }, 500);
    if(clickCount >= 5) openGame();
});

function openGame() {
    body.classList.add('active-game');
    gameOverlay.style.display = 'block';
    resize();
}

startBtn.addEventListener('click', () => {
    gameOverlay.style.display = 'none';
    resetGame();
    gameActive = true;
    loop();
});

function resetGame() {
    drone.x = canvas.width / 2;
    drone.y = canvas.height / 2;
    targets = [];
    score = 0;
    health = 100;
    spawnTimer = 0;
    scoreEl.innerText = "0";
    healthEl.innerText = "100";
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);

window.addEventListener('mousemove', e => {
    drone.x = e.clientX;
    drone.y = e.clientY;
});

// ASSET DRAWING
function drawDrone(x, y) {
    ctx.save();
    ctx.translate(x, y);
    drone.angle += 0.5;
    
    // X-Frame
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, -20); ctx.lineTo(20, 20);
    ctx.moveTo(20, -20); ctx.lineTo(-20, 20);
    ctx.stroke();

    // Central Hub
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI*2); ctx.fill();

    // LED Lights
    ctx.fillStyle = (Date.now() % 500 < 250) ? 'red' : '#333';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI*2); ctx.fill();

    // Rotors
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    const positions = [[-20, -20], [20, -20], [-20, 20], [20, 20]];
    positions.forEach(pos => {
        ctx.beginPath();
        ctx.arc(pos[0], pos[1], 12 + Math.sin(drone.angle * 2)*3, 0, Math.PI*2);
        ctx.fill();
    });
    ctx.restore();
}

function drawCrack(x, y, life) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = `rgba(239, 68, 68, ${life/100})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    // Jagged line
    ctx.moveTo(-15, -15);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-10, 5);
    ctx.lineTo(5, 0);
    ctx.lineTo(15, 15);
    ctx.stroke();
    ctx.restore();
}

function drawDebris(x, y, life) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(245, 158, 11, ${life/100})`;
    // Random pile of rubble
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(-5, -5);
    ctx.lineTo(0, 5);
    ctx.lineTo(5, -10);
    ctx.lineTo(10, 10);
    ctx.fill();
    ctx.restore();
}

function loop() {
    if(!gameActive) return;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0,0, canvas.width, canvas.height);
    
    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for(let i=0; i<canvas.width; i+=50) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,canvas.height); ctx.stroke(); }
    for(let i=0; i<canvas.height; i+=50) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(canvas.width,i); ctx.stroke(); }

    spawnTimer++;
    if(spawnTimer > 50) { 
        let type = Math.random() > 0.5 ? 'damage' : 'waste';
        targets.push({
            x: Math.random() * (canvas.width - 60) + 30,
            y: Math.random() * (canvas.height - 60) + 30,
            type: type,
            life: 100, 
            age: 0     
        });
        spawnTimer = 0;
    }

    // Loop Targets
    for(let i = targets.length - 1; i >= 0; i--) {
        let t = targets[i];
        t.age++;
        
        // Decay
        if(t.age > 400) {
            health -= 10; healthEl.innerText = health;
            targets.splice(i, 1); continue;
        }
        
        // MULTI-TARGET INTERACTION
        let dist = Math.hypot(drone.x - t.x, drone.y - t.y);
        if(dist < 200) { 
            t.life -= 2;
            // Laser Beam
            ctx.beginPath(); 
            ctx.moveTo(drone.x, drone.y); 
            ctx.lineTo(t.x, t.y);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)'; 
            ctx.lineWidth = 2; 
            ctx.stroke();
            
            // Hit Effect
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(t.x, t.y, 3, 0, Math.PI*2); ctx.fill();
        }
        
        if(t.life <= 0) {
            score += 500; scoreEl.innerText = score.toLocaleString();
            targets.splice(i, 1); continue;
        }

        if(t.type === 'damage') { drawCrack(t.x, t.y, t.life); } else { drawDebris(t.x, t.y, t.life); }
        
        // Health Bar
        ctx.fillStyle = 'white'; ctx.fillRect(t.x - 15, t.y - 20, 30 * (t.life/100), 3);
    }

    drawDrone(drone.x, drone.y);
    
    if(health <= 0) { gameOver(); return; }
    animId = requestAnimationFrame(loop);
}

function gameOver() {
    gameActive = false;
    cancelAnimationFrame(animId);
    gameOverlay.innerHTML = "<h2 style='color:red'>SITE CRITICAL</h2><button onclick='location.reload()' style='margin-top:20px; padding:10px;'>REBOOT SYSTEM</button>";
    gameOverlay.style.display = 'block';
}

window.addEventListener('keydown', e => {
    if(e.key === 'Escape' && body.classList.contains('active-game')) {
        location.reload();
    }
});

// Downloads: through our own address, which does not run out on a slow line. If it does not answer, the GitHub links stay.
fetch('https://rta-download.yogeshjathalkar.workers.dev/version').then((r) => (r.ok ? r.json() : {})).then((apps) => {
  document.querySelectorAll('[data-app]').forEach((a) => {
    const now = apps[a.dataset.app]; if (!now) return;
    a.href = `https://rta-download.yogeshjathalkar.workers.dev/${a.dataset.app}`;
    const size = a.querySelector('small') || a.parentElement.querySelector('small');
    if (now.size) size.textContent = size.textContent.replace(/\d+ MB/, `${Math.round(now.size / 1e6)} MB`);
  });
}).catch(() => {});
