// The building site behind the whole rta page: one 3D model, one camera move, driven by the scroll.
// Everything is drawn from code (no model files). 1 unit = 1 metre. x to the right, z towards the viewer.
import * as THREE from './three/three.module.min.js';

const { sin, cos, tan, PI, min, max, abs, floor, exp, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261);

// ── a small kit that collects coloured solids into one mesh and their edges into one drawing ──
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
  add(g, color, m, edge = true) {
    g.applyMatrix4(m);
    if (edge) { const e = new THREE.EdgesGeometry(g, 30).attributes.position.array; for (let i = 0; i < e.length; i++) this.e.push(e[i]); }
    const f = g.index ? g.toNonIndexed() : g, k = new THREE.Color(color), a = f.attributes.position.array, b = f.attributes.normal.array;
    for (let i = 0; i < a.length; i++) { this.p.push(a[i]); this.n.push(b[i]); }
    for (let i = 0; i < a.length / 3; i++) this.c.push(k.r, k.g, k.b);
    return this;
  }
  box(w, h, d, x, y, z, color, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(1, 1, 1)), o.edge !== false); }
  cyl(r0, r1, h, x, y, z, color, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.seg || 14, 1, false), color, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, 0, o.rz || 0)), new THREE.Vector3(1, 1, 1)), !!o.edge); }
  ball(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 14, o.rows || 10, 0, PI * 2, 0, o.half ? PI / 2 : PI), color, new THREE.Matrix4().makeTranslation(x, y, z), false); }
  // a straight bar from a to b
  bar(a, b, t, color, edge = false) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    return this.add(new THREE.BoxGeometry(t, len, t), color, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), edge);
  }
  // the twelve edges of a box, as thin bars
  frame(w, h, d, x, y, z, t, color) {
    const X = [x - w / 2, x + w / 2], Y = [y - h / 2, y + h / 2], Z = [z - d / 2, z + d / 2];
    for (const a of [0, 1]) for (const b of [0, 1]) this.bar([X[0], Y[a], Z[b]], [X[1], Y[a], Z[b]], t, color).bar([X[a], Y[0], Z[b]], [X[a], Y[1], Z[b]], t, color).bar([X[a], Y[b], Z[0]], [X[a], Y[b], Z[1]], t, color);
    return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
  lines() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.e, 3)); return g; }
}

const C = { board: '#eaeff5', road: '#d3dbe5', slab: '#e6ebf1', col: '#cdd6e0', white: '#ffffff', pale: '#dde4ec', steel: '#94a3b8', slate: '#475569', dark: '#334155', yellow: '#fbbf24', amber: '#d97706', rust: '#75859a', red: '#dc2626', glass: '#9fb4c9', green: '#b9c6bd', cement: '#d8d2c4', card: '#dcbf95' };
const FLOORS = 10, FH = 3.2, BAY = 4, HALF = 10;
const HUB = [-8, 1.7, 23], CRANE = [14.6, -3], MAST = 45, JIB = 31, ROAD = -24, PX = 64, PZ = 55;                 // PX, PZ: the middle of the factory

// ── the shots. Every number here is blended while the page scrolls from one shot to the next ──
// t: point looked at, az/el: from where, v: metres of height in view, w: metres of width that must fit, ox/oy: where the point sits on the screen
const BASE = { tx: 0, ty: 12, tz: 0, az: 30, el: 16, v: 60, w: 0, fov: 26, ox: 0, oy: 0, built: 7, clad: 0.38, ghost: 0.35, clip: 60, nv: 0, truck: 41, miss: 0, ladder: 1, boxes: 0, cone: 0, flat: 0, reach: 0, cells: 0, fade: 1, scan: 0, heat: 0, spec: 0, safe: 0, gate: 0, store: 0, cams: 0, body: 0, lift: 0, rover: 0, waste: 0, crane: 1, ink: 1, fac: 0, plant: 0, gap: 0, zone: 0, sx: 0, sz: 0, sr: 58 };
export const SHOTS = {
  hero: { tx: 33, ty: 6, tz: 28, az: 41, el: 19, v: 90, w: 150, ox: 0.2, oy: -0.07, fac: 1, plant: 1, sx: 30, sz: 28, sr: 100, m: { tx: 30, ty: 8, tz: 28, v: 118, w: 84, oy: -0.2 } },
  nerves: { tx: 34, ty: 9, tz: 26, az: 20, el: 24, v: 98, w: 170, ox: 0.16, oy: -0.02, clip: -2, nv: 1, fac: 1, plant: 1, sx: 30, sz: 28, sr: 100, m: { tx: 37, v: 118, w: 104, oy: 0.17 } },
  office: { tx: -8, ty: 2.1, tz: 22.4, az: 16, el: 11, v: 10.5, ox: 0.2, oy: -0.03, clip: -2, nv: 1, fac: 1, plant: 1, m: { v: 17, w: 9, oy: 0.17 } },
  challan: { tx: ROAD, ty: 1.9, tz: 17.5, az: 20, el: 10, v: 8.6, ox: 0.2, oy: 0, truck: 14, m: { az: 2, el: 18, v: 12, w: 5.4, oy: 0.17 } },
  counted: { tx: ROAD, ty: 2.4, tz: 18, az: 16, el: 19, v: 6.6, ox: 0.2, oy: -0.03, truck: 14, miss: 1, m: { az: 13, el: 22, v: 10.5, w: 4.6, oy: 0.17 } },
  filmGate: { tx: ROAD + 4, ty: 3, tz: 14, az: 26, el: 22, v: 30, truck: 14, miss: 1, fade: 0.5 },
  watch: { tx: 27.5, ty: 2.6, tz: 12, az: 47, el: 19, v: 18, ox: -0.23, oy: 0.02, truck: 0, boxes: 1, cone: 1, cams: 1, m: { v: 29, w: 16, oy: 0.17 } },
  gone: { tx: 27.2, ty: 1.9, tz: 9.6, az: -13, el: 15, v: 14.6, w: 23, ox: -0.23, oy: 0.02, truck: 0, boxes: 1, ladder: 0, cams: 1, m: { v: 18, w: 12.4, oy: 0.17 } },
  floor: { tx: PX - 1, ty: 3.5, tz: PZ - 1, az: 27, el: 25, v: 36, w: 74, ox: 0.2, oy: -0.02, truck: 0, ladder: 0, fac: 1, plant: 1, sx: PX, sz: PZ, sr: 40, m: { v: 60, w: 50, oy: 0.17 } },
  boxes: { tx: PX - 11.4, ty: 2.3, tz: PZ + 9.4, az: 24, el: 17, v: 10.5, ox: 0.2, oy: -0.02, truck: 0, ladder: 0, fac: 1, gap: 1, sx: PX, sz: PZ, sr: 40, m: { v: 14, w: 7, oy: 0.17 } },
  zone: { tx: PX + 17.4, ty: 2.2, tz: PZ + 3.4, az: 33, el: 23, v: 15, ox: 0.2, oy: 0, truck: 0, ladder: 0, fac: 1, zone: 1, plant: 1, sx: PX, sz: PZ, sr: 40, m: { v: 22, w: 13, oy: 0.17 } },
  film: { tx: PX, ty: 5, tz: PZ, az: 46, el: 24, v: 56, truck: 0, ladder: 0, cams: 1, fade: 0.5, fac: 1, plant: 1, sx: PX, sz: PZ, sr: 40 },
  plan: { tx: -2, ty: 0, tz: 3, az: 0, el: 89.6, v: 90, w: 140, fov: 9, ox: 0.195, oy: -0.05, clip: 1.2, ink: 0.55, truck: 0, ladder: 0, flat: 1, reach: 1, ghost: 0, m: { w: 87, v: 80, oy: 0.17 } },
  filmPlan: { tx: -2, ty: 0, tz: 3, az: 0, el: 89.6, v: 96, w: 120, fov: 9, clip: 1.2, ink: 0.55, truck: 0, ladder: 0, flat: 1, reach: 1, ghost: 0, fade: 0.45 },
  start: { tx: 0, ty: 13, tz: 0, az: 24, el: 24, v: 72, w: 52, ox: 0, oy: -0.2, truck: 0, built: 0, clad: 0, ghost: 0.7, crane: 0, m: { v: 96, oy: -0.1 } },
  oracle: { tx: 0, ty: 14, tz: 0, az: 34, el: 18, v: 58, ox: 0.2, built: 1, clad: 0, ghost: 1, truck: 0, crane: 0 },
  quantum: { tx: -29, ty: 3, tz: 2, az: 42, el: 24, v: 27, ox: -0.2, built: 2, clad: 0, truck: 1, store: 1, m: { v: 46, w: 24 } },
  safety: { tx: 3.6, ty: 1.3, tz: 13.6, az: 24, el: 11, v: 5.6, ox: -0.2, built: 3, clad: 0, truck: 1, safe: 1, m: { v: 10, w: 5 } },
  bio: { tx: 3.4, ty: 13.4, tz: 4.6, az: 40, el: 30, v: 15, ox: 0.2, built: 4, clad: 0.05, truck: 1, heat: 1 },
  reality: { tx: 3, ty: 7, tz: 6, az: 18, el: 23, v: 48, ox: 0.2, built: 5, clad: 0.12, truck: 1, scan: 1, clip: -2, ink: 0.3, ghost: 0 },
  vortex: { tx: 36, ty: 8, tz: 26, az: 14, el: 25, v: 104, w: 176, ox: 0.18, built: 6, clad: 0.2, truck: 1, clip: -2, nv: 1, fac: 1, plant: 1, sx: 30, sz: 28, sr: 100, m: { tx: 37, v: 118, w: 104 } },
  rover: { tx: 17, ty: 1, tz: 16, az: 57, el: 17, v: 6, ox: 0.2, built: 7, clad: 0.35, truck: 1, rover: 1, m: { v: 10, w: 5 } },
  spectra: { tx: 0, ty: 17, tz: 4, az: 26, el: 8, v: 46, ox: -0.2, built: 9, clad: 0.5, truck: 1, spec: 1 },
  eco: { tx: 13, ty: 1.4, tz: 24, az: 30, el: 22, v: 11, ox: -0.2, built: 10, clad: 0.7, truck: 1, waste: 1, m: { v: 18, w: 9 } },
  twin: { tx: 0, ty: 15, tz: 0, az: 42, el: 12, v: 50, ox: 0.2, built: 10, clad: 1, clip: 14.5, ghost: 0.6, truck: 1, crane: 0 },
  rework: { tx: 0, ty: 15, tz: 0, az: 45, el: 17, v: 48, w: 76, ox: 0.22, oy: -0.02, built: 10, clad: 0, cells: 1, ghost: 0, truck: 1, crane: 0, m: { v: 74, w: 32, oy: 0.2 } },
  apps: { tx: 0, ty: 20, tz: 0, az: 60, el: 9, v: 70, built: 10, clad: 1, truck: 1, fade: 0, crane: 0 },
  end: { tx: 30, ty: 8, tz: 26, az: 30, el: 16, v: 92, w: 150, ox: 0, oy: -0.2, built: 10, clad: 1, truck: 1, crane: 0, fac: 1, plant: 1, sx: 30, sz: 28, sr: 100, m: { tx: 36, v: 130, w: 104, oy: -0.14 } },
};
for (const s of Object.values(SHOTS)) { const m = s.m; delete s.m; Object.assign(s, { ...BASE, ...s }); s.m = { ox: 0, oy: 0.2, w: 0, ...m }; }

