// "We model the system underneath": one cloud of points that becomes a different model for each venture.
// Plain WebGL, no library, so it also runs on phones.
const TAU = Math.PI * 2;

export const VENTURES = [
  { id: 'raptor', name: 'Raptor', color: '#b58aff', day: '#7c3aed' },
  { id: 'rta', name: 'rta', color: '#fbbf24', day: '#92580a' },
  { id: 'coral', name: 'Coral', color: '#35c4e0', day: '#0e7490' },
  { id: 'vapus', name: 'Vapus', color: '#34d399', day: '#047857' },
  { id: 'shakti', name: 'Shakti', color: '#dccfa6', day: '#6b5a24' },
  { id: 'eklavya', name: 'Eklavya', color: '#ff6b81', day: '#be123c' },
  { id: 'aether', name: 'Aether Labs', color: '#6ea8ff', day: '#1d4ed8' },
  { id: 'systems', name: 'Shoonya Systems', color: '#8fe3c4', day: '#0f766e' },
];

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const jit = (a) => (rnd() - 0.5) * a;

// every model is a list of [x, y, z, brightness, tag]; tag is free for the model's own movement
function onLines(n, segs, jitter = 0.004) {
  const len = segs.map((s) => Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]) * (s[7] || 1));
  const total = len.reduce((a, b) => a + b, 0), out = [];
  segs.forEach((s, k) => {
    const c = Math.max(1, Math.round(n * len[k] / total));
    for (let i = 0; i < c; i++) {
      const f = (i + rnd() * 0.6) / c;
      out.push([s[0] + (s[3] - s[0]) * f + jit(jitter), s[1] + (s[4] - s[1]) * f + jit(jitter), s[2] + (s[5] - s[2]) * f + jit(jitter), s[6] ?? 0.7, s[8] || 0]);
    }
  });
  return out;
}
const circle = (r, y, b, w = 1, tag = 0, seg = 72, sx = 1, sz = 1) => Array.from({ length: seg }, (_, i) => {
  const a = i / seg * TAU, c = (i + 1) / seg * TAU;
  return [Math.cos(a) * r * sx, y, Math.sin(a) * r * sz, Math.cos(c) * r * sx, y, Math.sin(c) * r * sz, b, w, tag];
});

