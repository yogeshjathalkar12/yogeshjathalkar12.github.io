// Vapus home page: the 3D body that the page's story moves around.
// Models: BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), modified; credited on the page and on the 3D Body Explorer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MODELS = 'https://cdn.jsdelivr.net/gh/yogeshjathalkar12/aura-body-models@v2/';
const HIDE = /penis|penile|scrot|testis|testic|epididym|glans|spermatic|prostat|genital|cremast|cavernos|spongios|urethra/i;
const BASE = ['skeletal', 'visceral', 'cardiovascular', 'nervous', 'joints', 'lymphatic'], ALL = [...BASE, 'muscular'];
const ON = -0.1, OFF = 2;                       // a layer is drawn above its own cut height: ON = all of it, OFF = none of it
const KNEE = new THREE.Vector3(-0.08, 0.435, 0);
const only = (...k) => Object.fromEntries(ALL.map((a) => [a, k.includes(a) ? ON : OFF]));
const starting = only(...BASE);

// one camera position per step of the page: what it looks at, how far away, turn, where the body stands on screen (desktop / phone)
const KEYS = [
  { at: [0, 1.33, 0], d: 1.75, yaw: -0.62, x: 0.23, px: 0.06, py: 0.35, pd: 2.1, layers: starting, ache: 0 },
  { at: [-0.08, 0.45, 0], d: 0.95, yaw: 0.45, x: 0.2, px: 0, py: -0.24, pd: 1.25, layers: starting, ache: 1 },
  { at: [-0.08, 0.45, 0], d: 0.82, yaw: 0.12, x: -0.22, px: 0, py: -0.24, pd: 1.15, layers: only('skeletal', 'joints'), ache: 0.45 },
  { at: [0, 1.05, 0], d: 2.5, yaw: -0.3, x: 0.2, px: 0, py: -0.22, pd: 3.7, layers: only('cardiovascular'), ache: 0.3 },
  { at: [0, 0.92, 0], d: 3.7, yaw: 0.35, x: -0.24, px: 0, py: -0.235, pd: 8.8, layers: starting, ache: 1 },
  { at: [0, 0.92, 0], d: 3.7, yaw: 0, x: 0.06, px: 0, py: 0, pd: 7.3, layers: starting, ache: 0 },
];

const canvas = document.getElementById('stage-canvas');
const wrap = document.querySelector('.stage'), tag = document.getElementById('part-tag');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = [...document.querySelectorAll('.stage [data-key]')];
const api = (window.VapusStage = { ready: false, severity: 4, pulse() { wave.t = performance.now(); kick(); }, layer, whole() { focus = null; kick(); }, kick: () => kick() });

let renderer, scene, camera, body, raf = 0, W = 1, H = 1, last = 0, phone = false;
let drag = 0, spin = 0, sway = 0, focus = null, seen = true, layerWish = { ...starting };
const wave = { t: -1e9 };
const U = { uAche: { value: new THREE.Vector4() }, uWave: { value: new THREE.Vector4(0, 0, 0, 0) }, uAcheC: { value: new THREE.Color('#ff3b1f') } };
const layers = {};                              // name -> { group, plane, cut, meshes }
const now = { at: new THREE.Vector3(0, 1.33, 0), d: 1.75, yaw: -0.42, x: 0, y: 0, ache: 0 };

