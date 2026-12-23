// The human in the zero. Same anatomy models as Vapus's 3D body, drawn in two states:
//   outside = the cosmos showing through his shape (as on the current homepage)
//   inside  = nerves, vessels, organs and skeleton, uncovered from the head down by `reveal` (0..1)
// Models: BodyParts3D (DBCLS, CC BY-SA 2.1 Japan) and Z-Anatomy (CC BY-SA 4.0), modified; credited on the 3D Body Explorer page.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const MODELS = 'https://cdn.jsdelivr.net/gh/yogeshjathalkar12/aura-body-models@v2/';
const HIDE = /eyeball|cornea|\blens\b|\biris\b|sclera|retina|vitreous|choroid|penis|penile|scrot|testis|testic|epididym|glans|spermatic|prostat|genital|cremast|cavernos|spongios|urethra/i;
// what each layer glows with once the muscles are gone
const LAYERS = {
  muscular: null,
  skeletal: [0.62, 0.74, 0.95],
  joints: [0.45, 0.58, 0.85],
  visceral: [0.55, 0.3, 0.62],
  cardiovascular: [1.0, 0.27, 0.32],
  nervous: [1.0, 0.76, 0.28],
  lymphatic: [0.25, 0.75, 0.62],
};

export async function startBody(canvas, state) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: !!state.capture });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30), body = new THREE.Group();
  scene.add(body);
  const U = { uOverlay: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uReveal: { value: 0 } };

  const material = (tint) => new THREE.ShaderMaterial({
    uniforms: { ...U, uTint: { value: new THREE.Vector3(...(tint || [0, 0, 0])) } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN, vV, vW;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz;
        vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uOverlay; uniform vec2 uRes; uniform float uReveal; uniform vec3 uTint;
      varying vec3 vN, vV, vW;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float facing = abs(dot(n, v)), rim = pow(1.0 - facing, 2.4);
        // the edge between outside and inside travels from above the head (1.85 m) to below the feet
        float edge = mix(1.95, -0.2, uReveal) + 0.018 * sin(vW.x * 34.0 + vW.y * 11.0) + 0.012 * sin(vW.x * 71.0 - vW.z * 40.0);
        float under = edge - vW.y;                       // > 0: still covered
        vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / (0.92 * uRes.y);
        vec3 cosmos = texture2D(uOverlay, vec2(0.5 + p.x * 0.488, 0.5 + p.y)).rgb;
        cosmos = cosmos / (0.72 + 0.62 * max(cosmos.r, max(cosmos.g, cosmos.b)));   // keeps the bright heart of the nebula from burning out
        vec3 skin = cosmos * (0.42 + 0.78 * facing) + vec3(0.28, 0.5, 1.0) * rim * 0.9;
        float line = smoothstep(0.05, 0.0, abs(under)) * step(0.001, uReveal) * step(uReveal, 0.999);
        ${tint ? `
        float light = 0.32 + 0.75 * max(dot(n * sign(dot(n, v)), normalize(vec3(0.4, 0.7, 0.9))), 0.0);
        vec3 inner = uTint * light + uTint * rim * 0.7;
        vec3 col = mix(inner, skin, step(0.0, under));` : `
        if (under < 0.0) discard;
        vec3 col = skin;`}
        col += vec3(0.45, 0.75, 1.0) * line;
        gl_FragColor = vec4(pow(col, vec3(0.92)), 1.0);
      }`,
  });

  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  U.uOverlay.value = await new THREE.TextureLoader().loadAsync('images/cosmos-overlay.png');
  await Promise.all(Object.keys(LAYERS).map(async (k) => {
    const g = await loader.loadAsync(MODELS + k + '.lod0.glb'), m = material(LAYERS[k]);
    // about 3,500 separate parts become one shape per layer: 7 drawing steps a frame instead of thousands
    const parts = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh && !HIDE.test(o.userData.za_name || o.name || '')) parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
    body.add(new THREE.Mesh(mergeGeometries(parts), m));
    parts.forEach((p) => p.dispose());
  }));
  draco.dispose();

  function size() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    U.uRes.value.set(canvas.width, canvas.height);
    camera.aspect = w / h;
    camera.position.set(0, 0.86, (1.94 / 2) / Math.tan(camera.fov * Math.PI / 360));
    camera.lookAt(0, 0.86, 0);
    camera.updateProjectionMatrix();
  }
  size();
  new ResizeObserver(size).observe(canvas);

  let raf = 0, turn = state.turn || 0, visible = true, last = 0, shown = -1;
  function frame(t) {
    raf = 0;
    if (!visible || document.hidden) return;
    // 30 pictures a second are plenty for his slow turn; the reveal itself still follows the scroll at full speed
    if (!state.capture && ((t - last < 31 && shown === state.reveal) || document.querySelector('dialog[open]'))) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(50, t - last); last = t; shown = state.reveal;
    if (!state.capture) turn += (state.still ? 0 : dt * 0.00016);
    // he turns slowly side to side rather than spinning, so he mostly faces the reader
    body.rotation.y = state.capture ? state.turn : -0.22 + Math.sin(turn) * 0.5 + (state.pointer || 0) * 0.35;
    U.uReveal.value = state.reveal || 0;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
  frame(performance.now());
}