const MODELS = {
  // the sales brain: two folded halves, a cerebellum and a stem
  raptor(n) {
    const out = [];
    while (out.length < n * 0.86) {
      const u = rnd() * 2 - 1, a = rnd() * TAU, q = Math.sqrt(1 - u * u);
      let x = q * Math.cos(a), y = u, z = q * Math.sin(a);
      const fold = Math.abs(Math.sin(5.2 * z + 2.6 * Math.sin(3.1 * y + 1.3 * x) + 2.2 * Math.sin(4.3 * x + z * 2)) * 0.6 + Math.sin(7 * y + 2.4 * Math.sin(3.7 * z)) * 0.4);
      if (rnd() > 0.18 + fold) continue;
      const r = 0.9 + 0.1 * Math.sqrt(fold);
      const flat = y < -0.25 ? 0.62 : 1;
      const side = x < 0 ? -1 : 1;
      out.push([x * 0.6 * r + side * 0.028, y * 0.6 * r * flat + 0.12, z * 0.82 * r, 0.2 + 0.8 * fold * fold, rnd()]);
    }
    while (out.length < n * 0.95) {
      const u = rnd() * 2 - 1, a = rnd() * TAU, q = Math.sqrt(1 - u * u), stripe = 0.5 + 0.5 * Math.sin(u * 30);
      out.push([q * Math.cos(a) * 0.36, u * 0.19 - 0.33, q * Math.sin(a) * 0.24 - 0.5, 0.15 + 0.6 * stripe, rnd()]);
    }
    while (out.length < n) {
      const f = rnd(), a = rnd() * TAU, r = 0.1 - 0.03 * f;
      out.push([Math.cos(a) * r, -0.28 - f * 0.48, Math.sin(a) * r - 0.2 - f * 0.1, 0.5, rnd()]);
    }
    return out;
  },
  // a frame going up, with its tower crane
  rta(n) {
    const s = [], X = [-0.5, -0.18, 0.14], Z = [-0.32, 0, 0.32], base = -0.68, fl = 0.2;
    const top = (i, k) => (i === 2 ? 4 : i === 1 && k === 2 ? 4 : 5);
    X.forEach((x, i) => Z.forEach((z, k) => s.push([x, base, z, x, base + fl * top(i, k), z, 0.95, 1.3])));
    for (let f = 0; f <= 5; f++) {
      const y = base + f * fl;
      X.forEach((x, i) => { for (let k = 0; k < 2; k++) if (f <= Math.min(top(i, k), top(i, k + 1))) s.push([x, y, Z[k], x, y, Z[k + 1], 0.6]); });
      Z.forEach((z, k) => { for (let i = 0; i < 2; i++) if (f <= Math.min(top(i, k), top(i + 1, k))) s.push([X[i], y, z, X[i + 1], y, z, 0.6]); });
      if (f && f < 4) for (let j = 1; j < 9; j++) { const x = -0.5 + 0.64 * j / 9; s.push([x, y, -0.32, x, y, 0.32, 0.16, 0.7]); }
    }
    for (let f = 0; f < 3; f++) { const y = base + f * fl; s.push([-0.5, y, 0.32, -0.18, y + fl, 0.32, 0.4], [-0.18, y, 0.32, -0.5, y + fl, 0.32, 0.4]); }
    const cx = 0.52, cz = -0.12, w = 0.045, H = 0.74;                       // crane mast
    for (const [a, b] of [[-w, -w], [w, -w], [w, w], [-w, w]]) s.push([cx + a, base, cz + b, cx + a, H, cz + b, 0.75]);
    for (let y = base, k = 0; y < H - 0.05; y += 0.09, k++) { const q = k % 2 ? 1 : -1; s.push([cx - w * q, y, cz + w, cx + w * q, y + 0.09, cz + w, 0.45], [cx - w * q, y, cz - w, cx + w * q, y + 0.09, cz - w, 0.45]); }
    s.push([cx + 0.3, H - 0.1, cz, cx - 0.98, H - 0.1, cz, 0.95, 1.4], [cx + 0.3, H - 0.04, cz, cx - 0.98, H - 0.06, cz, 0.7]);
    for (let x = -0.95, k = 0; x < 0.28; x += 0.06, k++) s.push([cx + x, H - (k % 2 ? 0.1 : 0.05), cz, cx + x + 0.06, H - (k % 2 ? 0.05 : 0.1), cz, 0.4]);
    s.push([cx, H + 0.12, cz, cx - 0.7, H - 0.06, cz, 0.5], [cx, H + 0.12, cz, cx + 0.28, H - 0.04, cz, 0.5], [cx, H, cz, cx, H + 0.12, cz, 0.8]);
    s.push([cx - 0.62, H - 0.1, cz, cx - 0.62, 0.46, cz, 0.7, 1, 1], [cx - 0.76, 0.46, cz, cx - 0.48, 0.46, cz, 1, 3, 1]);
    for (let g = -5; g <= 5; g++) s.push([g / 8, base, -0.46, g / 8, base, 0.46, 0.16, 0.5], [-0.625, base, g / 11, 0.625, base, g / 11, 0.16, 0.5]);
    return onLines(n, s);
  },
  // streets and blocks, with citizens' reports standing over them
  coral(n) {
    const s = [], G = 7, c = 0.2, base = -0.42;
    for (let i = 0; i < G; i++) for (let k = 0; k < G; k++) {
      const x = (i - (G - 1) / 2) * c, z = (k - (G - 1) / 2) * c, d = Math.hypot(x, z);
      if (d > 0.72) continue;
      const h = 0.06 + rnd() * 0.2 + Math.max(0, 0.42 - d * 0.75) * rnd(), w = 0.066, y = base + h, b = 0.35 + rnd() * 0.35;
      const P = [[-w, -w], [w, -w], [w, w], [-w, w]];
      P.forEach((p, q) => { const o = P[(q + 1) % 4]; s.push([x + p[0], y, z + p[1], x + o[0], y, z + o[1], b + 0.25, 1.3], [x + p[0], base, z + p[1], x + p[0], y, z + p[1], b], [x + p[0], base, z + p[1], x + o[0], base, z + o[1], 0.2, 0.6]); });
      for (let yy = base + 0.05; yy < y - 0.02; yy += 0.05) P.forEach((p, q) => { const o = P[(q + 1) % 4]; s.push([x + p[0], yy, z + p[1], x + o[0], yy, z + o[1], 0.16, 0.6]); });
    }
    s.push(...circle(0.84, base, 0.3, 0.8), ...circle(0.8, base, 0.14, 0.6));
    const out = onLines(Math.round(n * 0.84), s), pins = [[-0.3, 0.32, 0.3], [0.32, 0.22, 0.4], [0.1, 0.52, -0.2], [-0.42, 0.2, -0.22], [0.5, 0.26, -0.18]];
    pins.forEach(([x, y, z], p) => {
      for (let i = 0; i < n * 0.032; i++) {
        const f = i / (n * 0.032), a = rnd() * TAU;
        if (f < 0.68) { const u = rnd() * 2 - 1, q = Math.sqrt(1 - u * u), r = 0.058; out.push([x + Math.cos(a) * q * r, y + u * r, z + Math.sin(a) * q * r, 1.1, p + 1]); }
        else { const g = (f - 0.68) / 0.32; out.push([x, y - 0.05 - g * 0.16, z, 0.9, p + 1]); }
      }
    });
    return out;
  },
  // a heart, beating, with its trace running through it
  vapus(n) {
    const out = [];
    while (out.length < n * 0.8) {
      const a = rnd() * TAU, v = Math.acos(rnd() * 2 - 1), sv = Math.sin(v);
      const x = sv * 16 * Math.sin(a) ** 3, y = sv * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), z = 7.5 * Math.cos(v);
      const band = Math.sin(a * 3 + v * 9) * 0.5 + 0.5;
      out.push([x * 0.041, y * 0.041 + 0.06, z * 0.05, 0.16 + 0.55 * band ** 3 + (rnd() < 0.05 ? 0.6 : 0), 0]);
    }
    const ecg = (x) => { const g = (c, w, h) => h * Math.exp(-(((x - c) / w) ** 2)); return g(-0.22, 0.05, 0.07) + g(-0.055, 0.014, -0.1) + g(0, 0.02, 0.52) + g(0.055, 0.016, -0.17) + g(0.25, 0.06, 0.12); };
    const m = n - out.length;
    for (let i = 0; i < m; i++) { const x = -0.98 + 1.96 * i / m; out.push([x, ecg(((x + 0.98) % 0.98) - 0.49) - 0.03 + jit(0.008), 0.42, 0.55, 1]); }
    return out;
  },
  // SAMPATI: a tethered aerostat over terrain, with its range rings
  shakti(n) {
    const out = [], cy = 0.42;
    const hull = (f) => 0.235 * Math.pow(Math.sin(Math.PI * Math.pow(f, 0.72)), 0.75);          // nose at f = 0
    for (let i = 0; i < n * 0.36; i++) {
      const f = rnd(), k = Math.floor(rnd() * 14), ring = rnd() < 0.45, a = ring ? rnd() * TAU : k / 14 * TAU, ff = ring ? Math.round(f * 9) / 9 : f, r = hull(ff);
      out.push([-0.52 + ff * 1.0, cy + Math.sin(a) * r, Math.cos(a) * r, 0.72, 1]);
    }
    const s = [];
    for (const [dy, dz] of [[1, 0], [-0.6, 0.8], [-0.6, -0.8]]) for (let j = 0; j <= 7; j++) { const g = j / 7; s.push([0.27 + g * 0.2, cy + dy * 0.12, dz * 0.12, 0.38 + g * 0.18, cy + dy * (0.36 - g * 0.05), dz * (0.36 - g * 0.05), 0.75, 1, 1]); }
    for (const x of [-0.25, -0.05, 0.15]) s.push([x, cy - 0.22, 0, -0.04, 0.02, 0, 0.5, 1, 1]);
    s.push([-0.04, 0.02, 0, 0, -0.62, 0, 1, 1.8, 0]);
    out.push(...onLines(Math.round(n * 0.18), s));
    const land = (x, z) => -0.62 + 0.07 * Math.sin(x * 5 + 1) * Math.cos(z * 4) + 0.05 * Math.sin(x * 9 - z * 7);
    while (out.length < n * 0.8) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.74; let x = Math.cos(a) * r, z = Math.sin(a) * r; if (rnd() < 0.5) x = Math.round(x * 15) / 15; else z = Math.round(z * 15) / 15; out.push([x, land(x, z), z, 0.26, 2]); }
    while (out.length < n) { const r = [0.24, 0.48, 0.72][Math.floor(rnd() * 3)], a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; out.push([x, land(x, z) + 0.012, z, 0.7, 2]); }
    return out;
  },
  // Eklavya's own emblem: the bow, the arrow and the flame
  eklavya(n, emblem) {
    const out = [], m = emblem.length / 2;
    for (let i = 0; i < n; i++) {
      const j = i % m, edge = j < m / 2, z = edge ? (rnd() < 0.5 ? -1 : 1) * 0.06 + (rnd() < 0.3 ? jit(0.12) : 0) : (rnd() < 0.5 ? -0.06 : 0.06);
      out.push([(emblem[j * 2] - 127) / 150 + jit(0.008), (emblem[j * 2 + 1] - 127) / 150 + jit(0.008), z, edge ? 0.85 : 0.3, rnd()]);
    }
    return out;
  },
  // two sources, one surface: interference
  aether(n) {
    const out = [], k = Math.ceil(Math.sqrt(n * 1.27));
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const x = (i / (k - 1) * 2 - 1) * 0.9, z = (j / (k - 1) * 2 - 1) * 0.9; if (x * x + z * z < 0.81) out.push([x, 0, z, 0.4, 0]); }
    return out;
  },
  // layers of a system and what moves between them
  systems(n) {
    const s = [], out = [];
    for (let l = 0; l < 5; l++) {
      const y = -0.6 + l * 0.3, w = 0.52;
      s.push([-w, y, -w, w, y, -w, 0.95, 1.2], [w, y, -w, w, y, w, 0.95, 1.2], [w, y, w, -w, y, w, 0.95, 1.2], [-w, y, w, -w, y, -w, 0.95, 1.2]);
      s.push([-w, y - 0.045, w, w, y - 0.045, w, 0.5], [w, y - 0.045, w, w, y - 0.045, -w, 0.5], [-w, y - 0.045, -w, w, y - 0.045, -w, 0.5], [-w, y - 0.045, w, -w, y - 0.045, -w, 0.5]);
      for (let t = 0; t < 16; t++) {                                        // traces across each layer
        let x = Math.round(jit(1) * 9) / 10, z = Math.round(jit(1) * 9) / 10;
        for (let q = 0; q < 3; q++) { const d = Math.round(jit(6)) / 10, nx = q % 2 ? x : Math.max(-0.46, Math.min(0.46, x + d)), nz = q % 2 ? Math.max(-0.46, Math.min(0.46, z + d)) : z; s.push([x, y, z, nx, y, nz, 0.36, 0.8]); x = nx; z = nz; }
      }
    }
    out.push(...onLines(Math.round(n * 0.84), s, 0.003));
    while (out.length < n) { const x = (Math.floor(rnd() * 5) - 2) * 0.2, z = (Math.floor(rnd() * 5) - 2) * 0.2; out.push([x, -0.6 + rnd() * 1.2, z, 0.9, 1 + rnd()]); }
    return out;
  },
};