function skin(mat, blood) {
  const m = new THREE.MeshStandardMaterial({ color: mat.color, map: null, roughness: 0.62, metalness: 0, side: mat.side });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAW;').replace('#include <project_vertex>', '#include <project_vertex>\nvAW=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAW;uniform vec4 uAche;uniform vec4 uWave;uniform vec3 uAcheC;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ac=(1.-smoothstep(.0,.045+.075*uAche.w,distance(vAW,uAche.xyz)))*min(1.,uAche.w*1.6);
        diffuseColor.rgb=mix(diffuseColor.rgb,uAcheC,ac*.85); totalEmissiveRadiance+=uAcheC*ac*.35;
        ${blood ? 'float wv=exp(-pow((distance(vAW,vec3(0.,1.12,0.))-uWave.x)*7.,2.))*uWave.y; totalEmissiveRadiance+=vec3(.15,.75,.62)*wv*1.3;' : ''}`);
  };
  m.customProgramCacheKey = () => 'vapus' + (blood ? 'b' : '');
  return m;
}

const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
async function load(name, detail = 'lod0') {
  const old = layers[name]; if (old && detail === 'lod0') return;
  const g = await loader.loadAsync(MODELS + name + '.' + detail + '.glb');
  if (layers[name] !== old) return;
  g.scene.updateMatrixWorld(true);
  const byMat = new Map();
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const id = o.userData.za_name || o.name || '';
    if (HIDE.test(id) || (name === 'muscular' && /fascia/i.test(id))) return;        // the thin wrapping tissue would cover the muscles
    const geo = o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.applyMatrix4(o.matrixWorld); geo.morphAttributes = {};
    const key = o.material.uuid; if (!byMat.has(key)) byMat.set(key, { mat: o.material, geos: [], names: [] });
    const b = byMat.get(key); b.geos.push(geo); b.names.push(id);
  });
  // few big meshes instead of thousands of small ones; `parts` remembers which triangles belong to which structure
  const L = (layers[name] = { cut: old ? old.cut : name === 'muscular' ? OFF : ON, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), meshes: [] });
  for (const { mat, geos, names } of byMat.values()) {
    for (const indexed of [true, false]) {
      const pick = geos.map((x, i) => [x, names[i]]).filter(([x]) => !!x.index === indexed); if (!pick.length) continue;
      const parts = []; let f = 0;
      for (const [x, n] of pick) { f += (x.index ? x.index.count : x.attributes.position.count) / 3; x.computeBoundingSphere(); parts.push({ end: f, name: n, c: x.boundingSphere.center.clone(), r: x.boundingSphere.radius }); }
      const geo = mergeGeometries(pick.map((q) => q[0])); if (!geo) continue;
      const m = skin(mat, name === 'cardiovascular'); m.clippingPlanes = [L.plane];
      const mesh = new THREE.Mesh(geo, m); mesh.userData.parts = parts; body.add(mesh); L.meshes.push(mesh);
      pick.forEach((q) => q[0].dispose());
    }
  }
  if (old) for (const m of old.meshes) { body.remove(m); m.geometry.dispose(); m.material.dispose(); }
  kick();
}

function layer(name, on) { layerWish[name] = on ? ON : OFF; if (on && !layers[name]) return load(name).catch(() => {}); kick(); }
const ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
let tops = [];
const SHOW = [0.74, 0.42, 0.36, 1.75, 1.85, 1.85];      // how much of the body (in metres) each step should show on a phone
function measure() {
  const y0 = wrap.offsetTop; tops = sections.map((s) => [y0 + s.offsetTop, s.offsetHeight]);
  if (!phone) return;                           // on a phone the body fills whatever room the words leave free
  sections.forEach((s, i) => {
    const c = s.querySelector('.copy'), peel = s.querySelector('.peel'), pad = 70 / H;
    let a = pad, b = 1;
    if (i === 0) { a = (74 + c.offsetHeight + 14) / H; b = 1.12; } else if (peel) { a = (74 + c.offsetHeight + 10) / H; b = peel.offsetTop / H; } else b = (H - c.offsetHeight + 34) / H;
    const room = Math.max(0.16, b - a); KEYS[i].pd = Math.max(i ? 0.9 : 1.5, SHOW[i] / (room * 0.536)); KEYS[i].py = a + room / 2 - 0.5;
  });
}
function where() {                              // 0..5, whole while a step is held, in between while travelling
  const y = scrollY; let k = 0;
  for (let i = 0; i < tops.length; i++) {
    const [t, h] = tops[i]; if (y >= t) k = i;
    if (i + 1 < tops.length && y >= t + h - H && y < tops[i + 1][0]) return i + (reduced ? (y > tops[i + 1][0] - H / 2 ? 1 : 0) : ease((y - (t + h - H)) / H));
  }
  return k;
}
const v3 = new THREE.Vector3();
function frame(t) {
  raf = 0; if (document.hidden || !seen) { last = 0; return; }
  const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
  const p = where(), i = Math.min(KEYS.length - 1, Math.floor(p)), a = KEYS[i], b = KEYS[Math.min(KEYS.length - 1, i + 1)], f = p - i, near = f < 0.5 ? a : b, look = p > 4.5;
  const g = (k) => mix(a[k], b[k], f), damp = reduced ? 1 : 1 - Math.exp(-dt * 7);
  if (!reduced) { if (p < 0.5) sway += dt; spin += ((p < 0.5 ? Math.sin(sway * 0.45) * 0.22 : 0) - spin) * damp * 0.4; }
  if (!look && p > 0.5) drag -= drag * damp * 0.2;
  if (!look && focus) { focus = null; document.dispatchEvent(new CustomEvent('vapus:part', { detail: null })); }
  let d = phone ? g('pd') : g('d'), yaw = g('yaw') + drag + spin, sx = phone ? g('px') : g('x'), sy = phone ? g('py') : 0;
  v3.set(mix(a.at[0], b.at[0], f), mix(a.at[1], b.at[1], f) + (phone ? 0.09 * Math.max(0, 1 - p) : 0), 0);
  if (focus) { v3.copy(focus.c); d = Math.max(phone ? 1.5 : 0.8, Math.min(d, focus.r * (phone ? 11 : 9))); }
  now.at.lerp(v3, damp); now.d += (d - now.d) * damp; now.yaw += (yaw - now.yaw) * damp; now.x += (sx - now.x) * damp; now.y += (sy - now.y) * damp;
  now.ache += (g('ache') * (0.25 + api.severity / 13) - now.ache) * damp;
  body.rotation.y = now.yaw; body.updateMatrixWorld();
  const c = v3.copy(now.at).applyMatrix4(body.matrixWorld);
  camera.position.set(c.x, c.y + now.d * 0.03, c.z + now.d); camera.lookAt(c);
  camera.setViewOffset(W, H, -now.x * W, -now.y * H, W, H);
  const throb = reduced ? 1 : 1 + Math.sin(t / 420) * 0.07;
  v3.copy(KNEE).applyMatrix4(body.matrixWorld); U.uAche.value.set(v3.x, v3.y, v3.z, now.ache * throb);
  const wt = (t - wave.t) / 1000; U.uWave.value.set(wt * 0.75, wt < 2.2 && !reduced ? 1 - wt / 2.2 : 0, 0, 0);
  const wish = look ? layerWish : near.layers; let cutting = false;
  for (const [n, L] of Object.entries(layers)) {
    const w = wish[n] ?? OFF, gap = w - L.cut; L.cut = reduced ? w : Math.abs(gap) < 0.01 ? w : L.cut + Math.sign(gap) * Math.min(Math.abs(gap), dt * (look ? 2.7 : i <= 2 && p > 1 && p < 2.2 ? 0.5 : 1.7));
    // near the knee the wipe would be over before anyone sees it, so it starts just above the picture
    if (!look && Math.abs(gap) > 0.01 && i <= 2 && p > 1 && p < 2.2) { if (w === OFF) { if (L.cut < 0.2) L.cut = 0.2; if (L.cut > 0.8) L.cut = OFF; } else { if (L.cut > 0.8) L.cut = 0.8; if (L.cut < 0.2) L.cut = ON; } }
    L.plane.constant = -L.cut; cutting = cutting || L.cut !== w; for (const m of L.meshes) m.visible = L.cut < 1.9;
  }
  renderer.render(scene, camera);
  if (tagPart) placeTag();
  const settled = Math.abs(d - now.d) + Math.abs(yaw - now.yaw) + Math.abs(sx - now.x) + Math.abs(sy - now.y) < 0.002 && !cutting && wt > 2.3;
  if (!(settled && (p >= 2.9 || reduced)) || dragging) raf = requestAnimationFrame(frame); else last = 0;
}
function kick() { if (!raf && api.ready) raf = requestAnimationFrame(frame); }

function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (w !== W || Math.abs(h - H) > 1) { W = w; H = h; phone = w < 860; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
  measure(); kick();
}

// ── turning the body, and naming what is touched ──
let dragging = false, px = 0, moved = 0, tagPart = null, hoverAt = 0;
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
const nice = (n) => { const side = /\.r([ _]\d+)?$/i.test(n) ? 'Right ' : /\.l([ _]\d+)?$/i.test(n) ? 'Left ' : ''; const s = n.replace(/[ _]\d+$/, '').replace(/\.[lr]$/i, '').replace(/_/g, ' '); return side ? side + s.charAt(0).toLowerCase() + s.slice(1) : s; };
function hit(e) {
  const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const ms = Object.values(layers).flatMap((L) => (L.cut < 1 ? L.meshes : []));
  const h = ray.intersectObjects(ms, false)[0]; if (!h) return null;
  return { ...h.object.userData.parts.find((q) => h.faceIndex < q.end), p: body.worldToLocal(h.point.clone()) };
}
function placeTag() { v3.copy(tagPart.p).applyMatrix4(body.matrixWorld).project(camera); const b = tag.firstElementChild, x = ((v3.x + 1) / 2) * W; b.style.left = Math.max(12 - x, Math.min(18, W - 12 - x - b.offsetWidth)) + 'px'; tag.style.transform = `translate(${((v3.x + 1) / 2) * W}px,${((1 - v3.y) / 2) * H}px)`; }
function show(part) { tagPart = part; tag.hidden = !part; if (part) { tag.firstElementChild.textContent = nice(part.name); placeTag(); } }
const atLook = () => where() > 4.5;
wrap.addEventListener('pointerdown', (e) => { if (e.target.closest('a,button,input,label,.card,select') || !api.ready) return; dragging = true; px = e.clientX; moved = 0; });
addEventListener('pointermove', (e) => {
  if (dragging) { const dx = e.clientX - px; px = e.clientX; moved += Math.abs(dx); drag += dx * 0.008; kick(); return; }
  if (e.pointerType === 'mouse' && api.ready && atLook() && performance.now() - hoverAt > 60) { hoverAt = performance.now(); if (e.target.closest && e.target.closest('.card,a,button')) return; if (!focus) show(hit(e)); }
}, { passive: true });
const stop = (e) => { if (!dragging) return; dragging = false; if (e.type === 'pointerup' && moved < 6 && atLook()) { const q = hit(e); show(q); focus = q; document.dispatchEvent(new CustomEvent('vapus:part', { detail: q && nice(q.name) })); } kick(); };
addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
addEventListener('scroll', () => { if (api.ready) { if (tagPart && !atLook()) show(null); kick(); } }, { passive: true });
document.addEventListener('visibilitychange', () => kick());

async function boot() {
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); } catch { return; }   // the still picture stays
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6)); renderer.localClippingEnabled = true; renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fc4cc, 1.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(-0.8, 1.3, 1.4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fd0f0, 1.4); rim.position.set(1.4, 0.6, -1); scene.add(rim);
  body = new THREE.Group(); scene.add(body);
  try { await Promise.all(BASE.map((n) => load(n))); } catch { return; }
  api.ready = true; size(); wrap.classList.add('live'); kick();
  setTimeout(() => load('skeletal', 'lod1').catch(() => {}), 1500);        // finer bones, for the close-up of the knee
  const ro = new ResizeObserver(size); ro.observe(wrap); document.querySelectorAll('.stage .copy').forEach((c) => ro.observe(c)); addEventListener('resize', size);
  new IntersectionObserver((es) => { seen = es[0].isIntersecting; if (seen) kick(); }).observe(canvas);
  if (location.hash === '#pose') Object.assign(api, { THREE, renderer, scene, camera, body, layers, U });
}
const saveData = navigator.connection && navigator.connection.saveData;
if (canvas && !saveData) (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => boot(), { timeout: 1200 });