export function startSite(canvas, opt) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  let ratio = min(devicePixelRatio || 1, 1.6);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 900);
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 60);          // what is solid ends here; above it only lines remain
  const above = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);          // the part still to be built
  const U = { uFlat: { value: 0 }, uPaper: { value: new THREE.Color('#f4f7fb') }, uTime: { value: 0 }, uNight: { value: 0 } };

  const paper = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uFlat = U.uFlat; s.uniforms.uPaper = U.uPaper; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlat; uniform vec3 uPaper;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uPaper, uFlat);\n#include <opaque_fragment>'); }; return m; };
  const solid = paper(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: [cut], clipShadows: true }));
  const edge = new THREE.LineBasicMaterial({ color: '#334155', transparent: true, opacity: 0.3 });
  const ghostMat = new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.3, clippingPlanes: [above], depthWrite: false });
  const amberLine = new THREE.LineBasicMaterial({ color: '#d97706', transparent: true, opacity: 0.9 });
  const put = (kit, parent = scene, cast = true) => { const m = new THREE.Mesh(kit.geo(), solid); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); if (kit.e.length) { const l = new THREE.LineSegments(kit.lines(), edge); l.frustumCulled = false; parent.add(l); } return m; };
  const solidOne = (color) => paper(new THREE.MeshLambertMaterial({ color, clippingPlanes: [cut], clipShadows: true }));
  const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

  // ── light: a morning sun, and at night the moon plus the site's own lamps ──
  const sky = new THREE.HemisphereLight('#ffffff', '#dbe4ee', 2.15), sun = new THREE.DirectionalLight('#fff6e8', 2.0);
  sun.position.set(-46, 62, 44); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 58, bottom: -46, near: 5, far: 340 }); const shade = { r: 0, x: 0, z: 0 };
  const lampA = new THREE.PointLight('#ffc868', 0, 60, 1.4), lampB = new THREE.PointLight('#ffc868', 0, 60, 1.4), lampC = new THREE.PointLight('#ffd58a', 0, 46, 1.5);
  lampA.position.set(-16, 9, 27); lampB.position.set(27, 9, 21); lampC.position.set(0, 10, 0);
  const lampD = new THREE.PointLight('#ffd58a', 0, 60, 1.4); lampD.position.set(PX, 12, PZ + 21); scene.add(sky, sun, sun.target, lampA, lampB, lampC, lampD);

  // ── ground: a board like an architect's model, on a sheet of grid paper that fades out ──
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uInk: { value: new THREE.Color('#64748b') } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec3 uInk; uniform float uNight, uFlat;
      float grid(float s){ vec2 g = p / s, w = fwidth(g); vec2 d = abs(fract(g - 0.5) - 0.5) / w; return (1.0 - min(min(d.x, d.y), 1.0)) * clamp(1.4 - max(w.x, w.y) * 3.0, 0.0, 1.0); }
      void main(){ float r = length(p - vec2(0.0, 2.0)); float a = (grid(4.0) * 0.2 + grid(20.0) * 0.32) * (1.0 - smoothstep(38.0, 125.0, r)); gl_FragColor = vec4(uInk, a * mix(1.0, 0.75, uNight)); #include <colorspace_fragment>
 }`.replace('; #include', ';\n#include') }));
  sheet.position.y = -1.42; scene.add(sheet);
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-PI / 2), new THREE.ShadowMaterial({ color: '#334155', opacity: 0.16 })); fall.position.y = -1.4; fall.receiveShadow = true; scene.add(fall);

  const site = new Kit();
  site.box(82, 1.4, 64, -2, -0.72, 3, C.board);
  site.box(8, 0.06, 51, ROAD, 0.0, 9.5, C.road).box(24, 0.06, 7, -12, 0.0, 17.5, C.road, {}).box(8, 1.42, 22, ROAD, -0.72, 46, C.road);
  site.box(24, 0.08, 24, 0, 0.02, 0, C.pale);
  // hoarding along the edge of the site, open at the gate
  const L = -42, R = 38, T = -28, B = 34;
  const wall = (x0, z0, x1, z1) => { const n = Math.round(hypot(x1 - x0, z1 - z0) / 4), a = x0 === x1; for (let i = 0; i < n; i++) { const x = mix(x0, x1, (i + 0.5) / n), z = mix(z0, z1, (i + 0.5) / n), len = hypot(x1 - x0, z1 - z0) / n; site.box(a ? 0.14 : len - 0.16, 1.7, a ? len - 0.16 : 0.14, x, 0.95, z, i % 5 === 2 ? C.yellow : C.white); } };
  wall(L, T, R, T); wall(L, T, L, B); wall(R, T, R, B); wall(L, B, ROAD - 5.5, B); wall(ROAD + 5.5, B, R, B);
  // gate: posts, guard hut and the camera that reads the number plate
  site.box(0.7, 4.4, 0.7, ROAD - 5.1, 2.2, B, C.yellow).box(0.7, 4.4, 0.7, ROAD + 5.1, 2.2, B, C.yellow).box(11, 0.7, 0.5, ROAD, 4.7, B, C.dark);
  site.box(3, 2.7, 3, ROAD + 7.8, 1.35, 29.6, C.white).box(3.5, 0.22, 3.5, ROAD + 7.8, 2.8, 29.6, C.yellow).box(0.1, 1.1, 1.8, ROAD + 6.28, 1.7, 29.6, C.glass);
  // weighbridge plate where the truck stops
  site.box(4.4, 0.1, 13, ROAD, 0.05, 14, C.steel);
  // site office
  site.box(8.4, 0.4, 3.8, -8, 0.2, 22, C.steel).box(8, 2.9, 3.4, -8, 1.85, 22, C.white).box(8.5, 0.24, 3.9, -8, 3.4, 22, C.yellow).box(1.1, 2.1, 0.08, -5.1, 1.45, 23.72, C.slate).box(4.2, 1.3, 0.06, -8.7, 1.95, 23.71, C.glass);
  // store: open shed, racks, steel and pipes
  for (const x of [-39.5, -34, -28.8]) for (const z of [-9, -2, 5]) site.box(0.3, 4, 0.3, x, 2, z, C.slate);
  site.box(12.4, 0.25, 15.6, -34.2, 4.15, -2, C.white, { rz: 0.06 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) site.box(2.4, 0.9, 1.7, -37.4, 0.5 + i, -7 + j * 2.4, [C.cement, C.pale, C.yellow][(i + j) % 3]);
  for (let i = 0; i < 14; i++) site.cyl(0.09, 0.09, 8, -31.8 + (i % 7) * 0.24, 0.25 + floor(i / 7) * 0.2, 0.5, C.rust, { rx: PI / 2, seg: 6 });
  for (let i = 0; i < 9; i++) site.cyl(0.34, 0.34, 6, -37.6 + (i % 3) * 0.72 + (floor(i / 3) % 2) * 0.36, 0.42 + floor(i / 3) * 0.62, 2.2, C.steel, { rx: PI / 2, seg: 12, edge: true });
  // yard: container, generator, cement
  site.box(13, 2.8, 2.6, 27, 1.45, 7, C.slate); for (let i = 0; i < 20; i++) site.box(0.16, 2.4, 0.1, 21 + i * 0.632, 1.45, 8.34, '#526176', { edge: false });
  site.box(2.6, 1.3, 1.5, 26.6, 1.05, 10.4, C.yellow).box(2.9, 0.2, 1.7, 26.6, 0.3, 10.4, C.dark).box(0.9, 0.7, 0.05, 26, 1.15, 11.17, C.dark).cyl(0.07, 0.07, 0.8, 27.5, 2.05, 10.2, C.dark).cyl(0.26, 0.26, 0.2, 25.7, 0.24, 11.2, C.dark, { rx: PI / 2 }).cyl(0.26, 0.26, 0.2, 27.5, 0.24, 11.2, C.dark, { rx: PI / 2 });
  site.box(2.9, 0.16, 1.9, 31.2, 0.18, 10.5, C.amber); for (let r = 0; r < 5; r++) for (let i = 0; i < 3 - (r > 3 ? 1 : 0); i++) for (let k = 0; k < 2; k++) site.box(0.86, 0.24, 0.84, 30.3 + i * 0.9 + (r > 3 ? 0.45 : (r % 2) * 0.04), 0.4 + r * 0.26, 10.05 + k * 0.88, C.cement);
  // waste skip
  site.box(6, 0.2, 2.8, 13, 0.3, 24, C.dark).box(6.4, 1.5, 0.14, 13, 1.1, 22.6, C.yellow).box(6.4, 1.5, 0.14, 13, 1.1, 25.4, C.yellow).box(0.14, 1.5, 2.8, 9.85, 1.1, 24, C.yellow).box(0.14, 1.5, 2.8, 16.15, 1.1, 24, C.yellow);
  for (let i = 0; i < 34; i++) site.box(0.4 + rnd() * 1.1, 0.16 + rnd() * 0.3, 0.3 + rnd() * 0.5, 10.8 + rnd() * 4.4, 0.7 + rnd() * 1.1, 23.2 + rnd() * 1.6, [C.rust, C.pale, C.steel, C.cement][i % 4], { ry: rnd() * 3, rz: rnd() - 0.5, edge: i % 2 === 0 });
  // camera masts, trees, a heap of sand
  const MASTS = [[35.2, 25, 27, 9.6], [-17.4, 31, ROAD, 14], [-14, -15, 0, 0], [20, -22, 0, 0]];
  for (const [x, z, ax, az] of MASTS) { const a = Math.atan2(ax - x, az - z); site.cyl(0.13, 0.2, 8, x, 4, z, C.dark).box(1.2, 0.3, 1.2, x, 0.15, z, C.steel).box(0.62, 0.62, 1.5, x + sin(a) * 0.7, 8, z + cos(a) * 0.7, C.white, { ry: a, rx: 0.36 }).box(0.44, 0.44, 0.12, x + sin(a) * 1.42, 7.72, z + cos(a) * 1.42, C.dark, { ry: a, rx: 0.36 }); }
  for (const [x, z, s] of [[-39, 28, 1], [-36, 30, 0.8], [-38.6, 21, 1.1], [35, -24, 1.1], [31, -25.5, 0.9], [-39, -24.5, 1.2], [-34, -25.5, 0.9], [34.6, 0, 1], [35, -8, 1.2]]) site.cyl(0.12, 0.16, 2 * s, x, s, z, C.steel).ball(1.6 * s, x, 3 * s, z, C.green, { seg: 12 });
  site.cyl(0.1, 3.4, 2.4, 27, 1.2, -14, C.cement, { seg: 26 }).cyl(0.1, 2.4, 1.7, 22, 0.85, -16, C.steel, { seg: 22 });
  // tower crane, the part that stands still
  const [KX, KZ] = CRANE, W = 0.85;
  put(site); const mast = new Kit(), craneMat = paper(new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: [cut, new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)] })), tower = new THREE.Group(); scene.add(tower);
  mast.box(5, 0.9, 5, KX, 0.45, KZ, C.steel, { edge: false });
  for (const a of [-W, W]) for (const b of [-W, W]) mast.bar([KX + a, 0.9, KZ + b], [KX + a, MAST - 2, KZ + b], 0.2, C.yellow);
  for (let y = 0.9, k = 0; y < MAST - 3.5; y += 2.1, k++) { const q = k % 2 ? 1 : -1; for (const s of [-W, W]) mast.bar([KX - W * q, y, KZ + s], [KX + W * q, y + 2.1, KZ + s], 0.1, C.yellow).bar([KX + s, y, KZ - W * q], [KX + s, y + 2.1, KZ + W * q], 0.1, C.yellow); }
  put(mast, tower).material = craneMat;

  const top = new THREE.Group(); top.position.set(KX, 0, KZ); tower.add(top);
  const jib = new Kit(), h = MAST;
  jib.cyl(1.2, 1.2, 0.8, 0, h - 1.8, 0, C.dark).box(1.7, 2, 1.8, 1.5, h - 0.3, 1.1, C.white).box(0.06, 1, 1.3, 2.38, h, 1.1, C.glass);
  jib.bar([0, h - 1.4, 0], [0, h + 6, 0], 0.34, C.yellow);
  for (const s of [-0.7, 0.7]) jib.bar([-11, h - 0.6, s], [JIB, h - 0.6, s], 0.16, C.yellow);
  jib.bar([-1, h + 0.8, 0], [JIB, h + 0.6, 0], 0.18, C.yellow);
  for (let x = 0, k = 0; x < JIB - 1.4; x += 1.5, k++) { const q = k % 2; for (const s of [-0.7, 0.7]) jib.bar([x, q ? h + 0.75 : h - 0.6, q ? 0 : s], [x + 1.5, q ? h - 0.6 : h + 0.75, q ? s : 0], 0.09, C.yellow); jib.bar([x, h - 0.6, -0.7], [x, h - 0.6, 0.7], 0.08, C.yellow); }
  jib.bar([0, h + 6, 0], [19, h + 0.7, 0], 0.09, C.dark).bar([0, h + 6, 0], [-10, h - 0.4, 0], 0.09, C.dark).box(3, 2.6, 1.7, -9.6, h - 1.9, 0, C.slate).box(1.4, 0.4, 1.5, 0, h - 0.8, 0, C.dark);
  put(jib, top).material = craneMat; top.children.forEach((l) => { if (l.isLineSegments) l.visible = false; });
  const hook = new THREE.Group(); top.add(hook);
  // the hanging part is separate so it can go up and down
  const trolley = new Kit(); trolley.box(1.3, 0.3, 1.5, 0, h - 0.95, 0, C.dark); put(trolley, hook);
  const hung = new THREE.Group(); hook.add(hung);
  const bundle = new Kit(); for (let i = 0; i < 9; i++) bundle.cyl(0.13, 0.13, 6, 0, (floor(i / 3)) * 0.22, (i % 3 - 1) * 0.28, C.rust, { rz: PI / 2, seg: 6 }); bundle.bar([0, 2, 0], [-2, 0.5, 0], 0.06, C.dark).bar([0, 2, 0], [2, 0.5, 0], 0.06, C.dark).box(0.5, 0.6, 0.4, 0, 2.2, 0, C.yellow); put(bundle, hung);
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, 0.07), new THREE.MeshBasicMaterial({ color: '#334155', clippingPlanes: [cut] })); hook.add(rope);

  // boom at the gate
  const boom = new THREE.Group(); boom.position.set(ROAD + 4.4, 1.2, B - 1); scene.add(boom);
  const arm = new Kit(); for (let i = 0; i < 8; i++) arm.box(1.05, 0.2, 0.14, -0.6 - i * 1.05, 0, 0, i % 2 ? C.white : C.yellow, { edge: false }); arm.box(0.6, 1.2, 0.6, 0, -0.5, 0, C.dark); put(arm, boom);

  // ── the building: ten floors of 25 rooms ──
  const xs = Array.from({ length: 6 }, (_, i) => -HALF + i * BAY), floors = [], ghost = [];
  const rect = (y, a, out) => { out.push(-a, y, -a, a, y, -a, a, y, -a, a, y, a, a, y, a, -a, y, a, -a, y, a, -a, y, -a); };
  for (let f = 0; f < FLOORS; f++) {
    const k = new Kit(), g = new THREE.Group();
    for (const x of xs) for (const z of xs) k.box(0.42, FH - 0.32, 0.42, x, (FH - 0.32) / 2, z, C.col, { edge: abs(x) === HALF || abs(z) === HALF });
    k.box(20.9, 0.32, 20.9, 0, FH - 0.16, 0, C.slab); k.box(4, FH - 0.32, 0.25, 0, (FH - 0.32) / 2, -2, C.pale).box(0.25, FH - 0.32, 4, -2, (FH - 0.32) / 2, 0, C.pale).box(0.25, FH - 0.32, 4, 2, (FH - 0.32) / 2, 0, C.pale);
    put(k, g); g.position.y = f * FH; scene.add(g); floors.push(g);
    const y = f * FH; rect(y + FH, HALF + 0.45, ghost); for (const a of xs) for (const b of xs) if (abs(a) === HALF || abs(b) === HALF) ghost.push(a, y, b, a, y + FH, b);
    for (const a of xs.slice(1, 5)) ghost.push(a, y + FH, -HALF, a, y + FH, HALF, -HALF, y + FH, a, HALF, y + FH, a);
  }
  const lineGeo = (a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return g; };
  scene.add(new THREE.LineSegments(lineGeo(ghost), ghostMat));
  // on the top floor: rods waiting for the next columns, and the yellow guard rail
  const crown = new THREE.Group(), rods = [], rail = new Kit(); scene.add(crown);
  for (const x of xs) for (const z of xs) for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) rods.push(x + a, 0, z + b, x + a, 1.25, z + b);
  crown.add(new THREE.LineSegments(lineGeo(rods), amberLine));
  for (const s of [-1, 1]) { for (const y of [0.6, 1.1]) rail.bar([-10.3, y, 10.3 * s], [10.3, y, 10.3 * s], 0.08, C.yellow).bar([10.3 * s, y, -10.3], [10.3 * s, y, 10.3], 0.08, C.yellow); for (let i = 0; i <= 8; i++) rail.bar([-10.3 + i * 2.575, 0, 10.3 * s], [-10.3 + i * 2.575, 1.1, 10.3 * s], 0.08, C.yellow).bar([10.3 * s, 0, -10.3 + i * 2.575], [10.3 * s, 1.1, -10.3 + i * 2.575], 0.08, C.yellow); }
  put(rail, crown);
  // outside walls, bay by bay from the ground up
  const N = FLOORS * 20, wallGeo = new Kit().box(3.96, 0.95, 0.16, 0, -1.05, 0, C.white, { edge: false }).box(0.34, 2.9, 0.2, -1.83, 0, 0.02, C.white, { edge: false }).box(0.1, 1.95, 0.12, 0.2, 0.4, 0, C.slate, { edge: false }).geo();
  const walls = new THREE.InstancedMesh(wallGeo, solid, N), panes = new THREE.InstancedMesh(new THREE.BoxGeometry(3.5, 1.95, 0.06), new THREE.MeshBasicMaterial({ clippingPlanes: [cut] }), N), lit = [];
  walls.castShadow = walls.receiveShadow = true; walls.frustumCulled = panes.frustumCulled = false; scene.add(walls, panes);
  { const o = new THREE.Object3D(); let i = 0; for (let f = 0; f < FLOORS; f++) for (let s = 0; s < 4; s++) for (let b = 0; b < 5; b++, i++) { const a = s * PI / 2, u = -8 + b * 4; o.position.set(cos(a) * u + sin(a) * 10.36, f * FH + 1.5, -sin(a) * u + cos(a) * 10.36); o.rotation.set(0, a, 0); o.updateMatrix(); walls.setMatrixAt(i, o.matrix); o.translateX(0.14); o.translateY(0.42); o.updateMatrix(); panes.setMatrixAt(i, o.matrix); lit.push(rnd()); panes.setColorAt(i, new THREE.Color(1, 1, 1)); } }

  // 250 rooms, 16 of them built twice: 6.4%
  const twice = new Set([[1, 4, 4], [3, 2, 4], [6, 1, 4], [8, 3, 4], [5, 4, 4], [2, 0, 4], [9, 2, 4], [7, 4, 4], [4, 4, 1], [2, 4, 2], [6, 4, 2], [8, 4, 0], [0, 4, 3], [9, 4, 3], [5, 4, 0], [9, 1, 1]].map(([f, x, z]) => f * 25 + x * 5 + z));
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(3.45, 2.6, 3.45), paper(new THREE.MeshLambertMaterial({ clippingPlanes: [cut] })), 250); cells.castShadow = cells.receiveShadow = true; cells.frustumCulled = false; scene.add(cells);
  for (let i = 0; i < 250; i++) cells.setColorAt(i, new THREE.Color(twice.has(i) ? '#ef3b2d' : '#f6f8fb'));
  let cellsAt = -1; const O = new THREE.Object3D();
  const setCells = (v) => { if (abs(v - cellsAt) < 0.001) return; cellsAt = v; cells.visible = v > 0.01; for (let i = 0; i < 250; i++) { const f = floor(i / 25), x = floor(i / 5) % 5, z = i % 5, k = ease(clamp(v * 1.9 - f * 0.07 - (4 - z + 4 - x) * 0.02)), out = twice.has(i) ? 0.75 * ease(clamp(v * 3 - 2)) : 0; O.position.set(-8 + x * 4 + (x === 4 ? out : 0), f * FH + 1.44 + (f === 9 && x === 1 ? out : 0), -8 + z * 4 + (z === 4 ? out : 0)); O.rotation.set(0, 0, 0); O.scale.setScalar(max(k, 0.0001)); O.updateMatrix(); cells.setMatrixAt(i, O.matrix); } cells.instanceMatrix.needsUpdate = true; };

  // ── the truck and its 120 bars ──
  const truck = new THREE.Group(); truck.position.x = ROAD; scene.add(truck);
  const makeTruck = (group) => {
    const t = new Kit(); t.box(2.5, 0.22, 9.6, 0, 1.12, 0.6, C.dark).box(0.9, 0.3, 12.4, 0, 0.85, -0.8, C.slate);
    t.box(2.5, 2.2, 2.1, 0, 1.95, -5.7, C.yellow).box(2.3, 0.8, 0.06, 0, 2.45, -6.77, C.glass).box(0.06, 0.8, 1.2, 1.27, 2.45, -5.9, C.glass).box(0.06, 0.8, 1.2, -1.27, 2.45, -5.9, C.glass).box(2.4, 0.5, 0.2, 0, 0.75, -6.8, C.dark).box(2.4, 1.7, 0.12, 0, 2.05, -4.2, C.slate);
    for (const s of [-1, 1]) { for (const z of [-2.6, 0, 2.6, 4.9]) t.box(0.1, 1.55, 0.14, 1.27 * s, 1.95, z, C.slate); t.box(0.36, 0.2, 0.08, 0.95 * s, 0.98, 5.44, '#ef4444').box(0.8, 0.5, 0.05, 0.85 * s, 0.5, 5.2, C.dark); for (const z of [-5.5, 2.4, 3.8]) t.cyl(0.52, 0.52, 0.42, 1.03 * s, 0.52, z, '#28323f', { rz: PI / 2, seg: 22, edge: true }).cyl(0.24, 0.24, 0.45, 1.03 * s, 0.52, z, C.steel, { rz: PI / 2, seg: 12 }); }
    t.box(0.7, 0.24, 0.04, 0, 0.82, 5.42, C.yellow); for (const z of [-1.3, 1.3, 3.75]) t.box(2.42, 0.1, 0.12, 0, 1.28, z, C.dark, { edge: false }); put(t, group);
    const g = new THREE.CylinderGeometry(0.064, 0.064, 9.2, 9).rotateX(PI / 2), full = new THREE.InstancedMesh(g, paper(new THREE.MeshPhongMaterial({ color: '#7f90a6', specular: '#cbd5e1', shininess: 44, clippingPlanes: [cut] })), 112), lost = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#7f90a6', transparent: true, clippingPlanes: [cut] }), 8);
    full.castShadow = full.receiveShadow = true;
    for (let i = 0; i < 120; i++) { const r = floor(i / 15), c = i % 15; O.position.set(-1.16 + c * 0.16 + (r % 2 ? 0.075 : 0), 1.31 + r * 0.142, 0.75 + ((i * 7) % 5) * 0.02); O.rotation.set(0, 0, 0); O.scale.setScalar(1); O.updateMatrix(); if (i < 112) full.setMatrixAt(i, O.matrix); else lost.setMatrixAt(i - 112, O.matrix); }
    full.frustumCulled = lost.frustumCulled = false; group.add(full, lost); return lost;
  };
  const lost = makeTruck(truck), okBar = new THREE.Color('#7f90a6'), badBar = new THREE.Color('#ef2d1f');

  // ── yard: the ladder and the boxes the camera draws ──
  const ladder = new THREE.Group(); scene.add(ladder);
  { const k = new Kit(), a = [22.6, 0.1, 10.3], b = [22.6, 4.1, 8.5]; for (const s of [-0.34, 0.34]) k.bar([a[0] + s, a[1], a[2]], [b[0] + s, b[1], b[2]], 0.11, C.amber, true); for (let i = 1; i < 11; i++) { const u = i / 11; k.bar([22.26, mix(a[1], b[1], u), mix(a[2], b[2], u)], [22.94, mix(a[1], b[1], u), mix(a[2], b[2], u)], 0.075, C.amber); } put(k, ladder); }
  const boxMesh = (w, h2, d, x, y, z, t = 0.055) => { const m = new THREE.Mesh(new Kit().frame(w, h2, d, 0, 0, 0, t, '#ffffff').geo(), new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true })); m.position.set(x, y, z); scene.add(m); return m; };
  const bLadder = boxMesh(1.3, 4.4, 2.3, 22.6, 2.2, 9.4), bGen = boxMesh(3.2, 2.5, 2.1, 26.6, 1.3, 10.5), bBags = boxMesh(3.2, 1.8, 2.2, 31.2, 0.95, 10.5);
  // what the camera can see
  const cone = new THREE.Mesh(new THREE.BufferGeometry(), glowMat('#fbbf24', 0.16)); { const e = [34.2, 7.7, 22.6], q = [[19.6, 0.1, 13.4], [33.8, 0.1, 13.4], [33.6, 4.4, 8.4], [20.6, 4.4, 8.4]], p = []; q.forEach((v, i) => p.push(...e, ...v, ...q[(i + 1) % 4])); cone.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); scene.add(cone); }

  // ── people ──
  const person = (helmet) => { const k = new Kit(); k.cyl(0.17, 0.14, 0.78, -0.13, 0.4, 0, C.dark, { seg: 8 }).cyl(0.17, 0.14, 0.78, 0.13, 0.4, 0, C.dark, { seg: 8 }).cyl(0.2, 0.31, 0.72, 0, 1.13, 0, '#f97316', { seg: 12 }).cyl(0.313, 0.325, 0.08, 0, 1.02, 0, '#fef08a', { seg: 12 }).ball(0.17, 0, 1.66, 0, '#b98a63', { seg: 12 }); if (helmet) k.ball(0.225, 0, 1.7, 0, C.yellow, { half: true, seg: 16 }).cyl(0.27, 0.27, 0.035, 0, 1.71, 0.03, C.yellow, { seg: 16 }); else k.ball(0.18, 0, 1.69, -0.015, '#2b2320', { half: true, seg: 12 }); return k.geo(); };
  // x, z, how far they walk, direction, speed, on the top floor
  const FOLK = [[-17.5, 24, 0, 2.4, 0], [-4, 15, 3, 1.4, 0.5], [7, 28.5, 3, 1.5, 0.42], [-30, 9, 4, 1.5, 0.4], [21, 25, 3, 1.4, 0.35], [-14, 6, 4, 1.4, 0.5], [17.5, 7, 3, 0.2, 0.45], [2.7, 13.2, 0, 0.5, 0], [4.9, 13.4, 0, -0.7, 0], [-6, 5, 3, 0.3, 0.4, 1], [6, 6, 0.4, 1.2, 0.3, 1], [2, -4, 3, 0.8, 0.35, 1], [4.4, 3.2, 0.3, 2, 0.3, 1], [-3, 8, 2, 1.5, 0.3, 1]];
  const crew = new THREE.InstancedMesh(person(true), solid, FOLK.length), bare = new THREE.Mesh(person(false), solid); crew.castShadow = bare.castShadow = true; crew.frustumCulled = false; bare.position.set(3.75, 0, 14.4); bare.rotation.y = 0.4; scene.add(crew, bare);
  const sA = boxMesh(1.1, 2.15, 1.1, 2.7, 1.03, 13.2, 0.022), sB = boxMesh(1.1, 2.15, 1.1, 4.9, 1.03, 13.4, 0.022), sC = boxMesh(1.1, 2.15, 1.1, 3.75, 1.03, 14.4, 0.03); sC.material.color.set('#ef2d1f');
  const heat = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 60).rotateX(-PI / 2), glowMat('#f97316', 0)); scene.add(m); return m; });


  // ── the factory next to the site: a hall cut open, three robots at a line, a fourth that stacks, and the pallet that is counted ──
  const plant = new THREE.Group(); plant.position.set(PX, 0, PZ); scene.add(plant);
  const hall = new Kit();
  hall.box(54, 1.4, 38, 0, -0.72, 0, C.board).box(48, 0.1, 31, 0, 0.03, 0, C.pale);
  hall.box(47, 0.02, 0.16, 0, 0.1, 5.2, C.yellow, { edge: false }).box(0.16, 0.02, 9, -22.6, 0.1, 9.8, C.yellow, { edge: false });
  for (let i = 0; i < 10; i++) hall.box(4.6, 7.6, 0.3, -20.7 + i * 4.6, 3.9, -15.2, i % 4 === 1 ? C.yellow : C.white).box(3.7, 1.3, 0.1, -20.7 + i * 4.6, 5.9, -15.02, C.glass, { edge: false });
  for (let i = 0; i < 4; i++) hall.box(0.3, 7.6, 4.6, -23.2, 3.9, -12.8 + i * 4.6, C.white).box(0.1, 1.3, 3.7, -23.02, 5.9, -12.8 + i * 4.6, C.glass, { edge: false });
  // saw-tooth roof over the back half
  for (let i = 0; i < 5; i++) { const x = -18.4 + i * 9.2; hall.box(9.5, 0.22, 10.6, x, 9.1, -9.9, C.white, { rz: 0.275 }).box(0.14, 2.3, 10.4, x + 4.55, 9.3, -9.9, C.glass); }
  for (let i = 0; i <= 5; i++) hall.box(0.42, 7.8, 0.42, -23 + i * 9.2, 3.9, -4.7, C.slate); hall.box(46.4, 0.4, 0.4, 0, 7.8, -4.7, C.slate);
  hall.cyl(0.8, 1, 19, -25.2, 9.5, -16.6, C.pale, { seg: 20, edge: true }).cyl(0.83, 0.85, 1.4, -25.2, 16.6, -16.6, C.yellow, { seg: 20 });
  // machines under the roof
  for (const x of [-17.6, -9.2, 0, 9.2]) hall.box(5.6, 3, 3, x, 1.65, -11, C.white).box(5.8, 0.3, 3.2, x, 0.25, -11, C.dark).box(5.65, 0.3, 3.05, x, 3, -11, C.yellow).box(2.4, 1.3, 0.08, x - 0.8, 1.9, -9.47, C.dark).box(0.8, 1.1, 0.1, x + 1.7, 1.9, -9.46, C.slate).cyl(0.07, 0.07, 0.9, x + 2.4, 3.6, -10, C.dark).cyl(0.13, 0.13, 0.3, x + 2.4, 4.1, -10, C.amber);
  // the line
  hall.box(36, 0.16, 1.5, -4, 0.95, 1, C.dark).box(36, 0.24, 0.1, -4, 0.98, 1.8, C.yellow).box(36, 0.24, 0.1, -4, 0.98, 0.2, C.yellow);
  for (let x = -21; x <= 13; x += 4.25) hall.box(0.18, 0.9, 1.4, x, 0.5, 1, C.slate);
  // finished pallets waiting, and the one that is counted
  const pallet = (x, z) => { for (const q of [-1.5, 0, 1.5]) hall.box(0.3, 0.2, 3, x + q, 0.2, z, C.amber); hall.box(3.9, 0.12, 3, x, 0.36, z, C.amber); };
  for (const [x, z, h2] of [[-19, 9.4, 4], [-19, 13.2, 3], [-6.2, 13, 4]]) { pallet(x, z); for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let y = 0; y < h2; y++) if (a === 0 || a === 3 || b === 2 || y === h2 - 1) hall.box(0.9, 0.86, 0.9, x - 1.41 + a * 0.94, 0.86 + y * 0.9, z - 0.94 + b * 0.94, C.card); }
  pallet(-12, 9.4); pallet(17, 5);
  for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let y = 0; y < 2; y++) if (y < 1 || a < 2) hall.box(0.9, 0.86, 0.9, 17 - 1.41 + a * 0.94, 0.86 + y * 0.9, 5 - 0.94 + b * 0.94, C.card);
  // forklift
  hall.box(1.5, 0.9, 2.2, 2, 0.95, 10.4, C.yellow).box(1.3, 0.12, 1.5, 2, 2.6, 10.6, C.dark).box(0.9, 0.5, 0.6, 2, 1.6, 11, C.dark); for (const s of [-1, 1]) { hall.box(0.08, 1.4, 0.08, 2 + 0.6 * s, 1.9, 9.95, C.dark).box(0.08, 1.4, 0.08, 2 + 0.6 * s, 1.9, 11.25, C.dark).box(0.14, 3.1, 0.16, 2 + 0.42 * s, 1.65, 9.1, C.slate).box(0.16, 0.08, 1.6, 2 + 0.36 * s, 0.35, 8.2, C.dark); for (const z of [9.6, 11.2]) hall.cyl(0.36, 0.36, 0.3, 2 + 0.76 * s, 0.4, z, '#28323f', { rz: PI / 2, seg: 16 }); }
  // two cameras that look over the floor
  const PCAMS = [[24.7, -3.2, 17, 4], [-22.6, 16.6, -12, 9]];
  for (const [x, z, ax, az] of PCAMS) { const a = Math.atan2(ax - x, az - z); hall.cyl(0.13, 0.2, 8, x, 4, z, C.dark).box(1.2, 0.3, 1.2, x, 0.15, z, C.steel).box(0.62, 0.62, 1.5, x + sin(a) * 0.7, 8, z + cos(a) * 0.7, C.white, { ry: a, rx: 0.36 }).box(0.44, 0.44, 0.12, x + sin(a) * 1.42, 7.72, z + cos(a) * 1.42, C.dark, { ry: a, rx: 0.36 }); }
  for (const [x, z, s] of [[25, -14, 1.1], [25.2, -9.6, 0.8], [-25, 16.6, 0.9]]) hall.cyl(0.12, 0.16, 2 * s, x, s, z, C.steel).ball(1.5 * s, x, 3 * s, z, C.green, { seg: 12 });
  put(hall, plant);
  // robots: base, a turning body, an upper arm and a forearm with a gripper
  const robots = [[-14, -2.4], [-4.6, -2.4], [4.6, -2.4], [17, 0.4]].map(([x, z], i) => {
    const base = new THREE.Group(), turn = new THREE.Group(), up = new THREE.Group(), fore = new THREE.Group(), hand = new THREE.Group(), big = i === 3 ? 1.3 : 1; base.position.set(x, 0.08, z); base.scale.setScalar(big);
    put(new Kit().cyl(0.95, 1.1, 0.5, 0, 0.25, 0, C.dark, { seg: 24, edge: true }), base); put(new Kit().cyl(0.72, 0.8, 0.9, 0, 0.95, 0, C.yellow, { seg: 20, edge: true }).box(0.9, 0.9, 1, 0, 1.6, 0, C.yellow), turn);
    put(new Kit().cyl(0.46, 0.46, 1.16, 0, 0, 0, C.dark, { rz: PI / 2, seg: 18, edge: true }).box(0.52, 2.5, 0.58, 0, 1.25, 0, C.yellow).cyl(0.38, 0.38, 0.9, 0, 2.5, 0, C.dark, { rz: PI / 2, seg: 18, edge: true }), up);
    put(new Kit().box(0.44, 2.1, 0.46, 0, 1.05, 0, C.yellow).cyl(0.26, 0.26, 0.6, 0, 2.15, 0, C.dark, { rz: PI / 2, seg: 14 }), fore); put(new Kit().box(0.24, 0.5, 0.24, 0, -0.3, 0, C.slate).box(0.86, 0.12, 0.5, 0, -0.58, 0, C.dark).box(0.08, 0.36, 0.44, -0.4, -0.78, 0, C.dark).box(0.08, 0.36, 0.44, 0.4, -0.78, 0, C.dark), hand);
    up.position.y = 1.8; fore.position.y = 2.5; hand.position.y = 2.15; fore.add(hand); up.add(fore); turn.add(up); base.add(turn); plant.add(base); return { turn, up, fore, hand };
  });
  const card = new THREE.BoxGeometry(0.9, 0.86, 0.9), onLine = new THREE.InstancedMesh(card, solidOne(C.card), 9); onLine.castShadow = onLine.receiveShadow = true; onLine.frustumCulled = false; plant.add(onLine);
  // 48 boxes on the pallet, 3 of them not there
  const stack = new Kit(), gap = new Kit(); let nBox = 0; for (let y = 3; y >= 0; y--) for (let b = 2; b >= 0; b--) for (let a = 3; a >= 0; a--, nBox++) (nBox < 3 ? gap : stack).box(0.9, 0.86, 0.9, -12 - 1.41 + a * 0.94, 0.86 + y * 0.9, 9.4 - 0.94 + b * 0.94, nBox < 3 ? '#ffffff' : C.card);
  put(stack, plant); const gapMat = new THREE.MeshLambertMaterial({ color: C.card, clippingPlanes: [cut] }), gapMesh = new THREE.Mesh(gap.geo(), gapMat), okCard = new THREE.Color(C.card), badCard = new THREE.Color('#ef2d1f'); plant.add(gapMesh);
  // the robot's own ground, and the person who walks into it
  const zoneMat = glowMat('#fbbf24', 0.3), zoneEdge = glowMat('#f59e0b', 1), ZW = 9, ZD = 10.4, ZX = 17, ZZ = 3; const zoneFloor = new THREE.Mesh(new THREE.PlaneGeometry(ZW, ZD).rotateX(-PI / 2), zoneMat); zoneFloor.position.set(ZX, 0.14, ZZ); const zoneRim = new THREE.Mesh(new Kit().box(ZW, 0.05, 0.16, 0, 0, ZD / 2, '#fff').box(ZW, 0.05, 0.16, 0, 0, -ZD / 2, '#fff').box(0.16, 0.05, ZD, ZW / 2, 0, 0, '#fff').box(0.16, 0.05, ZD, -ZW / 2, 0, 0, '#fff').geo(), zoneEdge); zoneRim.position.set(ZX, 0.16, ZZ); plant.add(zoneFloor, zoneRim);
  const HANDS = [[-16.6, 8.2, 1.9], [-9.4, 6.4, -2.4], [7.4, 6.6, 2.9], [-1.4, 8.6, 0.9], [11.4, 11.6, 2.2]], hands = new THREE.InstancedMesh(person(true), solid, HANDS.length); hands.castShadow = true; hands.frustumCulled = false; plant.add(hands);
  HANDS.forEach(([x, z, a], i) => { O.position.set(x, 0.08, z); O.rotation.set(0, a, 0); O.scale.setScalar(1); O.updateMatrix(); hands.setMatrixAt(i, O.matrix); });
  const guest = new THREE.Mesh(person(true), solid), sD = boxMesh(1.1, 2.15, 1.1, 0, 0, 0, 0.045); guest.castShadow = true; guest.rotation.y = -2; plant.add(guest); plant.add(sD); sD.material.color.set('#ef2d1f');

  // ── the rover: six wheels on rocking arms ──
  const rover = new THREE.Group(), wheels = []; scene.add(rover);
  { const k = new Kit(); k.box(1.5, 0.42, 2.5, 0, 1.0, 0, C.yellow).box(1.2, 0.2, 1.5, 0, 1.3, -0.25, C.dark).box(0.3, 0.55, 0.3, 0.35, 1.62, 0.85, C.slate).cyl(0.17, 0.17, 0.2, 0.35, 1.98, 0.85, C.dark, { seg: 16, edge: true }).box(0.34, 0.2, 0.16, -0.3, 1.32, 1.18, C.white);
    for (const s of [-1, 1]) { k.bar([0.86 * s, 0.98, 0.1], [0.92 * s, 0.42, 1.25], 0.12, C.dark).bar([0.86 * s, 0.98, 0.1], [0.92 * s, 0.7, -0.62], 0.12, C.dark).bar([0.92 * s, 0.7, -0.62], [0.92 * s, 0.4, -0.05], 0.1, C.dark).bar([0.92 * s, 0.7, -0.62], [0.92 * s, 0.4, -1.25], 0.1, C.dark); for (const z of [1.25, 0, -1.25]) { const w = new THREE.Group(); put(new Kit().cyl(0.38, 0.38, 0.34, 0, 0, 0, '#28323f', { rz: PI / 2, seg: 18, edge: true }).box(0.36, 0.1, 0.6, 0, 0, 0, C.steel).box(0.36, 0.6, 0.1, 0, 0, 0, C.steel), w); w.position.set(1.12 * s, 0.38, z); rover.add(w); wheels.push(w); } }
    for (let i = 0; i < 6; i++) k.cyl(0.06, 0.06, 1.6, -0.3 + (i % 3) * 0.16, 1.47 + floor(i / 3) * 0.12, -0.3, C.rust, { rx: PI / 2, seg: 6 });
    put(k, rover); }

  // ── the nerves: from every eye and ear of the site to the office computer ──
  const NID = { gate: 0, store: 1, cams: 2, body: 3, lift: 4, rover: 5, plant: 6 }, np = [], nn = [], nd = [], ni = [];
  const tube = (id, pts, d0, r = 0.13, seg = 0) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), len = c.getLength(), g = new THREE.TubeGeometry(c, seg || max(6, Math.ceil(len / 1.3)), r, 5).toNonIndexed(), a = g.attributes, u = a.uv.array;
    for (let i = 0; i < a.position.count; i++) { np.push(a.position.array[i * 3], a.position.array[i * 3 + 1], a.position.array[i * 3 + 2]); nn.push(a.normal.array[i * 3], a.normal.array[i * 3 + 1], a.normal.array[i * 3 + 2]); nd.push(d0 + u[i * 2] * len); ni.push(NID[id]); }
    return d0 + len;
  };
  const knob = (id, p, d, r) => { const g = new THREE.IcosahedronGeometry(r, 2), a = g.attributes; for (let i = 0; i < a.position.count; i++) { np.push(a.position.array[i * 3] + p[0], a.position.array[i * 3 + 1] + p[1], a.position.array[i * 3 + 2] + p[2]); nn.push(a.normal.array[i * 3], a.normal.array[i * 3 + 1], a.normal.array[i * 3 + 2]); nd.push(d); ni.push(NID[id]); } };
  { const g = 0.14; let d;
    d = tube('gate', [HUB, [-9.5, g, 24.6], [-14, g, 25.6], [-17, g, 28.5], [-17.4, 1, 31], [-17.4, 7.6, 31]], 0); knob('gate', [-17.4, 7.3, 31], d, 0.36);
    d = tube('gate', [[-14, g, 25.6], [-17.5, g, 21], [-20, g, 17], [ROAD + 2.4, g, 15]], 7); knob('gate', [ROAD + 2.4, 0.2, 15], d, 0.4);
    d = tube('store', [HUB, [-10, g, 21], [-14, g, 13], [-20, g, 8.5], [-27, g, 6], [-28.8, 1, 5], [-28.8, 3.6, 5]], 0); knob('store', [-28.8, 4, 5], d, 0.55); d = tube('store', [[-27, g, 6], [-31, g, 3], [-35.5, 0.3, 0]], 25); knob('store', [-35.5, 0.6, 0], d, 0.45);
    d = tube('cams', [HUB, [-4, g, 25.5], [6, g, 28], [22, g, 28.5], [33, g, 27], [35.2, 1, 25], [35.2, 7.6, 25]], 0); knob('cams', [35.2, 7.3, 25], d, 0.36);
    d = tube('cams', [HUB, [-13, g, 18], [-15.5, g, 6], [-15, g, -8], [-14, 1, -15], [-14, 7.6, -15]], 0); knob('cams', [-14, 7.3, -15], d, 0.36);
    d = tube('cams', [HUB, [2, g, 21], [17.5, g, 14], [20.5, g, 0], [20.5, g, -14], [20, 1, -22], [20, 7.6, -22]], 0); knob('cams', [20, 7.3, -22], d, 0.36);
    d = tube('lift', [HUB, [0, g, 20], [11, g, 15.5], [KX, g, 6], [KX, 2, KZ], [KX, 20, KZ], [KX, MAST - 1, KZ]], 0, 0.15); knob('lift', [KX, MAST - 0.5, KZ], d, 0.8);
    d = tube('rover', [HUB, [-4, g, 21.5], [0, g, 20.4], [2.6, g, 19.6], [10, g, 19], [15, g, 17.4], [17, 0.5, 16]], 0, 0.1);
    // the factory hangs on the same computer
    { const p = (x, y, z) => [PX + x, y, PZ + z]; const trunk = [HUB, [-4, g, 26.5], [4, g, 31], [16, g, 40], p(-30, g, 3.4), p(-21, 0.22, 3.4)]; d = tube('plant', trunk, 0, 0.2); let at = p(-21, 0.22, 3.4), D = d;
      for (const [x, z] of [[-14, -2.4], [-4.6, -2.4], [4.6, -2.4]]) { const q = p(x, 0.22, 3.4), e = tube('plant', [at, q], D, 0.17); const f = tube('plant', [q, p(x + 0.5, 0.22, 2.4), p(x + 0.2, 0.22, 0), p(x, 0.5, z + 0.9), p(x, 2, z)], e, 0.11); knob('plant', p(x, 2, z), f, 0.42); const m2 = tube('plant', [p(x, 0.6, z - 0.9), p(x - 1.5, 0.22, -6), p(x - 3.4, 1, -9.2)], f, 0.1); knob('plant', p(x - 3.4, 1.6, -9.2), m2, 0.32); at = q; D = e; }
      let e = tube('plant', [at, p(12, 0.22, 3.4), p(17, 0.22, 2.2), p(17, 2.4, 0.4)], D, 0.15); knob('plant', p(17, 2.4, 0.4), e, 0.5);
      e = tube('plant', [p(12, 0.22, 3.4), p(20.4, 0.22, -2.4), p(24.7, 1, -3.2), p(24.7, 7.6, -3.2)], D + 8, 0.13); knob('plant', p(24.7, 7.3, -3.2), e, 0.4);
      e = tube('plant', [p(-21, 0.22, 3.4), p(-22.4, 0.22, 9), p(-22.6, 1, 16.6), p(-22.6, 7.6, 16.6)], d, 0.13); knob('plant', p(-22.6, 7.3, 16.6), e, 0.4); }
    // the spinal cord of the building, thicker, with nerves out to every corner
    const cord = [HUB, [-5, g, 18.5], [-1.5, g, 12], [0, 0.4, 5], [0, 1.4, 0.2]]; d = tube('body', cord, 0, 0.24);
    let last = [0, 1.4, 0.2]; for (let f = 0; f < FLOORS; f++) { const y = (f + 1) * FH - 0.7, next = [0.25 * sin(f * 1.7), y, 0.2 + 0.25 * cos(f * 1.7)]; d = tube('body', [last, next], d, 0.3 - f * 0.014, 4); knob('body', next, d, 0.42); last = next;
      for (const [x, z, bend] of [[9.7, 9.7, 1], [-9.7, 9.7, -1], [9.7, -9.7, -1], [-9.7, -9.7, 1], [0, 9.9, 1], [9.9, 0, -1], [-9.9, 0, 1]]) { const e = tube('body', [next, [x * 0.35 - z * 0.12 * bend, y - 0.1, z * 0.35 + x * 0.12 * bend], [x * 0.72 + z * 0.08 * bend, y - 0.25, z * 0.72 - x * 0.08 * bend], [x, y - 0.5, z]], d, 0.1); knob('body', [x, y - 0.5, z], e, 0.24); } } }
  const nerveGeo = new THREE.BufferGeometry(); nerveGeo.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); nerveGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); nerveGeo.setAttribute('aD', new THREE.Float32BufferAttribute(nd, 1)); nerveGeo.setAttribute('aI', new THREE.Float32BufferAttribute(ni, 1));
  const NU = { ...U, uOn: { value: new Float32Array(7) }, uCut: { value: 60 }, uNv: { value: 0 }, uTop: { value: 32 }, uPlant: { value: 1 }, uNear: { value: 0 } };
  const nerves = new THREE.Mesh(nerveGeo, new THREE.ShaderMaterial({ transparent: true, uniforms: NU,
    vertexShader: `attribute float aD, aI; varying float d, y, on, glow; varying vec3 n; uniform float uOn[7], uTime, uCut, uNv, uTop, uNear, uPlant;
      void main(){ int i = int(aI + 0.5); float o = 0.0; for (int k = 0; k < 7; k++) if (k == i) o = uOn[k]; d = aD; y = position.y; on = max(o, uNv * smoothstep(-0.6, 0.6, y - uCut)); if (i == 3 && y > uTop) on = 0.0; if (i == 6) on *= uPlant;
        float w = fract(aD / 17.0 + uTime * 0.42); glow = pow(w, 7.0) + 0.35 * pow(fract(aD / 17.0 + uTime * 0.42 + 0.5), 9.0); n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * (glow * mix(0.16, 0.05, uNear) - 0.075 * uNear), 1.0); }`,
    fragmentShader: `varying float d, y, on, glow; varying vec3 n; uniform float uNight, uFlat;
      void main(){ if (on < 0.02) discard; float f = 0.72 + 0.28 * normalize(n).z; vec3 day = mix(vec3(0.98, 0.66, 0.08), vec3(0.80, 0.30, 0.0), glow), night = mix(vec3(0.72, 0.42, 0.06), vec3(1.0, 0.93, 0.62), glow); gl_FragColor = vec4(mix(day, night, uNight) * f, on * mix(0.9, 1.0, glow)); }` })); nerves.frustumCulled = false; nerves.renderOrder = 3; scene.add(nerves);
  const hub = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true })); hub.position.set(...HUB); hub.renderOrder = 4; scene.add(hub);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv - 0.5; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * 13.0; gl_Position = projectionMatrix * c; }', fragmentShader: 'varying vec2 u; uniform float uA; void main(){ float r = length(u) * 2.0; gl_FragColor = vec4(1.0, 0.72, 0.15, uA * pow(max(0.0, 1.0 - r), 2.4)); }' })); halo.position.set(...HUB); halo.renderOrder = 2; scene.add(halo);
  // the desk with the computer inside the office, seen once the walls are lines
  const desk = new Kit(); desk.box(2.6, 0.1, 1, -8, 1.15, 22.4, C.slate).box(1.5, 0.95, 0.08, -8, 1.95, 22.3, C.dark).box(0.4, 0.3, 0.2, -8, 1.3, 22.3, C.dark); const deskMesh = new THREE.Mesh(desk.geo(), new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(deskMesh);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); { const c = document.createElement('canvas'), x = c.getContext('2d'), im = new Image(), t = new THREE.CanvasTexture(c); c.width = 340; c.height = 200; t.colorSpace = THREE.SRGBColorSpace; const face = () => { x.fillStyle = '#101a30'; x.fillRect(0, 0, 340, 200); }; face(); im.onload = () => { face(); const k = 130 / im.naturalHeight; x.drawImage(im, 170 - im.naturalWidth * k / 2, 35, im.naturalWidth * k, 130); t.needsUpdate = true; }; im.src = 'rta-logo.png'; screen.material.map = t; }
  screen.position.set(-8, 1.95, 22.35); scene.add(screen);

  // the line that travels down when the solid turns into lines
  const scanBar = new THREE.Mesh(new Kit().frame(24, 0.02, 24, 0, 0, 0, 0.13, '#ffffff').geo(), glowMat('#f59e0b', 0)); scene.add(scanBar);
  // reach of the crane on the plan
  const ring = new THREE.Group(); ring.position.set(KX, 0.4, KZ); const disc = new THREE.Mesh(new THREE.CircleGeometry(JIB, 90).rotateX(-PI / 2), glowMat('#fbbf24', 0)), rim = new THREE.Mesh(new THREE.RingGeometry(JIB - 0.28, JIB, 120).rotateX(-PI / 2), glowMat('#d97706', 0)); disc.renderOrder = rim.renderOrder = 6; disc.material.depthTest = rim.material.depthTest = false; ring.add(disc, rim); scene.add(ring);
  // the ink of the site plan
  const ink = new Kit(), I = (x0, z0, x1, z1, w = 0.32) => ink.box(x0 === x1 ? w : abs(x1 - x0) + w, 0.02, z0 === z1 ? w : abs(z1 - z0) + w, (x0 + x1) / 2, 0, (z0 + z1) / 2, '#ffffff', { edge: false });
  const R4 = (x0, z0, x1, z1, w) => { I(x0, z0, x1, z0, w); I(x0, z1, x1, z1, w); I(x0, z0, x0, z1, w); I(x1, z0, x1, z1, w); }, dash = (x0, z0, x1, z1, w = 0.42) => { const n = Math.round(hypot(x1 - x0, z1 - z0) / 2.2); for (let i = 0; i < n; i++) I(mix(x0, x1, i / n), mix(z0, z1, i / n), mix(x0, x1, (i + 0.55) / n), mix(z0, z1, (i + 0.55) / n), w); };
  R4(-10.4, -10.4, 10.4, 10.4, 0.55); for (const a of xs.slice(1, 5)) { I(a, -10.4, a, 10.4, 0.1); I(-10.4, a, 10.4, a, 0.1); } for (const a of xs) for (const b of xs) ink.box(0.8, 0.02, 0.8, a, 0, b, '#ffffff', { edge: false });
  R4(L, T, R, B, 0.4); R4(-40.4, -9.8, -28, 5.8); ink.bar([-40.4, 0, -9.8], [-28, 0, 5.8], 0.12, '#ffffff').bar([-28, 0, -9.8], [-40.4, 0, 5.8], 0.12, '#ffffff'); R4(-12.2, 20.1, -3.8, 23.9); R4(20.5, 5.7, 33.5, 8.3); R4(9.8, 22.6, 16.2, 25.4, 0.25); R4(ROAD - 4, 7.5, ROAD + 4, 20.5, 0.22);
  dash(ROAD, 47, ROAD, 22); dash(ROAD, 7, ROAD, -13); I(L, 38.5, ROAD - 5, 38.5, 0.14); I(ROAD + 5, 38.5, R, 38.5, 0.14); for (const x of [L, ROAD - 5, ROAD + 5, R]) I(x, 37.4, x, 39.6, 0.14);
  const inkMat = new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, depthTest: false }), inkMesh = new THREE.Mesh(ink.geo(), inkMat); inkMesh.renderOrder = 7; inkMesh.position.y = 0.3; scene.add(inkMesh);
  // quality: a sheet of light that reads the front of the building
  const readerMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; uniform float uA; void main(){ float l = smoothstep(0.03, 0.0, abs(u.y - 0.985)); gl_FragColor = vec4(1.0, 0.68, 0.1, uA * (l * 0.95 + 0.42 * pow(u.y, 3.0))); }' });
  const reader = new THREE.Mesh(new THREE.PlaneGeometry(23, 5), readerMat); reader.position.z = 11.4; reader.renderOrder = 5; const reader2 = new THREE.Mesh(new THREE.PlaneGeometry(23, 5).rotateY(PI / 2), readerMat); reader2.position.x = 11.4; reader2.renderOrder = 5; scene.add(reader, reader2);
  const flaws = [[-6, 14.2, 10.6], [6, 20.6, 10.6], [10.6, 17.4, -2]].map(([x, y, z]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: '#ef2d1f', transparent: true })); m.position.set(x, y, z); scene.add(m); return m; });
  // reality capture: the site as points, appearing around a person who walks
  const PN = 30000, cloud = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) { let x, y, z; const q = rnd(); if (q < 0.4) { x = -40 + rnd() * 76; z = -26 + rnd() * 58; y = 0.15; } else if (q < 0.86) { const s = floor(rnd() * 4), u = -10.4 + rnd() * 20.8; x = s < 2 ? u : s === 2 ? 10.45 : -10.45; z = s < 2 ? (s ? 10.45 : -10.45) : u; y = rnd() < 0.62 ? (1 + floor(rnd() * 5)) * FH - rnd() * 0.32 : rnd() * 16; if (y % FH < 2.8) { const a = xs[floor(rnd() * 6)]; if (s < 2) x = a + rnd() * 0.4 - 0.2; else z = a + rnd() * 0.4 - 0.2; } } else if (q < 0.95) { x = 20.5 + rnd() * 13; z = rnd() < 0.5 ? 8.35 : 5.7; y = rnd() * 2.8; } else { const a = rnd() * 6.28, r = rnd() * 3.4; x = 27 + cos(a) * r; z = -14 + sin(a) * r; y = 2.4 * (1 - r / 3.4); } cloud.set([x, y, z], i * 3); }
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(cloud, 3)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uA: { value: 0 }, uC: { value: new THREE.Vector2() }, uPx: { value: 3 } },
    vertexShader: 'uniform float uTime, uPx, uA; uniform vec2 uC; varying float a, s; void main(){ float r = distance(position.xz, uC), w = mod(uTime * 13.0, 62.0); s = smoothstep(5.0, 0.0, abs(r - w)); a = uA * (0.55 + 0.45 * s) * (1.0 - smoothstep(40.0, 56.0, r)); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = uPx * (1.0 + s * 0.9); }',
    fragmentShader: 'varying float a, s; uniform float uNight; void main(){ vec3 day = mix(vec3(0.2, 0.28, 0.4), vec3(0.85, 0.38, 0.0), s), night = mix(vec3(0.95, 0.66, 0.2), vec3(1.0, 0.95, 0.7), s); gl_FragColor = vec4(mix(day, night, uNight), a); }' })); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);

  // ── three small models for the downloads, drawn by the same renderer and copied into their own canvases ──
  const minis = {};
  { const S = () => { const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#c9d4e2', 2.1)); const d = new THREE.DirectionalLight('#fff4de', 2.2); d.position.set(-6, 10, 9); s.add(d); const g = new THREE.Group(); s.add(g); return { s, g }; };
    const free = new THREE.MeshLambertMaterial({ vertexColors: true }), show = (kit, g) => { g.add(new THREE.Mesh(kit.geo(), free), new THREE.LineSegments(kit.lines(), edge)); };
    const a = S(); makeTruck(a.g); a.g.children.forEach((c) => { if (c.isMesh && c.material === solid) c.material = free; }); a.g.position.set(0, -1.5, 0); minis.truck = { ...a, v: 7.4, w: 12.6, el: 17, az: 40 };
    const b = S(), k = new Kit(); k.cyl(0.2, 0.2, 3.2, 0, -1.9, -0.6, C.dark, { edge: true }).cyl(0.75, 0.85, 0.25, 0, -3.4, -0.6, C.slate, { seg: 28, edge: true }).box(0.3, 0.3, 1, 0, -0.35, -0.6, C.dark).box(1.5, 1.4, 3.2, 0, 0.6, 0, C.white, { rx: 0.18 }).box(1.8, 0.16, 3.9, 0, 1.42, 0.12, C.yellow, { rx: 0.18 }).cyl(0.56, 0.56, 0.4, 0, 0.3, 1.72, C.dark, { rx: PI / 2 + 0.18, seg: 28, edge: true }).cyl(0.36, 0.36, 0.06, 0, 0.27, 1.95, C.glass, { rx: PI / 2 + 0.18, seg: 24, edge: true }).cyl(0.09, 0.09, 0.05, 0.42, 1.0, 1.52, C.red, { rx: PI / 2 + 0.18 }); show(k, b.g); minis.camera = { ...b, v: 6.6, w: 7, el: 8, az: 32 };
    const c = S(), q = new Kit(); q.box(8, 0.12, 5.6, 0, -1.1, 0, C.white).box(1, 0.05, 5.4, -2.5, -1.02, 0, C.road).box(3.2, 0.05, 1, -1.2, -1.02, 1.5, C.road); for (let i = 0; i < 4; i++) q.box(2.2, 0.36, 2.2, 1.2, -0.84 + i * 0.44, -0.5, i % 2 ? C.slab : C.pale).box(1.9, 0.08, 1.9, 1.2, -0.62 + i * 0.44, -0.5, C.slate, { edge: false });
    q.box(1.3, 0.4, 1.6, -3.1 + -0.05, -0.8, -1.4, C.slate).box(1.1, 0.34, 0.5, 2.9, -0.86, 1.8, C.yellow).bar([2.95, -1, -1.2], [2.95, 2.6, -1.2], 0.14, C.yellow).bar([3.7, 2.4, -1.2], [-0.4, 2.4, -1.2], 0.12, C.yellow).bar([2.95, 3, -1.2], [0.6, 2.4, -1.2], 0.04, C.dark).bar([2.95, 3, -1.2], [3.7, 2.4, -1.2], 0.04, C.dark).bar([0.6, 2.4, -1.2], [0.6, 1.4, -1.2], 0.04, C.dark).box(0.5, 0.14, 0.2, 0.6, 1.35, -1.2, C.rust); show(q, c.g);
    const flag = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.02, 60).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d97706' })); flag.position.set(1.2, -1.02, -0.3); c.g.add(flag); minis.plan = { ...c, v: 7.2, w: 10, el: 32, az: 28 };
    for (const m of Object.values(minis)) m.sun = m.s.children[1], m.sky = m.s.children[0]; }
  const miniCam = new THREE.PerspectiveCamera(24, 1, 0.5, 90);

  // ── drawing ──
  let W0 = 1, H0 = 1; const keys = Object.keys(BASE), S = { ...SHOTS.hero }, night = { v: opt.dark() ? 1 : 0, painted: -1 }, V = new THREE.Vector3(), rgb = (a, b, k, out) => out.set(a).lerp(rgb.t.set(b), k); rgb.t = new THREE.Color();
  const paneA = new THREE.Color(), paneB = new THREE.Color();
  function paintNight(k) {
    if (abs(k - night.painted) < 0.002) return; night.painted = k; U.uNight.value = k;
    sky.intensity = mix(2.15, 0.72, k); rgb('#ffffff', '#7f9ad0', k, sky.color); rgb('#dbe4ee', '#141d33', k, sky.groundColor); sun.intensity = mix(2.0, 0.75, k); rgb('#fff6e8', '#9db8ff', k, sun.color);
     fall.material.opacity = mix(0.16, 0.4, k);
    rgb('#334155', '#b6c5dd', k, edge.color); rgb('#64748b', '#8fa3c2', k, ghostMat.color); rgb('#64748b', '#5d7196', k, sheet.material.uniforms.uInk.value); rgb('#f4f7fb', '#101a30', k, U.uPaper.value); rgb('#b45309', '#fbbf24', k, amberLine.color); rgb('#334155', '#8294b0', k, rope.material.color);
    for (let i = 0; i < N; i++) { paneA.set('#a9bdd1').lerp(paneB.set('#c4d3e1'), lit[i]); paneB.set(lit[i] > 0.42 ? '#ffce73' : '#1b2947').multiplyScalar(lit[i] > 0.42 ? 0.65 + 0.4 * lit[i] : 1); panes.setColorAt(i, paneA.lerp(paneB, k)); } panes.instanceColor.needsUpdate = true;
    for (const m of Object.values(minis)) { m.sky.intensity = mix(2.1, 1.05, k); m.sun.intensity = mix(2.2, 1.7, k); }
  }
  function size() { W0 = canvas.clientWidth || innerWidth; H0 = canvas.clientHeight || innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W0, H0, false); cam.aspect = W0 / H0; points.material.uniforms.uPx.value = 2.7 * ratio; }
  size();
  const place = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x * 0.5 + 0.5) * W0, (-V.y * 0.5 + 0.5) * H0, V.z < 1]; };

  let frame = 0, intro = opt.still ? 1 : 0;
  function draw(goal, time, dt, sway) {
    const k = opt.still ? 1 : 1 - exp(-5.5 * dt); for (const q of keys) S[q] += (goal[q] - S[q]) * k;
    const nk = opt.dark() ? 1 : 0; night.v = opt.still ? nk : night.v + clamp(nk - night.v, -dt * 1.8, dt * 1.8); paintNight(ease(night.v));
    U.uTime.value = opt.still ? 2.2 : time; intro = min(1, intro + dt / 2.1); const inn = 1 - Math.pow(1 - intro, 3);
    const built = S.built * inn, roof = max(0, floor(built + 0.001)) * FH;

    // camera
    const tall = 2 * tan(S.fov * PI / 360), v = max(S.v, S.w / cam.aspect), d = v / tall, az = (S.az + sway.x * 3.2 * (1 - S.flat) + (1 - inn) * -16) * PI / 180, el = clamp(S.el - sway.y * 1.8 * (1 - S.flat), 2, 89.6) * PI / 180;
    cam.fov = S.fov; cam.position.set(S.tx + d * sin(az) * cos(el), S.ty + d * sin(el), S.tz + d * cos(az) * cos(el)); cam.near = max(0.5, d - 110, min(0.7 * d, 0.85 * d * sin(el) / sin(min(PI / 2, el + Math.atan(tan(S.fov * PI / 360) * (1 + 2 * abs(S.oy))))))); // posts that pass right in front of the lens are cut away, the ground never is
    cam.far = d + 260; cam.lookAt(S.tx, S.ty, S.tz); cam.setViewOffset(W0, H0, -S.ox * W0, S.oy * H0, W0, H0);

    // what is where
    // the factory: folds up out of the ground when the camera comes for it
    const fac = ease(clamp(S.fac * 1.15)); plant.visible = fac > 0.01; plant.scale.y = max(0.001, fac);
    if (plant.visible) {
      robots.forEach((r, i) => { const u = opt.still ? 0.6 + i : time * 0.85 + i * 1.9, d = 0.5 + 0.5 * sin(u * 1.9), side = i === 3 ? 0.75 : 0.5; r.turn.rotation.y = side * sin(u * 0.95) + (i === 3 ? -0.2 : 0); r.up.rotation.x = 0.38 + 0.3 * d; r.fore.rotation.x = 1.5 - 0.12 * d; r.hand.rotation.x = -(r.up.rotation.x + r.fore.rotation.x); });
      for (let i = 0; i < 9; i++) { const x = -21.4 + ((opt.still ? 0 : time * 1.5) + i * 3.9) % 35.1; O.position.set(x, 1.48, 1); O.rotation.set(0, 0, 0); O.scale.setScalar(clamp(min(x + 21.5, 13.7 - x) * 2.5, 0.001, 1)); O.updateMatrix(); onLine.setMatrixAt(i, O.matrix); } onLine.instanceMatrix.needsUpdate = true;
      gapMat.color.copy(okCard).lerp(badCard, S.gap); gapMesh.position.y = 0.3 * S.gap;
      const inside = ease(clamp(S.zone * 1.3 - 0.3)); zoneMat.color.set('#fbbf24').lerp(badBar, inside); zoneEdge.color.copy(zoneMat.color); zoneMat.opacity = mix(0.12, 0.3, S.zone); guest.position.set(mix(24.2, 19.7, inside), 0.08, mix(12, 6.8, inside)); sD.position.set(guest.position.x, 1.1, guest.position.z); sD.visible = inside > 0.5; sD.material.opacity = clamp(inside * 2 - 1);
    }
    // the sun's shadow covers what the camera looks at
    if (abs(S.sr - shade.r) + abs(S.sx - shade.x) + abs(S.sz - shade.z) > 0.01) { shade.r = S.sr; shade.x = S.sx; shade.z = S.sz; sun.target.position.set(S.sx, 0, S.sz); sun.target.updateMatrixWorld(); sun.position.set(S.sx - 69, 93, S.sz + 66); Object.assign(sun.shadow.camera, { left: -S.sr, right: S.sr, top: S.sr, bottom: -S.sr * 0.8 }); sun.shadow.camera.updateProjectionMatrix(); }
    cut.constant = S.clip; above.constant = -built * FH - 0.05; 
    edge.opacity = S.ink * mix(mix(0.26, 0.62, clamp((44 - S.clip) / 44)), 0.35, S.flat) * mix(1, 0.75, night.v); ghostMat.opacity = S.ghost * 0.8 * (1 - S.cells); sun.shadow.intensity = 1 - S.flat; fall.visible = S.flat < 0.9;
    floors.forEach((g, i) => { const e = clamp(built - i); g.visible = e > 0.001; g.position.y = i * FH + (1 - ease(e)) * 7; });
    crown.visible = built > 0.4 && S.clad < 0.93 && S.cells < 0.3; crown.position.y = roof + (built % 1 > 0.02 && built < 10 ? 0 : 0);
    walls.count = panes.count = Math.round(clamp(S.clad * inn) * N); walls.visible = panes.visible = walls.count > 0; setCells(S.cells);
    const slew = 2.62 + (opt.still ? 0 : 0.42 * sin(time * 0.13)), out = 19 + (opt.still ? 0 : 4 * sin(time * 0.19)); top.rotation.y = slew; hook.position.x = out; const low = min(MAST - 6, max(roof + 5.5, 9) + (opt.still ? 1 : 1.6 * sin(time * 0.31))); hung.position.y = low; rope.scale.y = MAST - 1 - low - 2.3; rope.position.y = (MAST - 1 + low + 2.3) / 2;
    tower.visible = S.crane > 0.01; tower.position.y = -(1 - S.crane) * 54;
    truck.position.z = S.truck; boom.rotation.z = -1.25 * ease(clamp(1.5 - abs(S.truck - 33) / 12)); truck.visible = S.truck < 60;
    lost.material.color.copy(okBar).lerp(badBar, S.miss); lost.material.opacity = mix(1, 0.8, S.miss); lost.position.y = 0.5 * S.miss;
    ladder.visible = S.ladder > 0.02; ladder.position.y = (1 - S.ladder) * 3.4; ladder.scale.setScalar(max(0.001, 1)); ladder.position.x = (1 - S.ladder) * -9;
    for (const b of [bLadder, bGen, bBags]) { b.visible = S.boxes > 0.02; b.material.opacity = S.boxes; } bLadder.material.color.set(S.ladder < 0.5 ? '#ef2d1f' : '#f59e0b');
    cone.visible = S.cone > 0.02; cone.material.opacity = 0.17 * S.cone * mix(1, 0.8, night.v);
    FOLK.forEach(([x, z, r, a, sp, up], i) => { const q = opt.still ? 0 : sin(time * sp * 0.5 + i * 2) * r, dir = cos(time * sp * 0.5 + i * 2) > 0 ? 0 : PI; O.position.set(x + sin(a) * q, up ? roof + 0.02 : 0.05, z + cos(a) * q); O.rotation.set(0, a + (r > 1 && !opt.still ? dir : 0), 0); O.scale.setScalar(up && built < 0.9 ? 0.0001 : up && (S.clad > 0.95 || S.cells > 0.4) ? 0.0001 : 1); O.updateMatrix(); crew.setMatrixAt(i, O.matrix); }); crew.instanceMatrix.needsUpdate = true;
    for (const b of [sA, sB, sC]) { b.visible = S.safe > 0.02; b.material.opacity = S.safe; }
    heat.forEach((m, i) => { const u = opt.still ? (i + 1) / 4 : (time * 0.32 + i / 3) % 1; m.visible = S.heat > 0.02; m.position.set(4.8, roof + 0.2, 4.6); m.scale.setScalar(1 + u * 6.5); m.material.opacity = S.heat * (1 - u) * 0.95; });
    const rx = opt.still ? 0 : sin(time * 0.35) * 1.5; rover.position.set(17 + rx * 0.9, 0.04 + 0.03 * sin(time * 5) * (opt.still ? 0 : 1), 16 - rx * 0.35); rover.rotation.y = 1.94; wheels.forEach((w) => { w.rotation.x = rx * 2.5; });
    reader.visible = reader2.visible = S.spec > 0.02; readerMat.uniforms.uA.value = S.spec; reader.position.y = reader2.position.y = opt.still ? 18 : 16 + 11 * sin(time * 0.55); flaws.forEach((m) => { m.visible = S.spec > 0.02; m.material.opacity = S.spec; m.scale.setScalar(opt.still ? 1 : 1 + 0.25 * sin(time * 4 + m.position.x)); });
    points.visible = S.scan > 0.02; points.material.uniforms.uA.value = S.scan; points.material.uniforms.uC.value.set(-2, 14);
    const on = NU.uOn.value; on[0] = S.gate; on[1] = S.store; on[2] = S.cams; on[3] = S.body; on[4] = 0; on[5] = S.rover; on[6] = S.plant * clamp(S.fac * 4 - 3); NU.uPlant.value = clamp(S.fac * 4 - 3); lampD.intensity = 150 * U.uNight.value * S.fac; NU.uNear.value = 1 - clamp((v - 9) / 40); { const nn = U.uNight.value, far = 1 - NU.uNear.value; lampA.intensity = mix(26, 120, far) * nn; lampB.intensity = mix(20, 110, far) * nn; lampC.intensity = mix(45, 100, far) * nn; } NU.uCut.value = S.clip; NU.uNv.value = S.nv; NU.uTop.value = roof + 0.4;
    const hubOn = max(S.nv * clamp((8 - S.clip) / 6), 0); hub.visible = hubOn > 0.02; hub.material.opacity = 0; halo.visible = hubOn > 0.02; halo.material.uniforms.uA.value = hubOn * (1 - 0.5 * NU.uNear.value) * (0.62 + (opt.still ? 0 : 0.2 * sin(time * 2.6))); hub.scale.setScalar(0.3);
    const cutting = S.nv * clamp(1 - abs(S.clip - 24) / 27) + (S.clad > 0.9 && S.clip < 40 ? clamp((40 - S.clip) / 20) : 0); scanBar.visible = cutting > 0.02; scanBar.position.y = S.clip; scanBar.material.opacity = min(1, cutting * 1.6);
    const drawn = ease(clamp(S.flat * 2.6 - 1.6)); inkMesh.visible = drawn > 0.01; inkMat.opacity = drawn; inkMat.color.copy(edge.color); U.uFlat.value = 0.74 * S.flat;
    ring.visible = S.reach > 0.02; disc.material.opacity = 0.17 * S.reach; rim.material.opacity = S.reach;

    if (frame++ % 2 === 0 || opt.still) renderer.shadowMap.needsUpdate = S.fade > 0.02;
    if (S.fade > 0.01) renderer.render(scene, cam); else renderer.clear();
    return S;
  }
  // one small model into a 2D canvas; must run before draw() in the same frame
  function mini(name, target, time) {
    const m = minis[name], w = target.width, hh = target.height, x = target.getContext('2d'); if (!w || !m) return;
    const pw = w / ratio, ph = hh / ratio; if (pw > W0 || ph > H0) return;
    m.g.rotation.y = opt.still ? 0 : time * 0.35; miniCam.aspect = w / hh; const d = max(m.v, m.w / miniCam.aspect) / (2 * tan(12 * PI / 180)), a = m.az * PI / 180, e = m.el * PI / 180; miniCam.position.set(d * sin(a) * cos(e), d * sin(e), d * cos(a) * cos(e)); miniCam.lookAt(0, 0, 0); miniCam.updateProjectionMatrix();
    renderer.setScissorTest(true); renderer.setViewport(0, 0, pw, ph); renderer.setScissor(0, 0, pw, ph); renderer.clear(); cut.constant = 60; renderer.render(m.s, miniCam);
    x.clearRect(0, 0, w, hh); x.drawImage(canvas, 0, canvas.height - hh, w, hh, 0, 0, w, hh);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W0, H0);
  }
  return { draw, mini, size, place, get ratio() { return ratio; }, slower() { if (ratio > 1) { ratio = max(1, ratio - 0.3); size(); return true; } if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; return true; } return false; }, spots: { short: [ROAD + 0.6, 3.1, 17.6], ladder: [22.6, 4.7, 9.4], pinGate: [ROAD, 1, 14], pinYard: [22.6, 1, 9.4], crane: [KX + 14, 1, KZ - 21], pGate: [ROAD + 8, 0, 31.6], pStore: [-34.2, 0, -13.5], pHouse: [0, 0, 15.4], pOffice: [-8, 0, 28.4], helmet: [3.75, 2.15, 14.4], boxes: [PX - 11.5, 4.7, PZ + 10.4], zone: [PX + 19.7, 2.3, PZ + 6.8], aSite: [0, 34, 0], aPlant: [PX, 12.5, PZ - 8] }, info: () => renderer.info.render };
}