// movement of the finished model: writes into p = [x, y, z, brightness]
const MOVE = {
  raptor(p, tag, t) { const w = Math.sin(p[2] * 5 - t * 2.2 + p[1] * 3); p[3] *= 0.8 + 1.1 * Math.max(0, w) ** 6 + (tag > 0.985 ? 1.4 * Math.max(0, Math.sin(t * 3 + tag * 900)) : 0); },
  rta(p, tag, t) { if (tag === 3) return; if (tag) { const d = 0.1 * Math.sin(t * 0.7); if (p[1] < 0.5) p[1] += d; } },
  coral(p, tag, t) { if (tag === 3) return; if (tag) { const w = Math.max(0, Math.sin(t * 1.8 - tag * 1.25)); p[1] += 0.05 * w; p[3] *= 0.55 + 0.7 * w; } },
  vapus(p, tag, t) {
    if (tag === 3) return;
    if (tag) { const head = ((t * 0.42) % 1) * 1.96 - 0.98; let d = head - p[0]; if (d < 0) d += 1.96; p[3] = 0.1 + 1.5 * Math.exp(-d * 2.6); return; }
    const b = (t * 1.1) % 1, k = 1 + 0.055 * Math.exp(-((b - 0.12) ** 2) / 0.003) + 0.035 * Math.exp(-((b - 0.34) ** 2) / 0.005);
    p[0] *= k; p[1] *= k; p[2] *= k; p[3] *= 1 + (k - 1) * 8;
  },
  shakti(p, tag, t) {
    if (tag === 3) { p[1] += 0.018 * Math.sin(t * 0.9); return; }                               // the real aircraft (see loadCraft)
    if (tag === 1) { p[1] += 0.018 * Math.sin(t * 0.9); p[2] += 0.02 * Math.sin(t * 0.6); }
    else if (tag === 2) { let d = (t * 0.9 - Math.atan2(p[2], p[0])) % TAU; if (d < 0) d += TAU; p[3] *= 0.6 + 2 * Math.exp(-d * 1.5); }
  },
  eklavya(p, tag, t) { const flame = p[1] > 0.05 && p[1] < 0.55 && p[0] > -0.35 && p[0] < 0.12; p[3] *= flame ? 0.9 + 0.5 * Math.sin(t * 5 + tag * 6) : 0.85; if (flame) p[0] += 0.012 * Math.sin(t * 4 + p[1] * 12); },
  aether(p, tag, t) {
    const a = Math.hypot(p[0] - 0.34, p[2]), b = Math.hypot(p[0] + 0.34, p[2]);
    const h = Math.sin(a * 19 - t * 2.6) / (1 + a * 2.2) + Math.sin(b * 19 - t * 2.6) / (1 + b * 2.2);
    p[1] = h * 0.13; p[3] = 0.26 + 0.75 * Math.max(0, h) ** 1.4;
  },
  systems(p, tag, t) { if (tag) { p[1] = ((p[1] + 0.6 + t * 0.16 * tag) % 1.2) - 0.6; p[3] = 0.95; } },
};
// how each model is best seen: [turn, tilt, sway, back-side brightness]
const VIEW = { raptor: [1.0, 0.2, 0.7, 0.16], rta: [-0.7, 0.36, 0.3, 0.5], coral: [0.22, 0.2, 0.25, 0.4], vapus: [0.12, 0.05, 0.42, 0.2], shakti: [-0.2, 0.14, 0.4, 0.45], eklavya: [0, 0.05, 0.45, 0.8], aether: [0.5, 0.62, 0.3, 0.5], systems: [0.7, 0.42, 0.45, 0.35] };

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// Four ventures show a real solid model: rta its building site and factory, Coral its city, Vapus its 3D body (all from build_home_models.py),
// Shakti the SAMPATI aerial node (same file as the Shakti page).
// The dots gather into its shape, then the solid model appears over them; if a file cannot be loaded, the dotted shape stays.
// Body: BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), modified; credited on the 3D Body Explorer page.
const SOLIDS = {
  rta: { url: 'home/rta-site', soft: 1, scale: 0.0141, y: 0, fade: 0, bob: 0 },
  coral: { url: 'home/coral-city', soft: 1, scale: 0.0162, y: 0, fade: 0, bob: 0 },
  vapus: { url: 'home/body-bust', scale: 1.95, y: 0.08, fade: 1, bob: 0, layers: 5, gz: 1 },
  shakti: { url: 'ventures/shakti/models/sampati', scale: 0.4, y: 0.03, fade: 0, bob: 0.018, skip: ['payload'], paint: { skin: '#e4e7ea', pod: '#59616b', motor: '#59616b', props: '#8a929b' } },
};
// The Vapus body goes deeper as time passes: muscles leave, then the skeleton, then the organs; the vessels stay, and the view goes into the brain.
// Seconds: when layer 1, 2, 3 starts to leave (from the head down), when the view goes in, when it comes out and everything returns.
const PEEL = { off: [3.6, 8.2, 12.6], wipe: 1.9, into: 17, move: 3, out: 26, all: 29, brain: [0, 0.55, 0], zoom: 3.6 };
const soft01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function peel(sec, still) {
  if (still) return { cut: [-2, -2, 2, 2, 2], zoom: 1 };                                      // no movement wanted: organs, vessels and brain, standing still
  const s = sec % PEEL.all, back = soft01((s - PEEL.out - 0.6) / 2.2);
  return { cut: [0, 1, 2, 3, 4].map((g) => (g > 2 || s < PEEL.off[g] ? 2 : back > 0 ? -1.1 + 2 * back : 0.9 - 2 * soft01((s - PEEL.off[g]) / PEEL.wipe))), zoom: 1 + (PEEL.zoom - 1) * (soft01((s - PEEL.into) / PEEL.move) - soft01((s - PEEL.out) / 2)) };
}
async function loadCraft(CRAFT) {
  const [h, buf] = await Promise.all([fetch(CRAFT.url + '.json').then((r) => r.json()), fetch(CRAFT.url + '.bin').then((r) => (CRAFT.gz ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))) : r).arrayBuffer())]);
  const parts = h.parts.filter((q) => !(CRAFT.skip || []).includes(q.g)), nv = parts.reduce((a, q) => a + q.v, 0), ni = parts.reduce((a, q) => a + q.i, 0);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint16Array(ni);
  let v0 = 0, i0 = 0; const runs = [];                                                        // one run per layer, each with its own corners (16-bit numbers)
  for (const q of parts) {
    const P = new Uint16Array(buf, q.o, q.v * 4), M = new Int8Array(buf, q.o + q.v * 8, q.v * 4), I = new Uint16Array(buf, q.o + q.v * 12, q.i), c = hex((CRAFT.paint || {})[q.g] || q.c);
    for (let i = 0; i < q.v; i++) {                                                          // the CAD file has z up; here y is up
      const x = h.lo[0] + P[i * 4] / 65535 * h.s, y = h.lo[1] + P[i * 4 + 1] / 65535 * h.s, z = h.lo[2] + P[i * 4 + 2] / 65535 * h.s, k = CRAFT.scale, o = (v0 + i) * 3;
      pos.set([x * k, (z - CRAFT.y) * k, -y * k], o); nor.set([M[i * 4] / 127, M[i * 4 + 2] / 127, -M[i * 4 + 1] / 127], o); col.set(c, o);
    }
    if (!runs.length || (CRAFT.layers && runs[runs.length - 1].g !== q.g) || v0 + q.v - runs[runs.length - 1].v0 > 65536) runs.push({ g: q.g, v0, i0, n: 0 });
    const run = runs[runs.length - 1]; run.n += q.i;
    for (let i = 0; i < q.i; i++) idx[i0 + i] = I[i] + v0 - run.v0;
    v0 += q.v; i0 += q.i;
  }
  return { pos, nor, col, idx, nv, runs };
}

