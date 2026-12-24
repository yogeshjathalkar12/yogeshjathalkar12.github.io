// The city behind the whole Coral page: one seafront street, one camera move driven by the scroll, and the Coral mark growing out of the junction.
// Everything is drawn from code. 1 unit = 1 metre. x to the right, z towards the sea and the viewer.
import * as THREE from './three/three.module.min.js';
import { BRANCHES } from './mark.js';

const { sin, cos, tan, PI, min, max, abs, floor, exp, hypot, round } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, rnd = seeded(4711);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);

// ── collects coloured solids into one mesh ──
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(g, color, m) {
    if (m) g.applyMatrix4(m); const f = g.index ? g.toNonIndexed() : g, k = new THREE.Color(color), a = f.attributes.position.array, b = f.attributes.normal.array;
    for (let i = 0; i < a.length; i++) { this.p.push(a[i]); this.n.push(b[i]); } for (let i = 0; i < a.length / 3; i++) this.c.push(k.r, k.g, k.b); return this;
  }
  at(x, y, z, o = {}) { return new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), V3(o.sx || 1, o.sy || 1, o.sz || 1)); }
  box(w, h, d, x, y, z, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, this.at(x, y, z, o)); }
  cyl(r0, r1, h, x, y, z, color, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.seg || 14), color, this.at(x, y, z, o)); }
  ball(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 14, o.rows || 10, 0, PI * 2, 0, o.half ? PI / 2 : PI), color, this.at(x, y, z, o)); }
  pill(r, h, x, y, z, color, o = {}) { return this.add(new THREE.CapsuleGeometry(r, h, 5, 12), color, this.at(x, y, z, o)); }
  bar(a, b, t, color, seg = 8) { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), len = d.length(); return this.add(new THREE.CylinderGeometry(t / 2, t / 2, len, seg), color, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V3(1, 1, 1))); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}

const C = { road: '#8fa3b0', walk: '#c6d4da', kerb: '#aebfc7', white: '#ffffff', ink: '#1c2a3a', slate: '#4a5c6d', steel: '#93a5b2', teal: '#0891b2', deep: '#0e5f78', leaf: '#6fa894', leaf2: '#5b9584', bark: '#8b7866', sand: '#e7dcc8', stone: '#e3d6bf', stone2: '#cfbfa3', yellow: '#f2b632', red: '#cf4a3c', black: '#26313c', skin: '#a9744f', hair: '#2a2320' };
const WALLS = ['#f4efe4', '#ecdfca', '#dde8eb', '#cbdfe3', '#eed8ca', '#e6ebee', '#f0e6d2', '#d8e2d8'];
const HOLE = [-16, 3.3], HEAP = [-29.5, -7.3], DRAIN = [-44, 3.4], RAIL = [17, 11.6], TALL = 43;              // where things are on the street; TALL: height of the grown coral

// ── the shots; every number is blended while the page scrolls ──
// t: point looked at, az/el: from where, v: metres of height in view, w: metres of width that must fit, ox/oy: where the point sits on the screen
const BASE = { tx: 0, ty: 0, tz: 0, az: 0, el: 16, v: 60, w: 0, fov: 26, ox: 0, oy: 0, grow: 0, pins: 0, mark: 0, ask: 1, rover: 0, arc: 0, fade: 1, scan: 0, sx: 0, sz: -10, sr: 60 };
export const SHOTS = {
  hero: { tx: 13, ty: 17, tz: -10, az: -13, el: 10, v: 72, w: 128, ox: 0.215, oy: -0.02, grow: 1, pins: 100, arc: 1, sr: 75, m: { tx: 3, ty: 18, v: 92, w: 52, oy: -0.2 } },
  see: { tx: -16.4, ty: 1.15, tz: 2.6, az: 24, el: 13, v: 5.6, w: 10.4, ox: 0.2, oy: 0.02, sr: 18, sx: -16, sz: 2, m: { tx: -16, v: 8, w: 4.6, oy: 0.18 } },
  mark: { tx: -16.1, ty: 0.3, tz: 3.2, az: 12, el: 37, v: 4.7, w: 9, ox: 0.2, mark: 1, sr: 18, sx: -16, sz: 2, m: { v: 7, w: 5, oy: 0.18 } },
  garbage: { tx: -29.6, ty: 1.5, tz: -7, az: -16, el: 12, v: 8.4, ox: -0.22, oy: 0.02, sr: 20, sx: -30, sz: -4, m: { v: 13, w: 8.5, oy: 0.2 } },
  drain: { tx: -44, ty: 0.6, tz: 3.2, az: 26, el: 24, v: 7.4, ox: 0.22, oy: 0.02, sr: 20, sx: -44, sz: 0, m: { v: 11, w: 7, oy: 0.2 } },
  broken: { tx: 17, ty: 0.7, tz: 11.2, az: -20, el: 26, v: 9, ox: -0.2, oy: 0.06, sr: 22, sx: 17, sz: 6, m: { v: 12, w: 8, oy: 0.2 } },
  jam: { tx: 31, ty: 1.2, tz: 0, az: 32, el: 27, v: 17, ox: 0.22, oy: 0.02, sr: 34, sx: 30, sz: 0, m: { v: 26, w: 15, oy: 0.2 } },
  one: { tx: -3, ty: 6, tz: -3, az: -8, el: 33, v: 46, w: 78, ox: 0.18, oy: 0, pins: 1, sr: 60, m: { v: 62, w: 40, oy: 0.17 } },
  many: { tx: 0, ty: 17, tz: -4, az: 12, el: 21, v: 64, w: 104, ox: 0.2, oy: -0.02, pins: 100, grow: 1, sr: 65, m: { v: 74, w: 46, oy: 0.2 } },
  brief: { tx: 33, ty: 12, tz: -20, az: 27, el: 10, v: 42, w: 78, ox: 0.2, oy: 0, grow: 1, pins: 100, arc: 1, sr: 55, sx: 26, sz: -15, m: { tx: 34, v: 46, w: 40, oy: 0.18 } },
  rover: { tx: -13.9, ty: 1.2, tz: 3.1, az: -26, el: 15, v: 6.6, w: 12.6, ox: -0.25, oy: 0.02, rover: 1, scan: 1, ask: 0, sr: 18, sx: -14, sz: 2, m: { tx: -14.1, v: 9, w: 6.2, oy: 0.18 } },
  shop: { tx: -51, ty: 2.6, tz: -8, az: 20, el: 8, v: 10.4, w: 19, ox: 0.2, oy: 0, sr: 24, sx: -51, sz: -6, m: { v: 15, w: 9.6, oy: 0.18 } },
  roof: { tx: -24, ty: 14.2, tz: -17, az: -32, el: 24, v: 15, w: 27, ox: -0.2, oy: 0.01, sr: 34, sx: -24, sz: -16, m: { v: 24, w: 15, oy: 0.18 } },
  report: { tx: -4, ty: 8, tz: -6, az: -30, el: 24, v: 60, ox: -0.12, fade: 0.55, pins: 100, grow: 1, m: { v: 74, w: 40, oy: 0 } },
  end: { tx: 0, ty: 20, tz: -8, az: 9, el: 8, v: 76, w: 100, ox: 0, oy: -0.19, grow: 1, pins: 150, arc: 1, sr: 75, m: { v: 100, w: 56, oy: -0.17 } },
};
for (const s of Object.values(SHOTS)) { const m = s.m; delete s.m; Object.assign(s, { ...BASE, ...s }); s.m = { ox: 0, oy: 0.18, ...m }; }