export async function startModels(canvas, state) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: !!state.capture });
  if (!gl) return false;
  const raw = atob((await (await fetch('home/emblem.txt')).text()).trim()), emblem = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const N = matchMedia('(max-width: 860px)').matches ? 5200 : 9500;
  const targets = VENTURES.map(({ id }) => {
    seed = 7;
    const list = MODELS[id](N, emblem), a = new Float32Array(N * 5);
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    for (let i = 0; i < N; i++) { const p = list[i % list.length], extra = i >= list.length; a.set([p[0], p[1], p[2], extra ? 0 : p[3], p[4]], i * 5); }
    return a;
  });

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `attribute vec4 p; uniform vec2 rot; uniform float aspect, size, back; varying float b;
    void main() {
      float c = cos(rot.x), s = sin(rot.x), C = cos(rot.y), S = sin(rot.y);
      vec3 q = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
      q = vec3(q.x, q.y * C - q.z * S, q.y * S + q.z * C);
      float w = 3.4 - q.z, k = 3.4 / w;
      gl_Position = vec4(q.x * k * 0.98 / aspect, q.y * k * 0.98, 0.0, 1.0);
      gl_PointSize = size * k * (0.8 + 0.55 * min(p.w, 1.6));
      b = p.w * mix(back, 1.0, smoothstep(-0.55, 0.45, q.z));
    }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform vec3 tint; uniform float dim; varying float b;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.25, d) * min(b * 1.7 + 0.06 * step(0.02, b), 1.0);
      vec3 c = mix(tint * 0.8, mix(tint, vec3(1.0), 0.6), clamp(b * 0.9 - 0.25, 0.0, 1.0));
      a *= dim; gl_FragColor = vec4(c * a, a);
    }`));
  gl.linkProgram(prog); gl.useProgram(prog);
  const u = (k) => gl.getUniformLocation(prog, k), loc = { rot: u('rot'), aspect: u('aspect'), size: u('size'), tint: u('tint'), back: u('back'), dim: u('dim') };
  const dots = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dots);
  const cur = new Float32Array(N * 4), ease = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = rnd() * TAU, r = 0.9 + rnd() * 0.4; cur.set([Math.cos(a) * r, Math.sin(a) * r, jit(0.3), 0], i * 4); ease[i] = 2.2 + rnd() * 4.5; }
  gl.bufferData(gl.ARRAY_BUFFER, cur, gl.DYNAMIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // the solid models: a second small program, made once a file has arrived
  const crafts = {}, asked = {};
  let shown = null, solid = 0, since = 0;
  async function getCraft(id, at0) {
    asked[id] = true;
    try {
      const m = await loadCraft(SOLIDS[id]), a = targets[at0];
      for (let i = 0; i < N; i++) { const o = Math.floor(rnd() * (m.runs[1] ? m.runs[1].v0 : m.nv)) * 3; a.set([m.pos[o], m.pos[o + 1], m.pos[o + 2], SOLIDS[id].fade && m.pos[o + 1] < -0.86 ? 0 : 0.62, 3], i * 5); }
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, `attribute vec3 v, n, c; uniform vec2 rot; uniform float aspect, lift, zoom; uniform vec3 focus; varying vec3 vn, vc; varying float h;
        void main() {
          float a = cos(rot.x), s = sin(rot.x), C = cos(rot.y), S = sin(rot.y);
          vec3 p = (v + vec3(0.0, lift, 0.0) - focus) * zoom, q = vec3(p.x * a + p.z * s, p.y, -p.x * s + p.z * a), m = vec3(n.x * a + n.z * s, n.y, -n.x * s + n.z * a);
          q = vec3(q.x, q.y * C - q.z * S, q.y * S + q.z * C); vn = vec3(m.x, m.y * C - m.z * S, m.y * S + m.z * C); vc = c; h = v.y;
          float w = 3.4 - q.z, k = 3.4 / w;
          gl_Position = vec4(q.x * k * 0.98 / aspect, q.y * k * 0.98, -q.z * 0.4, 1.0);
        }`));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform float a, fade, soft, cut; uniform vec2 res; varying vec3 vn, vc; varying float h;
        void main() {
          if (h > cut) discard;
          vec3 n = normalize(vn); if (!gl_FrontFacing) n = -n;
          float key = max(dot(n, normalize(vec3(-0.4, 0.8, 0.5))), 0.0), fill = 0.5 + 0.5 * n.y, rim = pow(1.0 - abs(n.z), 3.0);
          vec3 c = vc * mix(0.24 + 0.3 * fill + 0.56 * key, 0.5 + 0.2 * fill + 0.4 * key, soft) + vec3(0.32, 0.4, 0.58) * rim * 0.4 * (1.0 - soft);
          c += vec3(0.1, 0.75, 0.5) * smoothstep(0.022, 0.0, cut - h);                             // a thin light where a layer is leaving
          float o = a * (1.0 - fade * smoothstep(0.84, 1.0, length(gl_FragCoord.xy / res * 2.0 - 1.0)));   // the body melts into the edge of the circle
          gl_FragColor = vec4(c * o, o);
        }`));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      const buf = (kind, data) => { const g = gl.createBuffer(); gl.bindBuffer(kind, g); gl.bufferData(kind, data, gl.STATIC_DRAW); return g; };
      const U = (k) => gl.getUniformLocation(pr, k);
      crafts[id] = { ...SOLIDS[id], pr, runs: m.runs, zoomAt: U('zoom'), focus: U('focus'), cut: U('cut'), v: buf(gl.ARRAY_BUFFER, m.pos), no: buf(gl.ARRAY_BUFFER, m.nor), c: buf(gl.ARRAY_BUFFER, m.col), i: buf(gl.ELEMENT_ARRAY_BUFFER, m.idx), rot: U('rot'), aspect: U('aspect'), lift: U('lift'), a: U('a'), fadeAt: U('fade'), res: U('res'), softAt: U('soft'), at: ['v', 'n', 'c'].map((k) => gl.getAttribLocation(pr, k)) };
      gl.bindBuffer(gl.ARRAY_BUFFER, dots);                                                  // back to the dots, or the next frame writes them into the aircraft
      if (visible) run();
    } catch { /* the dotted balloon stays */ }
  }
  function drawCraft(craft, turn, tilt, lift) {
    const P = craft.layers ? peel(since, state.still) : null, f = P ? Math.min(1, (P.zoom - 1) / (PEEL.zoom - 1) * 1.35) : 0;
    gl.useProgram(craft.pr); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, craft.i); craft.at.forEach((k) => gl.enableVertexAttribArray(k));
    gl.uniform2f(craft.rot, turn, tilt); gl.uniform1f(craft.aspect, canvas.width / canvas.height); gl.uniform1f(craft.lift, lift); gl.uniform1f(craft.a, solid); gl.uniform1f(craft.fadeAt, craft.fade); gl.uniform1f(craft.softAt, craft.soft || 0); gl.uniform2f(craft.res, canvas.width, canvas.height);
    gl.uniform1f(craft.zoomAt, P ? P.zoom : 1); gl.uniform3f(craft.focus, PEEL.brain[0] * f, PEEL.brain[1] * f, PEEL.brain[2] * f);
    const draw = () => craft.runs.forEach((q) => {
      const cut = P ? P.cut[q.g - 1] : 9; if (cut < -1) return;
      gl.uniform1f(craft.cut, cut); [craft.v, craft.no, craft.c].forEach((g, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, g); gl.vertexAttribPointer(craft.at[i], 3, gl.FLOAT, false, 0, q.v0 * 12); });
      gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_SHORT, q.i0 * 2);
    });
    if (solid < 1) { gl.colorMask(false, false, false, false); draw(); gl.colorMask(true, true, true, true); }   // so nothing shows through while it fades
    draw();
    craft.at.forEach((k) => gl.disableVertexAttribArray(k));
    gl.disable(gl.DEPTH_TEST); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0);
  }

  let raf = 0, visible = false, last = 0;
  const tint = hex(VENTURES[0].color), view = [...VIEW.raptor], p = [0, 0, 0, 0];
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * d)); canvas.height = Math.max(1, Math.round(canvas.clientHeight * d));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  size(); new ResizeObserver(size).observe(canvas);

  function frame(ms) {
    raf = 0;
    if (!state.capture && document.querySelector('dialog[open]')) { last = ms; raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms;
    const v = VENTURES[state.active] || VENTURES[0], tgt = targets[state.active] || targets[0], move = MOVE[v.id], t = state.still ? 1.35 : ms / 1000;
    const snap = state.still || state.capture;
    VENTURES.forEach((q, i) => { if (SOLIDS[q.id] && !asked[q.id] && state.active >= i - 1) getCraft(q.id, i); });
    if (shown !== v.id && (solid === 0 || snap)) { shown = v.id; since = 0; }                  // one solid model leaves before the next one comes
    const craft = crafts[shown], here = shown === v.id && craft;
    since = here ? since + dt : 0;
    solid = snap ? +(since > 0) : Math.min(1, Math.max(0, solid + (since > 0.75 ? dt * 1.7 : -dt * 4)));
    for (let i = 0; i < N; i++) {
      const j = i * 5, o = i * 4;
      p[0] = tgt[j]; p[1] = tgt[j + 1]; p[2] = tgt[j + 2]; p[3] = tgt[j + 3];
      if (p[3]) move(p, tgt[j + 4], t);
      const k = snap ? 1 : 1 - Math.exp(-ease[i] * dt);
      // points already in place follow the model's own movement exactly; points still travelling ease in
      const near = Math.abs(p[0] - cur[o]) + Math.abs(p[1] - cur[o + 1]) + Math.abs(p[2] - cur[o + 2]) < 0.035 ? Math.min(1, k * 5) : k;
      for (let c = 0; c < 4; c++) cur[o + c] += (p[c] - cur[o + c]) * (c === 3 ? Math.min(1, k * 2.5) : near);
    }
    const want = VIEW[v.id], hx = hex(v.color), g = snap ? 1 : 1 - Math.exp(-3 * dt);
    for (let c = 0; c < 4; c++) view[c] += (want[c] - view[c]) * g;
    for (let c = 0; c < 3; c++) tint[c] += (hx[c] - tint[c]) * g;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const turn = view[0] + (snap ? 0 : Math.sin(ms / 4200) * view[2]) + (state.px || 0) * 0.35, tilt = view[1] + (state.py || 0) * 0.2;
    gl.uniform2f(loc.rot, turn, tilt); gl.uniform1f(loc.dim, 1 - solid);
    gl.uniform1f(loc.aspect, canvas.width / canvas.height);
    gl.uniform1f(loc.size, Math.max(1.6, canvas.height / 250));
    gl.uniform1f(loc.back, view[3]);
    gl.uniform3f(loc.tint, tint[0], tint[1], tint[2]);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cur);
    if (solid < 1) gl.drawArrays(gl.POINTS, 0, N);
    if (craft && solid > 0) drawCraft(craft, turn, tilt, craft.bob * Math.sin(t * 0.9));
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible) run(); });
  return true;
}