export function startCity(canvas, opt) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  let ratio = min(devicePixelRatio || 1, 1.6);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 1400); scene.fog = new THREE.Fog('#f0f7f9', 60, 300);
  const U = { uTime: { value: 0 }, uNight: { value: 0 }, uGrow: { value: 0 } };

  // ── materials ──
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const walls = new THREE.MeshLambertMaterial({ vertexColors: true });                       // houses: the windows are painted by the shader
  walls.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position; wn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn; uniform float uNight; float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }')
      .replace('#include <opaque_fragment>', `if (abs(wn.y) < 0.5 && wp.y > 3.4) { vec2 q = vec2(abs(wn.z) > 0.5 ? wp.x : wp.z + 1.3, wp.y - 0.2) / vec2(2.6, 3.2), f = fract(q), aa = fwidth(q) * 0.8 + 0.001;
        vec2 e = smoothstep(vec2(0.24, 0.3) - aa, vec2(0.24, 0.3) + aa, f) * (1.0 - smoothstep(vec2(0.76, 0.8) - aa, vec2(0.76, 0.8) + aa, f)); float w = e.x * e.y * clamp(1.6 - max(aa.x, aa.y) * 3.0, 0.0, 1.0), r = h21(floor(q) + floor(wp.z * 0.02));
        vec3 day = outgoingLight * mix(vec3(0.42, 0.56, 0.64), vec3(0.6, 0.72, 0.78), r), lit = r > 0.52 ? mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.88, 0.62), fract(r * 7.0)) * 0.95 : vec3(0.05, 0.09, 0.15); outgoingLight = mix(outgoingLight, mix(day, lit, uNight), w); }
        #include <opaque_fragment>`); };
  const put = (kit, mat = solid, cast = true, parent = scene) => { const m = new THREE.Mesh(kit.geo(), mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
  const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

  // ── light ──
  const sky = new THREE.HemisphereLight('#ffffff', '#c6dbe2', 2.3), sun = new THREE.DirectionalLight('#fff1da', 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { near: 5, far: 420 });
  const glow = new THREE.PointLight('#22d3ee', 0, 90, 1.3), lampA = new THREE.PointLight('#ffc877', 0, 40, 1.4); glow.position.set(0, 16, 8); scene.add(sky, sun, sun.target, glow, lampA);

  // ── ground, with a real hole in the road ──
  const rim = (t, k = 1) => { const r = (1 + 0.13 * sin(t * 3 + 1) + 0.09 * sin(t * 5 + 2.2) + 0.05 * sin(t * 11)) * k; return [HOLE[0] + cos(t) * 1.45 * r, HOLE[1] + sin(t) * 0.95 * r]; };
  const holed = (x0, z0, x1, z1, y, color, mat = solid) => { const s = new THREE.Shape([[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]].map((p) => new THREE.Vector2(...p))), h = new THREE.Path(); for (let i = 0; i <= 40; i++) { const [x, z] = rim(i / 40 * PI * 2); h[i ? 'lineTo' : 'moveTo'](x, -z); } s.holes.push(h); const m = put(new Kit().add(new THREE.ShapeGeometry(s).rotateX(-PI / 2), color, new THREE.Matrix4().makeTranslation(0, y, 0)), mat, false); return m; };
  holed(-900, -900, 900, 13, -0.02, '#c3d2d8'); holed(-900, -6, 900, 6, 0, C.road);
  const pit = new Kit(); { const N = 40, rings = [[1, 0], [0.93, -0.16], [0.7, -0.3], [0.32, -0.38], [0.001, -0.4]], g = new THREE.BufferGeometry(), p = [], ix = []; rings.forEach(([k, y]) => { for (let i = 0; i <= N; i++) { const [x, z] = rim(i / N * PI * 2, k); p.push(HOLE[0] + (x - HOLE[0]) * 1, y, z); } }); for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); pit.add(g, '#6d5d50'); const q = seeded(77);
    for (let i = 0; i < 64; i++) { const t = q() * 6.28, k = 0.94 + q() * 0.55, [x, z] = rim(t, k), s = 0.05 + q() * q() * 0.2; pit.add(new THREE.DodecahedronGeometry(s), q() < 0.5 ? '#6f818d' : '#8d8074', pit.at(x, k < 1 ? -0.1 : s * 0.3, z, { rx: q() * 3, ry: q() * 3, sy: 0.7 })); } }
  put(pit);
  { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const [x, z] = rim(i / 40 * PI * 2, 0.8); s[i ? 'lineTo' : 'moveTo'](x, -z); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ color: '#5f8a94', transparent: true, opacity: 0.82 })); m.position.y = -0.2; m.receiveShadow = true; scene.add(m); }
  const ground = new Kit(), XS = [-192, -128, -64, 64, 128, 192];
  for (const x of [0, ...XS]) ground.box(10, 0.03, 500, x, -0.012, -256, C.road);
  for (let z = -54; z > -420; z -= 54) ground.box(1200, 0.03, 9, 0, -0.008, z, C.road);
  for (let x = -300; x < 300; x += 7) if (abs(x) > 9) ground.box(2.6, 0.012, 0.16, x, 0.008, 0, '#dfe8ec');
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) ground.box(3.4, 0.012, 0.6, s * 8.6, 0.009, -5.1 + i * 1.45, '#eef4f6'); for (let i = 0; i < 7; i++) ground.box(0.7, 0.012, 3, -4 + i * 1.33, 0.009, -8.4, '#eef4f6');
  // the ground the houses stand on
  const cols = [-224, -160, -96, -32, 32, 96, 160, 224];
  for (const x of cols) for (let r = 0; r < 7; r++) { const top = r ? -54 * r - 4.5 : -6, bot = -54 * (r + 1) + 4.5; ground.box(54, 0.2, top - bot, x, 0.08, (top + bot) / 2, C.walk); }
  // the promenade and the sea wall
  ground.box(1200, 0.2, 6.6, 0, 0.08, 9.4, '#cfdadf').box(1200, 3, 0.8, 0, -1.3, 12.9, C.kerb); for (let x = -240; x < 240; x += 4) ground.box(0.05, 0.012, 6.4, x, 0.19, 9.4, '#b6c5cc');
  ground.cyl(3.1, 3.3, 0.36, 0, 0.18, 0, '#f3f7f8', { seg: 40 }).cyl(2.7, 2.7, 0.1, 0, 0.38, 0, '#b7cdbf', { seg: 40 });
  put(ground, solid, false);
  const wall = new Kit(); for (let x = -240; x < 240; x += 2.4) { if (x > RAIL[0] - 3.4 && x < RAIL[0] + 3.4) continue; wall.cyl(0.11, 0.13, 1, x, 0.68, 12.5, C.white, { seg: 8 }); for (const y of [0.62, 1.1]) if (!(x > RAIL[0] - 5.8 && x < RAIL[0])) wall.bar([x, y, 12.5], [x + 2.4, y, 12.5], 0.08, C.white, 6); }
  // the broken stretch of railing
  wall.cyl(0.11, 0.13, 1, 13.5, 0.62, 12.2, C.white, { seg: 8, rx: -0.7 }).cyl(0.11, 0.13, 0.35, 15.9, 0.34, 12.5, C.white, { seg: 8 }).cyl(0.11, 0.13, 1, 18.3, 0.3, 11.5, C.white, { seg: 8, rx: 1.45, rz: 0.4 }).cyl(0.11, 0.13, 1, 20.4, 0.66, 12.5, C.white, { seg: 8 });
  wall.bar([11.9, 1.1, 12.5], [14.2, 0.35, 11.5], 0.08, C.white).bar([11.9, 0.62, 12.5], [15.6, 0.24, 12.1], 0.08, C.white).bar([20.4, 1.1, 12.5], [17.6, 0.26, 10.6], 0.08, C.white).bar([20.4, 0.62, 12.5], [18.2, 0.24, 12.7], 0.08, C.white).bar([14.4, 0.24, 10.3], [16.9, 0.25, 11], 0.08, '#b98a62');
  { const q = seeded(31); for (let i = 0; i < 34; i++) { const s = 0.08 + q() * 0.22; wall.add(new THREE.DodecahedronGeometry(s), q() < 0.6 ? '#c3ccd0' : '#a98f78', wall.at(14 + q() * 6, 0.2 + s * 0.4, 10.6 + q() * 2, { rx: q() * 3, ry: q() * 3 })); } for (let i = 0; i < 5; i++) wall.box(1 + q(), 0.09, 0.8 + q() * 0.5, 15 + i * 1.05, 0.27 + q() * 0.1, 11.3 + q() * 0.8, '#d3dcdf', { ry: q() * 2, rx: 0.12 + q() * 0.2, rz: q() * 0.2 }); }
  put(wall);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2000, 1200).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ color: '#c4e3ea' })); sea.position.set(0, -1.9, 613); sea.receiveShadow = true;
  sea.material.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 wp; uniform float uTime;').replace('#include <opaque_fragment>', `float w = sin(wp.y * 1.1 + sin(wp.x * 0.21 + uTime * 0.5) * 1.7 - uTime * 0.8) * sin(wp.x * 0.33 + wp.y * 0.15 + uTime * 0.3); float aw = clamp(1.3 - fwidth(wp.y) * 1.6, 0.0, 1.0); outgoingLight += vec3(0.09) * smoothstep(0.62, 0.95, w) * aw; outgoingLight += vec3(0.12) * smoothstep(1.6, 0.0, wp.y - 13.3 + 0.5 * sin(wp.x * 0.7 + uTime)) ;\n#include <opaque_fragment>`); }; scene.add(sea);

  // ── houses ──
  const houses = new Kit(), bits = new Kit(), lampsAt = [];
  function house(x, z, w, d, n, color, near) {
    const h = 3.4 + n * 3.2; houses.box(w, h, d, x, h / 2 + 0.15, z, color); const f = z + d / 2;
    bits.box(w + 0.3, 0.35, d + 0.3, x, h + 0.2, z, C.white).box(w - 0.5, 0.36, d - 0.5, x, h + 0.24, z, '#cfdade');
    if (rnd() < 0.8) bits.box(2.6, 2.4, 3, x - w * 0.22, h + 1.5, z - d * 0.18, color); if (rnd() < 0.75) bits.cyl(0.85, 0.85, 1.7, x + w * 0.25, h + 1.9, z - d * 0.1, C.black).box(2, 0.7, 2, x + w * 0.25, h + 0.6, z - d * 0.1, C.steel);
    if (!near) return;
    for (let i = 1; i <= n; i++) { const y = 0.35 + 0.2 + i * 3.2; for (let k = 0; k < floor(w / 5.2); k++) { const bx = x - w / 2 + 2.6 + k * 5.2 + (w % 5.2) / 2 - 0; if (rnd() < 0.28) continue; bits.box(2.5, 0.14, 1.1, bx, y, f + 0.5, C.white).box(2.5, 0.75, 0.07, bx, y + 0.42, f + 1.02, rnd() < 0.5 ? '#ffffff' : '#a9c4cc').box(0.07, 0.75, 1, bx - 1.22, y + 0.42, f + 0.52, '#ffffff').box(0.07, 0.75, 1, bx + 1.22, y + 0.42, f + 0.52, '#ffffff'); if (rnd() < 0.4) for (let q = 0; q < 4; q++) bits.box(0.42, 0.6, 0.04, bx - 0.8 + q * 0.5, y + 1.15, f + 0.9, [C.teal, '#e9b9a3', '#f4d58d', '#ffffff'][floor(rnd() * 4)]); } if (rnd() < 0.7) bits.box(0.8, 0.5, 0.45, x + w * (rnd() - 0.5) * 0.8, y + 0.5, f + 0.25, '#eef2f3'); }
    // shops on the ground floor
    const s = max(2, round(w / 4)); for (let i = 0; i < s; i++) { const sx = x - w / 2 + (i + 0.5) * w / s, sw = w / s - 0.5, open = rnd() < 0.6; bits.box(sw, 2.5, 0.12, sx, 1.45, f + 0.05, open ? '#51636f' : '#b9c7cd').box(sw + 0.1, 0.55, 0.16, sx, 3.05, f + 0.1, ['#0891b2', '#e9b44c', '#d98268', '#5b9584', '#eef4f5'][floor(rnd() * 5)]); if (open) bits.box(sw + 0.1, 0.07, 1.5, sx, 2.62, f + 0.8, rnd() < 0.5 ? '#f7faf9' : '#d5e7ea', { rx: 0.3 }); }
  }
  house(-11.6, -16.2, 11, 13, 6, WALLS[4], 1); house(-37.2, -16.2, 10.6, 13, 5, WALLS[3], 1);
  { // the house with the roof garden
    const x = -24.2, h = 13; houses.box(12.6, h, 13, x, h / 2 + 0.15, -16.2, WALLS[0]); bits.box(13, 0.5, 0.3, x, h + 0.4, -9.8, C.white).box(13, 0.5, 0.3, x, h + 0.4, -22.6, C.white).box(0.3, 0.5, 13, x - 6.3, h + 0.4, -16.2, C.white).box(0.3, 0.5, 13, x + 6.3, h + 0.4, -16.2, C.white).box(12.2, 0.2, 12.6, x, h + 0.15, -16.2, '#e9d9c4');
    for (let i = 0; i < 3; i++) { const y = 0.55 + (i + 1) * 3.2; for (const k of [-3.6, 0.4, 4]) bits.box(2.6, 0.14, 1.1, x + k, y, -9.2, C.white).box(2.6, 0.75, 0.07, x + k, y + 0.42, -8.7, '#ffffff'); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { bits.box(1.9, 0.08, 1.35, x - 3.9 + i * 2.05, h + 1.25 + 0, -13.6 - j * 2.5, '#1f4e6b', { rx: 0.42 }).box(0.06, 0.9, 0.06, x - 3.9 + i * 2.05, h + 0.75, -14.05 - j * 2.5, C.steel).box(1.92, 0.02, 0.05, x - 3.9 + i * 2.05, h + 1.3, -13.6 - j * 2.5, '#7fb8cf', { rx: 0.42 }); }
    bits.cyl(1.1, 1.1, 2, x + 4.1, h + 1.95, -19.8, C.black, { seg: 20 }).box(2.6, 0.7, 2.6, x + 4.1, h + 0.6, -19.8, C.steel).bar([x + 5.3, h + 2.4, -19.8], [x + 6.1, h + 2.4, -19.8], 0.14, C.teal).bar([x + 6.1, h + 2.4, -19.8], [x + 6.1, h + 0.3, -19.8], 0.14, C.teal);
    for (let i = 0; i < 4; i++) { bits.box(1.1, 0.45, 0.9, x + 4.6, h + 0.45, -11.2 - i * 1.6, '#c98663'); for (let k = 0; k < 5; k++) bits.ball(0.26 + rnd() * 0.12, x + 4.25 + k * 0.18, h + 0.85 + rnd() * 0.3, -11.4 - i * 1.6 + rnd() * 0.5, k % 2 ? C.leaf : C.leaf2, { seg: 8, rows: 6 }); }
    bits.bar([x - 5.6, h + 0.4, -11], [x - 5.6, h + 2.6, -11], 0.09, C.steel).bar([x - 5.6, h + 0.4, -20.6], [x - 5.6, h + 2.6, -20.6], 0.09, C.steel).bar([x - 5.6, h + 2.45, -11], [x - 5.6, h + 2.45, -20.6], 0.03, C.slate); for (let i = 0; i < 6; i++) bits.box(0.04, 0.95, 1, x - 5.6, h + 1.95, -12.2 - i * 1.4, ['#ffffff', '#0891b2', '#f0c987', '#ffffff', '#e2a08a', '#9fd0db'][i]);
    const s = 3; for (let i = 0; i < s; i++) bits.box(3.6, 2.5, 0.12, x - 4.2 + i * 4.2, 1.45, -9.65, i === 1 ? '#51636f' : '#b9c7cd').box(3.7, 0.55, 0.16, x - 4.2 + i * 4.2, 3.05, -9.6, ['#e9b44c', '#0891b2', '#eef4f5'][i]);
  }
  { // the partner shop
    const x = -51, f = -9.7; houses.box(14.4, 10, 13, x, 5.15, -16.2, WALLS[6]); bits.box(14.8, 0.35, 13.4, x, 10.3, -16.2, C.white); for (const k of [-4.6, 0, 4.6]) bits.box(2.7, 0.14, 1.1, x + k, 4.0, f + 0.5, C.white).box(2.7, 0.75, 0.07, x + k, 4.4, f + 1.0, '#ffffff').box(2.7, 0.14, 1.1, x + k, 7.2, f + 0.5, C.white).box(2.7, 0.75, 0.07, x + k, 7.6, f + 1.0, '#ffffff');
    bits.box(9.6, 2.7, 0.1, x, 1.55, f + 0.06, '#3f525f').box(9.4, 0.06, 0.4, x, 2.0, f + 0.3, '#d9b98d').box(9.4, 0.06, 0.4, x, 1.35, f + 0.3, '#d9b98d'); const q = seeded(12); for (const y of [2.03, 1.38]) for (let i = 0; i < 17; i++) { const bx = x - 4.4 + i * 0.55, c = ['#0891b2', '#e9b44c', '#6fa894', '#f4efe4', '#d98268'][floor(q() * 5)]; if (q() < 0.5) bits.cyl(0.11, 0.13, 0.36 + q() * 0.1, bx, y + 0.2, f + 0.32, c, { seg: 10 }); else bits.box(0.3, 0.3 + q() * 0.12, 0.24, bx, y + 0.17, f + 0.32, c); }
    for (let i = 0; i < 12; i++) bits.box(0.84, 0.06, 1.9, x - 4.62 + i * 0.84, 2.95, f + 1.0, i % 2 ? '#ffffff' : C.teal, { rx: 0.34 }); bits.box(10.2, 0.75, 0.14, x, 3.55, f + 0.12, '#ffffff');
    bits.box(4.4, 1.05, 0.8, x + 2.4, 0.7, f + 2.2, '#e3c9a2').box(4.6, 0.08, 1, x + 2.4, 1.25, f + 2.2, '#ffffff'); for (let i = 0; i < 4; i++) bits.box(0.7, 0.5, 0.6, x - 4 + i * 0.86, 0.42, f + 2.1, '#c79f6d').ball(0.3, x - 4 + i * 0.86, 0.72, f + 2.1, ['#e9b44c', '#6fa894', '#d98268', '#8fbf6f'][i], { sy: 0.6 });
    bits.add(new THREE.TorusGeometry(0.17, 0.035, 6, 16, PI), '#0e5f78', bits.at(x + 1.4, 1.72, f + 2.2)).box(0.42, 0.45, 0.2, x + 1.4, 1.5, f + 2.2, '#f7efe0').cyl(0.13, 0.15, 0.4, x + 3.3, 1.48, f + 2.2, C.teal).cyl(0.13, 0.15, 0.32, x + 3.75, 1.45, f + 2.3, '#6fa894');
  }
  // the rest of the city; behind the seafront the houses only need walls and roofs
  const taken = [[-59, -4, 0], [5, 59, 0]];
  cols.forEach((cx, ci) => { for (let r = 0; r < 7; r++) { if (r === 0 && (cx === 32)) continue; const back = -54 * r; const rows = r === 0 && cx === -32 ? [1] : [0, 1, 2]; for (const q of rows) { let x = cx - 26; const z = (r ? back - 12 : -16) - q * 14; while (x < cx + 22) { const w = 8 + rnd() * 6; if (x + w > cx + 27) break; const far = 1 + r * 0.35, n = round((2.5 + rnd() * 4.5) * (q ? 1.15 : 1) * far * (rnd() < 0.09 && (r || q) ? 2.1 : 1)); if (rnd() < 0.94) house(x + w / 2, z, w, 11.5, n, WALLS[floor(rnd() * WALLS.length)], r === 0 && q === 0 && abs(cx) < 170); x += w + 0.7 + rnd() * 1.6; } } } });
  // the municipal building
  { const x = 34, z = -30, f = z + 9; const W = 40; bits.box(54, 0.3, 22, 32, 0.2, -17.5, '#d5dfe0');
    houses.box(1, 1, 1, x, -5, z, C.stone); bits.box(W, 12.4, 18, x, 6.4, z, C.stone).box(W + 1, 0.6, 19, x, 12.8, z, '#f3ead8').box(W + 0.6, 0.35, 18.6, x, 4.9, z, '#f3ead8').box(W + 0.8, 0.9, 18.8, x, 0.6, z, C.stone2);
    const arch = (ax, y, w, h, zf) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, PI); s.lineTo(-w / 2, 0); bits.add(new THREE.ShapeGeometry(s, 12), '#5a6b75', bits.at(ax, y, zf)); const k = w + 0.5, t = new THREE.Shape(); t.moveTo(-k / 2, 0); t.lineTo(k / 2, 0); t.lineTo(k / 2, h - w / 2); t.absarc(0, h - w / 2, k / 2, 0, PI); t.lineTo(-k / 2, 0); bits.add(new THREE.ShapeGeometry(t, 12), '#fbf5e8', bits.at(ax, y, zf - 0.03)); };
    for (let i = 0; i < 9; i++) { const ax = x - 17.2 + i * 4.3; if (abs(ax - x) < 5) continue; arch(ax, 1.4, 2, 3, f + 0.08); arch(ax, 6, 1.9, 3.9, f + 0.08); bits.box(0.45, 11.6, 0.35, ax + 2.15, 6.6, f + 0.1, '#f3ead8'); }
    bits.box(11, 15, 3, x, 7.6, f + 0.6, '#eadfc9').box(11.8, 0.6, 3.8, x, 15.3, f + 0.6, '#f3ead8'); for (const k of [-3.4, 0, 3.4]) { arch(x + k, 1.6, 2.3, 4.2, f + 2.15); arch(x + k, 7.6, 2, 4.6, f + 2.15); } for (let i = 0; i < 6; i++) bits.box(12 + i * 0.7, 0.24, 1 + i * 0.7, x, 1.5 - i * 0.24, f + 2.4 + i * 0.35, '#f3ead8');
    bits.box(8, 5, 8, x, 17.5, z + 5, '#eadfc9').box(8.8, 0.5, 8.8, x, 20.2, z + 5, '#f3ead8'); for (const s of [0, 1]) bits.add(new THREE.CircleGeometry(1.6, 28), '#ffffff', bits.at(x + s * 4.06, 17.6, z + 5 + (1 - s) * 4.06, { ry: s * PI / 2 })); bits.box(0.12, 1.1, 0.05, x, 18.0, z + 9.1, C.ink).box(0.8, 0.12, 0.05, x + 0.35, 17.6, z + 9.1, C.ink);
    bits.cyl(3.3, 3.5, 2, x, 21.4, z + 5, '#eadfc9', { seg: 28 }).ball(3.4, x, 22.4, z + 5, '#7fb2be', { half: true, seg: 28, rows: 14, sy: 1.15 }).cyl(0.35, 0.5, 1.3, x, 26.6, z + 5, '#f3ead8').cyl(0.03, 0.12, 1.6, x, 28, z + 5, C.steel);
    for (const s of [-1, 1]) bits.box(5, 3, 5, x + s * 17.8, 14.4, z + 5.5, '#eadfc9').ball(2.3, x + s * 17.8, 15.9, z + 5.5, '#7fb2be', { half: true, seg: 22, rows: 10 }).cyl(0.02, 0.1, 1.2, x + s * 17.8, 18.7, z + 5.5, C.steel);
    for (let i = 0; i < 26; i++) { const gx = 7 + i * 2; if (abs(gx - x) < 4) continue; bits.box(0.1, 1.3, 0.1, gx, 0.9, -7.2, C.slate).box(2, 0.07, 0.07, gx + 1, 1.35, -7.2, C.slate).box(2, 0.07, 0.07, gx + 1, 0.6, -7.2, C.slate); } bits.box(1, 2.4, 1, x - 4.6, 1.4, -7.2, C.stone).box(1, 2.4, 1, x + 4.6, 1.4, -7.2, C.stone); }
  put(houses, walls); put(bits);

  // ── trees, palms, street lamps ──
  const green = new Kit(), q3 = seeded(99);
  const tree = (x, z, s = 1) => { green.cyl(0.13 * s, 0.2 * s, 2.6 * s, x, 1.3 * s, z, C.bark, { seg: 7 }); for (let i = 0; i < 6; i++) green.add(new THREE.IcosahedronGeometry((0.85 + q3() * 0.5) * s, 1), q3() < 0.5 ? C.leaf : C.leaf2, green.at(x + (q3() - 0.5) * 2 * s, (3.1 + q3() * 1.4) * s, z + (q3() - 0.5) * 2 * s)); };
  const palm = (x, z, h) => { const lean = (q3() - 0.5) * 0.9; let px = x, py = 0.1; for (let i = 0; i < 6; i++) { const nx = x + lean * ((i + 1) / 6) ** 2, ny = (i + 1) * h / 6; green.bar([px, py, z], [nx, ny, z], 0.34 - i * 0.03, C.bark, 7); px = nx; py = ny; } for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + q3(), g = new THREE.BufferGeometry(), p = [], L = 2.6 + q3() * 0.6; for (let k = 0; k < 5; k++) { const e = (j) => { const u = j / 5; return [px + cos(a) * L * u, py + 0.55 * sin(u * 2.4) - 1.5 * u * u, z + sin(a) * L * u, 0.34 * sin(PI * min(1, u * 0.86 + 0.14))]; }, A = e(k), B = e(k + 1), nx = -sin(a), nz = cos(a); for (const s of [-1, 1]) { const a1 = [A[0] + nx * A[3] * s, A[1] - 0.14, A[2] + nz * A[3] * s], b1 = [B[0] + nx * B[3] * s, B[1] - 0.14, B[2] + nz * B[3] * s], a0 = A.slice(0, 3), b0 = B.slice(0, 3); const tri = s > 0 ? [a0, a1, b0, a1, b1, b0] : [a0, b0, a1, a1, b0, b1]; tri.forEach((t) => p.push(...t)); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); green.add(g, i % 2 ? C.leaf : C.leaf2); } };
  for (let x = -230; x < 230; x += 13) if (abs(x - RAIL[0]) > 6 && abs(x) > 6 && abs(x + 44) > 5 && abs(x + 27) > 11 && abs(x + 16) > 6) palm(x + q3() * 2, 9.4, 6 + q3() * 2.2);
  for (const x of cols) for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) if (q3() < 0.6 && !(r === 0)) tree(x - 24 + i * 9.4, -54 * r - 5.6, 1 + q3() * 0.4);
  for (const x of [8.5, 13, 48, 53, 57]) tree(x, -11.5, 1.35); for (const x of [-6.5, -31.6, -57.8]) tree(x, -7.4, 1); for (const x of [-70, -84, -101, -115, 74, 88, 101, 117]) tree(x, -7.4, 1.1);
  put(green);
  const posts = new Kit(), bulbs = new Kit(); for (let x = -186; x <= 190; x += 16) { const z = -6.7; if (abs(x) < 5) continue; posts.cyl(0.07, 0.12, 6.4, x, 3.3, z, C.slate, { seg: 8 }).bar([x, 6.4, z], [x, 6.8, z + 1.8], 0.09, C.slate).box(0.3, 0.12, 0.8, x, 6.82, z + 2, C.slate); bulbs.box(0.22, 0.05, 0.6, x, 6.74, z + 2, '#fff2cf'); lampsAt.push([x, 6.6, z + 2]); }
  put(posts); const bulbMat = new THREE.MeshBasicMaterial({ color: '#fdf6e3' }); { const m = new THREE.Mesh(bulbs.geo(), bulbMat); m.frustumCulled = false; scene.add(m); }
  // pools of light under the lamps, only at night
  const poolMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; uniform float uNight; void main(){ float a = max(0.0, 1.0 - length(u)); gl_FragColor = vec4(1.0, 0.72, 0.38, a * a * 0.42 * uNight); }' });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-PI / 2), poolMat, lampsAt.length); lampsAt.forEach(([x, , z], i) => pools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.24, z + 1))); pools.frustumCulled = false; scene.add(pools);

  // ── what people see on this street ──
  { const k = new Kit(), q = seeded(5), [hx, hz] = HEAP; // garbage heap and a cow
    for (let i = 0; i < 46; i++) { const a = q() * 6.28, r = q() ** 0.7 * 2.5, y = max(0.1, 1.25 * (1 - r / 2.7)) * (0.6 + q() * 0.5), s = 0.24 + q() * 0.26; k.add(new THREE.IcosahedronGeometry(s, 1), ['#33414c', '#4d6570', '#e9eef0', '#7fa6b1', '#2b3640', '#c9b79c', '#8d9f78'][floor(q() * 7)], k.at(hx + cos(a) * r, 0.2 + y * 0.8, hz + sin(a) * r * 0.55, { sy: 0.8, ry: q() * 3, rz: q() })); }
    for (let i = 0; i < 70; i++) { const a = q() * 6.28, r = 0.6 + q() * 2.9; k.box(0.12 + q() * 0.3, 0.05 + q() * 0.12, 0.1 + q() * 0.22, hx + cos(a) * r, 0.24 + max(0, 1 - r / 2.6) * 1.1, hz + sin(a) * r * 0.62, ['#e9b44c', '#d98268', '#ffffff', '#0891b2', '#8fbf6f', '#c79f6d'][floor(q() * 6)], { ry: q() * 3, rz: q() * 1.4, rx: q() }); }
    const cx = hx + 3.5, cz = hz + 0.7, cow = '#f1e7d8'; k.pill(0.48, 1.15, cx, 1.25, cz, cow, { rz: PI / 2 }).ball(0.3, cx + 0.4, 1.76, cz, cow); for (const [a, b] of [[-0.62, -0.24], [-0.62, 0.24], [0.62, -0.24], [0.62, 0.24]]) k.cyl(0.1, 0.08, 0.85, cx + a, 0.6, cz + b, cow, { seg: 8 }).cyl(0.09, 0.09, 0.12, cx + a, 0.23, cz + b, C.slate, { seg: 8 });
    k.bar([cx - 0.75, 1.45, cz], [cx - 1.35, 0.98, cz], 0.42, cow, 10).pill(0.19, 0.32, cx - 1.52, 0.78, cz, cow, { rz: -0.7 }).ball(0.16, cx - 1.72, 0.6, cz, '#d8b9a6').bar([cx - 1.36, 1.05, cz - 0.12], [cx - 1.42, 1.38, cz - 0.24], 0.06, C.slate).bar([cx - 1.36, 1.05, cz + 0.12], [cx - 1.42, 1.38, cz + 0.24], 0.06, C.slate).bar([cx + 0.98, 1.5, cz], [cx + 1.1, 0.7, cz + 0.05], 0.05, cow).ball(0.08, cx + 1.1, 0.64, cz + 0.05, C.slate).ball(0.2, cx - 0.1, 1.42, cz + 0.36, '#b98a62', { sz: 0.6 });
    for (const [ax, az] of [[-3.1, 0.7], [-3.7, 1.3]]) k.ball(0.13, hx + ax, 0.36, hz + az, C.black, { sx: 1.5 }).ball(0.07, hx + ax + 0.2, 0.46, hz + az, C.black);
    put(k); }
  const spill = []; { const k = new Kit(), [dx, dz] = DRAIN; // the overflowing drain
    k.add(new THREE.TorusGeometry(0.62, 0.09, 8, 32).rotateX(PI / 2), C.slate, k.at(dx, 0.04, dz)).cyl(0.62, 0.62, 0.02, dx, 0.03, dz, '#16202a', { seg: 32 }).cyl(0.6, 0.6, 0.08, dx + 1.25, 0.12, dz + 0.55, '#5b6b77', { seg: 32, rz: 0.12 }); for (let i = -2; i <= 2; i++) k.box(0.9, 0.03, 0.07, dx + 1.25, 0.18, dz + 0.55 + i * 0.2, '#7b8c97', { rz: 0.12 });
    for (let i = 0; i < 3; i++) k.cyl(0.02, 0.2, 0.62, dx - 1.9 + i * 1.9, 0.33, dz - 2, C.red, { seg: 18 }).box(0.5, 0.05, 0.5, dx - 1.9 + i * 1.9, 0.03, dz - 2, C.red).cyl(0.1, 0.13, 0.12, dx - 1.9 + i * 1.9, 0.37, dz - 2, C.white, { seg: 18 }); put(k);
    const s = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const t = i / 60 * PI * 2, r = 1 + 0.16 * sin(t * 3 + 0.4) + 0.1 * sin(t * 7); s[i ? 'lineTo' : 'moveTo'](cos(t) * 2.7 * r - 0.7, sin(t) * 1.75 * r - 0.1); }
    const w = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ color: '#6f7f6d', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); w.position.set(dx, 0.018, dz); w.receiveShadow = true; scene.add(w);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-PI / 2), flat('#e7f1ee', 0.5)); m.position.set(dx, 0.05, dz); scene.add(m); spill.push(m); } }

  // vehicles
  const auto = (k) => { k.box(1.3, 0.55, 2.3, 0, 0.62, -0.1, '#f2b632').box(1.24, 0.12, 2.5, 0, 0.36, 0, C.black).box(1.34, 0.12, 1.9, 0, 1.62, -0.25, C.black).box(1.3, 0.62, 0.08, 0, 1.25, -1.2, C.black).box(1.0, 0.75, 0.06, 0, 1.24, 0.92, '#bfd9e0', { rx: -0.25 }).pill(0.42, 0.25, 0, 0.66, 1.15, '#f2b632', { rz: PI / 2 }).cyl(0.11, 0.11, 0.06, 0, 0.8, 1.6, '#fffbe8', { rx: PI / 2 }); for (const s of [-1, 1]) k.bar([s * 0.6, 0.85, 0.85], [s * 0.6, 1.6, 0.6], 0.06, C.black).bar([s * 0.6, 0.85, -0.3], [s * 0.6, 1.6, -0.3], 0.06, C.black).cyl(0.25, 0.25, 0.14, s * 0.58, 0.25, -0.85, C.ink, { rz: PI / 2 }); k.cyl(0.25, 0.25, 0.14, 0, 0.25, 1.2, C.ink, { rz: PI / 2 }).box(0.9, 0.3, 0.5, 0, 0.95, -0.8, C.slate).pill(0.17, 0.35, 0, 1.12, 0.3, '#a8896a').ball(0.14, 0, 1.45, 0.3, C.skin); };
  const car = (body, roof) => (k) => { k.box(1.7, 0.55, 4.1, 0, 0.62, 0, body).box(1.52, 0.5, 2.2, 0, 1.12, -0.15, '#6d8793').box(1.5, 0.09, 2.0, 0, 1.4, -0.15, roof).box(1.72, 0.14, 0.3, 0, 0.42, 2, C.slate).box(1.72, 0.14, 0.3, 0, 0.42, -2, C.slate); for (const s of [-1, 1]) { k.box(0.3, 0.16, 0.05, s * 0.6, 0.7, 2.06, '#fffbe8').box(0.3, 0.16, 0.05, s * 0.6, 0.7, -2.06, C.red); for (const z of [-1.25, 1.25]) k.cyl(0.32, 0.32, 0.2, s * 0.78, 0.32, z, C.ink, { rz: PI / 2 }); } };
  const bus = (k) => { k.box(2.5, 2.5, 9.5, 0, 1.75, 0, C.red).box(2.54, 0.75, 8.6, 0, 2.1, -0.1, '#7f98a3').box(2.54, 0.1, 9.5, 0, 1.5, 0, '#f6e3b5').box(2.2, 1, 0.06, 0, 2.05, 4.76, '#bfd9e0').box(1.5, 0.3, 0.07, 0, 2.8, 4.76, C.ink).box(2.4, 0.1, 9.3, 0, 3.05, 0, '#f4f0e6'); for (const s of [-1, 1]) for (const z of [-2.9, 3]) k.cyl(0.48, 0.48, 0.3, s * 1.14, 0.48, z, C.ink, { rz: PI / 2 }); for (let i = 0; i < 6; i++) k.box(2.56, 0.8, 0.12, 0, 2.1, -3.8 + i * 1.45, C.red); };
  const scoot = (color) => (k) => { k.pill(0.18, 0.75, 0, 0.62, -0.25, color, { rx: PI / 2 }).box(0.36, 0.65, 0.1, 0, 0.7, 0.45, color, { rx: -0.2 }).box(0.34, 0.08, 0.6, 0, 0.36, 0.15, C.slate).cyl(0.24, 0.24, 0.1, 0, 0.24, 0.72, C.ink, { rz: PI / 2 }).cyl(0.24, 0.24, 0.1, 0, 0.24, -0.66, C.ink, { rz: PI / 2 }).bar([-0.33, 1.08, 0.42], [0.33, 1.08, 0.42], 0.05, C.ink).pill(0.19, 0.42, 0, 1.18, -0.2, '#e7ecee', { rx: 0.12 }).ball(0.17, 0, 1.68, -0.12, C.teal).bar([-0.15, 1.35, -0.1], [-0.28, 1.08, 0.38], 0.09, '#e7ecee').bar([0.15, 1.35, -0.1], [0.28, 1.08, 0.38], 0.09, '#e7ecee').bar([-0.13, 0.85, -0.2], [-0.16, 0.5, 0.25], 0.14, C.slate).bar([0.13, 0.85, -0.2], [0.16, 0.5, 0.25], 0.14, C.slate); };
  const fleet = {}; const kinds = { auto, taxi: car(C.black, C.yellow), white: car('#f3f6f7', '#e4eaec'), teal: car('#4f9fb3', '#5fb0c4'), bus, scootA: scoot('#d98268'), scootB: scoot('#33414c') };
  // [kind, x, z, turned]; the last ones keep moving
  const parked = [['bus', 33, -2.3, 1], ['auto', 26.2, -1.4, 1.1], ['taxi', 26.4, -4.2, 1], ['white', 22, 1.3, 0.92], ['auto', 21.4, -2.2, 1], ['scootA', 23.8, -0.2, 1.1], ['scootB', 29.2, 0.4, 1.2], ['taxi', 28.4, 2.6, -0.9], ['auto', 32.6, 1.4, -1.15], ['white', 36.4, 3.6, -1], ['auto', 33, 4.4, -1], ['scootA', 35, 1.2, -1.2], ['teal', 41.6, -1.4, 1], ['auto', 40.6, 1.5, -0.85], ['taxi', 45, 3.4, -1], ['auto', 41, -4.2, 0.95], ['scootB', 38.6, 0.2, 1], ['white', 47, -3.8, 1], ['scootA', 24.4, 4.4, -1], ['auto', 18, -4.3, 1], ['teal', 51, 0.6, -1.05], ['scootB', 44.4, 0.4, -1]];
  const moving = [['auto', 0], ['taxi', 21], ['scootA', 34], ['white', 52], ['auto', 74], ['taxi', 98], ['scootB', 116], ['teal', 131]];
  const listed = [...parked.map((p) => [p[0], p]), ...moving.map((p) => [p[0], p])], O = new THREE.Object3D(), slots = {};
  for (const [name, make] of Object.entries(kinds)) { const k = new Kit(); make(k); const n = listed.filter((l) => l[0] === name).length, m = new THREE.InstancedMesh(k.geo(), solid, max(1, n)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; fleet[name] = m; slots[name] = 0; scene.add(m); }
  const seat = (name, i, x, z, ry, s = 1) => { O.position.set(x, 0.01, z); O.rotation.set(0, ry, 0); O.scale.setScalar(max(0.0001, s)); O.updateMatrix(); fleet[name].setMatrixAt(i, O.matrix); };
  for (const [n, x, z, t] of parked) seat(n, slots[n]++, x, z, t * PI / 2); const movers = moving.map(([n, x]) => [n, slots[n]++, x]);

  // people
  const person = (k, x, z, turn, shirt, legs, o = {}) => { const t = new Kit(); t.pill(0.1, 0.62, -0.11, 0.44, 0, legs).pill(0.1, 0.62, 0.11, 0.44, 0, legs).box(0.16, 0.08, 0.28, -0.11, 0.04, 0.05, C.ink).box(0.16, 0.08, 0.28, 0.11, 0.04, 0.05, C.ink).pill(0.2, 0.34, 0, 1.12, 0, shirt, { sz: 0.8 }).cyl(0.06, 0.07, 0.12, 0, 1.46, 0, C.skin).ball(0.145, 0, 1.62, 0.01, C.skin, { sy: 1.12 }).ball(0.158, 0, 1.655, -0.025, C.hair, { sy: 1.05 });
    if (o.long) t.pill(0.13, 0.22, 0, 1.45, -0.1, C.hair).cyl(0.2, 0.28, 0.5, 0, 0.75, 0, shirt); if (o.phone) { t.bar([-0.24, 1.33, 0], [-0.24, 1.08, 0.2], 0.1, shirt).bar([-0.24, 1.08, 0.2], [-0.07, 1.3, 0.42], 0.08, C.skin).bar([0.24, 1.33, 0], [0.24, 1.08, 0.2], 0.1, shirt).bar([0.24, 1.08, 0.2], [0.07, 1.3, 0.42], 0.08, C.skin).box(0.17, 0.33, 0.025, 0, 1.38, 0.46, C.ink, { rx: 0.32 }).box(0.145, 0.29, 0.01, 0, 1.383, 0.444, '#7be0f2', { rx: 0.32 }); } else t.bar([-0.25, 1.33, 0], [-0.3, 0.82, 0.06], 0.1, shirt).bar([0.25, 1.33, 0], [0.3, 0.82, 0.06], 0.1, shirt).ball(0.06, -0.3, 0.78, 0.07, C.skin).ball(0.06, 0.3, 0.78, 0.07, C.skin);
    k.add(t.geo(), '#fff', k.at(x, o.y ?? 0, z, { ry: turn })); const n = t.c.length; k.c.splice(k.c.length - n, n, ...t.c); };
  const asker = new Kit(); person(asker, HOLE[0] - 1.35, HOLE[1] - 2.0, 0.55, C.teal, '#3f4f5e', { phone: true }); const askerM = put(asker);
  const folk = new Kit(), g = 0.18; person(folk, -52.6, -6.6, 2.9, '#d98268', '#4a5c6d', { y: g }); person(folk, -48.6, -8.2, -0.2, '#e9b44c', '#33414c', { y: g }); person(folk, -46.5, -6.4, 2.6, '#6fa894', '#33414c', { y: g, long: true }); person(folk, -21, -8, 1.4, '#e7ecee', '#4a5c6d', { y: g }); person(folk, -38, -7.9, -1.4, '#c98663', '#33414c', { y: g, long: true }); person(folk, 13, 8.4, 2.6, '#0891b2', '#4a5c6d', { y: g, phone: true }); person(folk, 24, 8.8, 0.6, '#e9b44c', '#33414c', { y: g }); person(folk, 25, 8.6, -0.7, '#d98268', '#33414c', { y: g, long: true }); person(folk, -8, 9, 0.3, '#6fa894', '#4a5c6d', { y: g }); person(folk, -34, 9.6, 1.6, '#e7ecee', '#33414c', { y: g }); person(folk, -22.4, -15.4, -0.6, '#0891b2', '#4a5c6d', { y: 13.4, long: true }); person(folk, 31, -11, 2.8, '#e7ecee', '#33414c', { y: 0.35 }); person(folk, 36, -12, -2.7, '#4a5c6d', '#33414c', { y: 0.35 }); person(folk, 37, -11.4, 3, '#d98268', '#4a5c6d', { y: 0.35, long: true }); put(folk);

  // ── the AI's mark: corner brackets around the pothole ──
  const markG = new THREE.Group(), markM = new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true }); { const k = new Kit(), a = 2.05, b = 1.5, L = 0.55, t = 0.055; for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.05, 0.75]) k.bar([sx * a, y, sz * b], [sx * (a - L), y, sz * b], t, '#fff').bar([sx * a, y, sz * b], [sx * a, y, sz * (b - L)], t, '#fff'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bar([sx * a, 0.05, sz * b], [sx * a, 0.75, sz * b], t, '#fff'); markG.add(new THREE.Mesh(k.geo(), markM)); const f = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 3).rotateX(-PI / 2), flat('#22d3ee', 0.13)); f.position.y = 0.06; markG.add(f); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 3).rotateX(-PI / 2), flat('#06b6d4', 0.9)); s.position.y = 0.08; markG.add(s); markG.userData = { f, s }; } markG.position.set(HOLE[0], 0, HOLE[1]); scene.add(markG);

  // ── the rover ──
  const rover = new THREE.Group(), wheels = []; { const k = new Kit(); k.box(1.35, 0.42, 0.95, 0, 0.62, 0, '#ffffff').box(1.1, 0.1, 0.8, -0.05, 0.88, 0, '#22495a').box(0.35, 0.3, 0.7, 0.68, 0.6, 0, C.teal).bar([-0.7, 0.4, 0.55], [0.7, 0.4, 0.55], 0.08, C.slate).bar([-0.7, 0.4, -0.55], [0.7, 0.4, -0.55], 0.08, C.slate).cyl(0.05, 0.06, 0.8, 0.35, 1.3, 0, C.slate).cyl(0.13, 0.13, 0.1, -0.45, 1, 0, C.slate).bar([-0.6, 0.9, -0.3], [-0.6, 1.9, -0.3], 0.02, C.slate).ball(0.04, -0.6, 1.92, -0.3, C.red); for (let i = 0; i < 4; i++) k.box(0.01, 0.11, 0.8, -0.45 + i * 0.27, 0.935, 0, '#5fa8c2'); put(k, solid, true, rover);
    const h = new Kit(); h.box(0.34, 0.24, 0.5, 0, 0, 0, '#ffffff').cyl(0.075, 0.075, 0.06, 0.19, 0, 0.13, '#0b2630', { rz: PI / 2, seg: 18 }).cyl(0.075, 0.075, 0.06, 0.19, 0, -0.13, '#0b2630', { rz: PI / 2, seg: 18 }).cyl(0.035, 0.035, 0.07, 0.195, 0.01, 0.13, '#67e8f9', { rz: PI / 2 }).cyl(0.035, 0.035, 0.07, 0.195, 0.01, -0.13, '#67e8f9', { rz: PI / 2 }); rover.head = new THREE.Group(); put(h, solid, true, rover.head); rover.head.position.set(0.35, 1.78, 0); rover.add(rover.head);
    const w = new Kit(); w.cyl(0.25, 0.25, 0.2, 0, 0, 0, C.ink, { rx: PI / 2, seg: 20 }).cyl(0.12, 0.12, 0.22, 0, 0, 0, '#ffffff', { rx: PI / 2, seg: 12 }); for (let i = 0; i < 10; i++) w.box(0.06, 0.05, 0.21, cos(i * 0.628) * 0.25, sin(i * 0.628) * 0.25, 0, C.slate, { rz: i * 0.628 }); for (const x of [-0.68, 0, 0.68]) for (const z of [-0.62, 0.62]) { const m = put(w, solid, true, rover); m.position.set(x, 0.26, z); wheels.push(m); } } scene.add(rover);
  const beam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float e; varying float a; void main(){ a = e; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float a; uniform float uA; void main(){ gl_FragColor = vec4(0.03, 0.71, 0.83, uA * mix(0.5, 0.1, a)); }' })); beam.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); beam.geometry.setAttribute('e', new THREE.BufferAttribute(new Float32Array([0, 1, 1]), 1)); beam.frustumCulled = false; scene.add(beam);

  // ── the coral: the logo's own branches, as round tubes that grow from the root ──
  const bend = (x, y) => TALL * 0.11 * sin(x * 4.4 + 1.1) * cos(y * 3.2 - 0.5) * clamp(y * 3), polyps = []; let coral;
  { const p = [], n = [], c = [], a = [], ix = [], SEG = 12, q = seeded(8); const roots = BRANCHES.map((b) => b[0]);
    BRANCHES.forEach((b) => { const late = 0; const pts = b.map(([x, y, r, d]) => ({ v: V3(x * TALL, y * TALL - 0.6, bend(x, y)), r: r * TALL * (d < 0.02 ? 1.05 : 1), g: min(1, max(d, y * 0.8)) }));
      const rings = []; pts.forEach((t, i) => { const A = pts[max(0, i - 1)].v, B = pts[min(pts.length - 1, i + 1)].v, dir = B.clone().sub(A).normalize(); rings.push({ v: t.v, r: t.r, g: t.g, dir, up: 0 }); }); const e = rings.at(-1); for (let k = 1; k <= 5; k++) { const w = k / 5 * PI / 2; rings.push({ v: e.v.clone().addScaledVector(e.dir, e.r * sin(w)), r: e.r * cos(w) + 0.001, g: e.g, dir: e.dir, up: w }); }
      rings.forEach((t, i) => { const side = V3(0, 0, 1).cross(t.dir).normalize(), o = t.dir.clone().cross(side).normalize(), base = p.length / 3; for (let k = 0; k < SEG; k++) { const w = k / SEG * PI * 2, m = side.clone().multiplyScalar(cos(w)).addScaledVector(o, sin(w)); p.push(t.v.x + m.x * t.r, t.v.y + m.y * t.r, t.v.z + m.z * t.r); const u = m.multiplyScalar(cos(t.up)).addScaledVector(t.dir, sin(t.up)); n.push(u.x, u.y, u.z); c.push(t.v.x, t.v.y, t.v.z); a.push(t.g); if (i) { const k1 = (k + 1) % SEG, z = base - SEG; ix.push(z + k, z + k1, base + k, z + k1, base + k1, base + k); } } });
      for (let i = 0; i < rings.length * 0.62; i++) { const t = rings[floor(q() * (rings.length - 4)) + 1], w = (q() - 0.5) * 2.6 + PI / 2, side = V3(0, 0, 1).cross(t.dir).normalize(), o = t.dir.clone().cross(side).normalize(), m = side.multiplyScalar(cos(w)).addScaledVector(o, sin(w)); if (t.g > 0.12) polyps.push({ v: t.v.clone().addScaledVector(m, t.r * 0.98), g: t.g, s: 0.18 + q() * 0.16 }); } });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('center', new THREE.Float32BufferAttribute(c, 3)); G.setAttribute('g', new THREE.Float32BufferAttribute(a, 1)); G.setIndex(ix);
    const grow = (s) => { s.uniforms.uGrow = U.uGrow; s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 center; attribute float g; uniform float uGrow; varying float vg;').replace('#include <begin_vertex>', 'float k = smoothstep(0.0, 0.16, uGrow * 1.18 - g); vec3 transformed = center + (position - center) * k; vg = g;'); };
    const mat = new THREE.MeshPhongMaterial({ color: '#ffffff', specular: '#2b5563', shininess: 26 }); mat.onBeforeCompile = (s) => { grow(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vg; uniform float uNight;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4(mix(vec3(0.004, 0.1, 0.16), vec3(0.01, 0.42, 0.56), smoothstep(0.0, 0.85, vg)), opacity); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.68, 0.79), smoothstep(0.72, 1.0, vg) * 0.55);').replace('#include <opaque_fragment>', 'outgoingLight += uNight * mix(vec3(0.0, 0.035, 0.06), vec3(0.0, 0.27, 0.36), vg);\n#include <opaque_fragment>'); };
    coral = new THREE.Mesh(G, mat); coral.castShadow = coral.receiveShadow = true; coral.frustumCulled = false; coral.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); coral.customDepthMaterial.onBeforeCompile = grow; coral.position.y = 0.4; scene.add(coral); }
  polyps.sort((a, b) => a.g - b.g); const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#7fdcec', emissiveIntensity: 0.35 }), polyps.length); dots.frustumCulled = false; scene.add(dots);

  // ── reports: a pin for each, and a spark that travels from it to the root ──
  const PINS = 150, pinAt = [], pk = new Kit(); pk.ball(0.62, 0, 1.9, 0, C.teal).cyl(0.6, 0.02, 1.5, 0, 0.85, 0, C.teal, { seg: 14 }).ball(0.27, 0, 1.95, 0.46, '#ffffff', { sz: 0.6 });
  { const q = seeded(63); pinAt.push([HOLE[0], HOLE[1]]); while (pinAt.length < PINS) { const i = pinAt.length, far = 12 + 52 * (i / PINS) ** 0.7, k = q(); let x, z; if (k < 0.55) { x = (q() - 0.5) * 2 * far * 1.25; z = q() < 0.5 ? 4 + q() * 7 : -4 - q() * 4; } else if (k < 0.85) { x = (q() - 0.5) * 7; z = -8 - q() * far * 1.3; } else { x = (q() - 0.5) * 2 * far; z = -54 + (q() - 0.5) * 7; } if (hypot(x, z) < 6 || pinAt.some((p) => hypot(p[0] - x, p[1] - z) < 2)) { if (q() > 0.02) continue; } pinAt.push([x, z]); } }
  const pinM = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0891b2', emissiveIntensity: 0 }), pins = new THREE.InstancedMesh(pk.geo(), pinM, PINS); pins.castShadow = true; pins.frustumCulled = false; scene.add(pins);
  const sparkM = new THREE.MeshBasicMaterial({ color: '#06b6d4' }), sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), sparkM, 90); sparks.frustumCulled = false; scene.add(sparks);
  // the bridge from the coral to the municipal building
  const A0 = V3(9, 33, 1), A1 = V3(24, 46, -4), A2 = V3(34, 29.4, -25), along = (t, out) => out.set((1 - t) ** 2 * A0.x + 2 * t * (1 - t) * A1.x + t * t * A2.x, (1 - t) ** 2 * A0.y + 2 * t * (1 - t) * A1.y + t * t * A2.y, (1 - t) ** 2 * A0.z + 2 * t * (1 - t) * A1.z + t * t * A2.z);
  const arc = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), sparkM, 26); arc.frustumCulled = false; scene.add(arc);

  // ── drawing ──
  let W0 = 1, H0 = 1; const keys = Object.keys(BASE), S = { ...SHOTS.hero }, night = { v: opt.dark() ? 1 : 0, painted: -1 }, V = V3(0, 0, 0), kc = new THREE.Color(), tone = (a, b, k, out) => out.set(a).lerp(kc.set(b), k), shade = { r: 0, x: 0, z: 0 };
  function paintNight(k) {
    if (abs(k - night.painted) < 0.002) return; night.painted = k; U.uNight.value = k; sky.intensity = mix(2.3, 0.62, k); tone('#ffffff', '#6f93c9', k, sky.color); tone('#c6dbe2', '#0c1426', k, sky.groundColor); sun.intensity = mix(2.3, 0.7, k); tone('#fff1da', '#8fb4ff', k, sun.color);
    tone('#f0f7f9', '#090e1a', k, scene.fog.color); tone('#c4e3ea', '#1c4a66', k, sea.material.color); tone('#fdf6e3', '#ffd9a0', k, bulbMat.color); tone('#0891b2', '#22d3ee', k, sparkM.color); dots.material.emissiveIntensity = mix(0.35, 1, k); pinM.emissiveIntensity = 0.9 * k; pools.visible = k > 0.02;
  }
  function size() { W0 = canvas.clientWidth || innerWidth; H0 = canvas.clientHeight || innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W0, H0, false); cam.aspect = W0 / H0; }
  size();
  const place = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x * 0.5 + 0.5) * W0, (-V.y * 0.5 + 0.5) * H0, V.z < 1]; };

  let frame = 0, intro = opt.still ? 1 : 0;
  function draw(goal, time, dt, sway) {
    const k = opt.still ? 1 : 1 - exp(-5.5 * dt); for (const q of keys) S[q] += (goal[q] - S[q]) * k;
    const nk = opt.dark() ? 1 : 0; night.v = opt.still ? nk : night.v + clamp(nk - night.v, -dt * 1.8, dt * 1.8); paintNight(ease(night.v)); const nn = U.uNight.value;
    if (opt.still) time = 3; U.uTime.value = time; intro = min(1, intro + dt / 3); const inn = 1 - (1 - intro) ** 2.4;

    // camera
    const tall = 2 * tan(S.fov * PI / 360), v = max(S.v, S.w / cam.aspect), d = v / tall, az = (S.az + sway.x * 2.6 + (1 - inn) * -14) * PI / 180, el = clamp(S.el - sway.y * 1.4, 3, 88) * PI / 180;
    cam.position.set(S.tx + d * sin(az) * cos(el), S.ty + d * sin(el), S.tz + d * cos(az) * cos(el)); cam.near = max(0.4, d * 0.32); cam.far = d + 620; cam.lookAt(S.tx, S.ty, S.tz); cam.setViewOffset(W0, H0, -S.ox * W0, S.oy * H0, W0, H0);
    scene.fog.near = d * 0.98 + 8; scene.fog.far = d * 1.28 + 150;
    if (abs(S.sr - shade.r) + abs(S.sx - shade.x) + abs(S.sz - shade.z) > 0.01) { shade.r = S.sr; shade.x = S.sx; shade.z = S.sz; sun.target.position.set(S.sx, 0, S.sz); sun.target.updateMatrixWorld(); sun.position.set(S.sx - 66, 96, S.sz + 84); Object.assign(sun.shadow.camera, { left: -S.sr, right: S.sr, top: S.sr, bottom: -S.sr }); sun.shadow.camera.updateProjectionMatrix(); }

    // the coral, its dots, the pins and their sparks
    const gr = S.grow * inn; U.uGrow.value = gr; coral.visible = dots.visible = gr > 0.004;
    if (coral.visible) polyps.forEach((q, i) => { const s = q.s * ease(clamp((gr * 1.18 - q.g - 0.1) * 7)); O.position.set(q.v.x, q.v.y + 0.4, q.v.z); O.rotation.set(0, 0, 0); O.scale.setScalar(max(0.0001, s * (1 + 0.16 * sin(time * 1.4 + i)))); O.updateMatrix(); dots.setMatrixAt(i, O.matrix); }), dots.instanceMatrix.needsUpdate = true;
    const n = S.pins * inn; pins.visible = sparks.visible = n > 0.05;
    if (pins.visible) { const big = clamp(v / 48, 0.35, 1.25); for (let i = 0; i < PINS; i++) { const s = ease(clamp(n - i)), [x, z] = pinAt[i]; O.position.set(x, 0.1 + (1 - s) * 3 + 0.12 * sin(time * 2 + i * 1.7) * big, z); O.rotation.set(0, az, 0); O.scale.setScalar(max(0.0001, s * big * (i ? 1 : 1.2))); O.updateMatrix(); pins.setMatrixAt(i, O.matrix); } pins.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 90; i++) { const j = i % PINS, [x, z] = pinAt[j], u = (time * 0.22 + i * 0.618) % 1, e = ease(u), on = j < n && S.grow > 0.02 ? sin(u * PI) * big : 0; O.position.set(x * (1 - e), 0.6 + sin(u * PI) * 3.2, z * (1 - e)); O.scale.setScalar(max(0.0001, on * 1.15)); O.updateMatrix(); sparks.setMatrixAt(i, O.matrix); } sparks.instanceMatrix.needsUpdate = true; }
    const br = ease(clamp(S.arc * 1.2 - 0.2)) * clamp(inn * 3 - 2); arc.visible = br > 0.01; if (arc.visible) { for (let i = 0; i < 26; i++) { const t = ((opt.still ? 0 : time * 0.035) + i / 26) % 1; along(t, O.position); O.scale.setScalar(max(0.0001, br * 0.42 * min(1, sin(t * PI) * 4) * (1 + 0.25 * sin(time * 2 - i)))); O.updateMatrix(); arc.setMatrixAt(i, O.matrix); } arc.instanceMatrix.needsUpdate = true; }

    // street life
    movers.forEach(([name, i, x0], j) => { const u = 150 - ((time * 5.4 + x0) % 146), x = -u; const s = clamp(min(150 - u, u - 5) / 5) * clamp((v - 17) / 6);/* no traffic across the close-ups */ seat(name, i, x, -3.6, PI / 2, s); fleet[name].instanceMatrix.needsUpdate = true; });
    askerM.position.y = (1 - clamp(S.ask * 1.5)) * -3; askerM.visible = S.ask > 0.35;
    const mk = ease(clamp(S.mark * 1.4 - 0.4)); markG.visible = mk > 0.01; markG.scale.set(mix(1.5, 1, mk), 1, mix(1.5, 1, mk)); markM.opacity = mk; markG.userData.f.material.opacity = 0.13 * mk; markG.userData.s.material.opacity = 0.85 * mk; markG.userData.s.position.x = opt.still ? 1 : 2 * sin(time * 1.5);
    const rv = ease(clamp(S.rover)); rover.visible = rv > 0.01; rover.position.set(HOLE[0] + mix(12, 4.3, rv), 0.02, HOLE[1] - 0.2); rover.rotation.y = PI + 0.03 * sin(time * 0.8); wheels.forEach((w) => { w.rotation.z = -rover.position.x / 0.25; }); const look = 0.32 * sin(time * 0.9); rover.head.rotation.set(0, look, -0.42);
    const sc = S.scan * clamp(rv * 4 - 3); beam.visible = sc > 0.02; beam.material.uniforms.uA.value = sc; if (beam.visible) { const p = beam.geometry.attributes.position, w = HOLE[0] + 0.95 * sin(time * 1.2); p.setXYZ(0, rover.position.x - 0.55, 1.75, rover.position.z); p.setXYZ(1, w, 0.03, HOLE[1] - 1.25); p.setXYZ(2, w, 0.03, HOLE[1] + 1.25); p.needsUpdate = true; }
    spill.forEach((m, i) => { const u = ((opt.still ? 0 : time * 0.28) + i / 4) % 1; m.scale.set(0.5 + u * 1.9, 1, 0.5 + u * 1.2); m.material.opacity = 0.5 * (1 - u) * clamp(u * 6); m.position.x = DRAIN[0] - u * 0.6; });
    glow.intensity = nn * 170 * gr; lampA.position.set(S.tx + 2, 5.5, S.tz + 4); lampA.intensity = nn * 46 * clamp((30 - v) / 14);

    if (frame++ % 2 === 0 || opt.still) renderer.shadowMap.needsUpdate = S.fade > 0.02;
    renderer.render(scene, cam); return S;
  }
  return { draw, size, place, slower() { if (ratio > 1) { ratio = max(1, ratio - 0.3); size(); return true; } if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; return true; } return false; }, spots: { hole: [HOLE[0] + 1.35, 0.98, HOLE[1] - 1.5], civic: [34, 31.5, -25] }, info: () => renderer.info.render };
}
