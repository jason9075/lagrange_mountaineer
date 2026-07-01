/**
 * @file Entry point. Wires the lil-gui control panel to the Three.js scene,
 * runs the solve → walk → plant animation, and owns the 💡 math modal.
 *
 * Layering: math modules (presets/gradient/curveSampler/constraintSolver) know
 * no Three.js; scene modules know no calculus; this file is the only place the
 * two meet.
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import renderMathInElement from 'katex/dist/contrib/auto-render';
import 'katex/dist/katex.min.css';
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript.js';
import 'prism-themes/themes/prism-duotone-earth.css';

import hdrUrl from '../assets/horn-koppe_spring_1k.hdr?url';

import {
  TERRAINS, ROUTES, DEFAULT_TERRAIN, DEFAULT_ROUTE, combinePreset,
} from './presets.js';
import { projectToConstraint, parallelScore } from './math/gradient.js';
import { sampleConstraint } from './math/curveSampler.js';
import { solveConstraint } from './math/constraintSolver.js';

import { surfacePoint } from './scene/coords.js';
import { createTerrain } from './scene/terrain.js';
import { createContours } from './scene/contour.js';
import { createConstraintPath } from './scene/constraintPath.js';
import { createHiker } from './scene/hiker.js';
import { createFlag } from './scene/flag.js';
import { createArrows } from './scene/vectorArrows.js';
import { setupCamera } from './scene/camera.js';

import { buildControlPanel } from './ui/controlPanel.js';
import { findById } from './ui/presetSelector.js';

/* ─── Styling (outdoor / earth palette) ───────────────────────────── */
const style = document.createElement('style');
style.textContent = `
  :root {
    --earth-dark:#2b2016;   /* dark soil (panels)   */
    --earth:#3c2e1e;        /* bark                 */
    --stone:#7a6b57;        /* rock border          */
    --cream:#f3ead8;        /* parchment text       */
    --moss:#8bbf5a;         /* accent green         */
    --sky:#9ec3dd;          /* fallback sky         */
  }
  *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
  body { background:var(--sky); color:var(--cream);
    font-family:'JetBrains Mono', monospace, sans-serif; overflow:hidden; }
  canvas { display:block; }
  #info { position:absolute; top:1rem; left:1rem; z-index:10;
    display:flex; flex-direction:column; gap:0.25rem;
    text-shadow:0 1px 3px rgba(0,0,0,0.55); }
  #info strong { color:#fff; font-size:0.95rem; }
  #info #status { color:#f3ead8; font-size:0.8rem; }
  #open-math { position:fixed; bottom:1.25rem; right:1.25rem; z-index:30;
    border:1px solid var(--stone); border-radius:999px; background:var(--earth);
    color:var(--cream); width:3rem; height:3rem; font-size:1.3rem; cursor:pointer;
    box-shadow:0 6px 18px rgba(0,0,0,0.4); }
  .icon-button { line-height:1; }
  #math-modal[hidden] { display:none; }
  #math-modal { position:fixed; inset:0; display:grid; place-items:center;
    background:rgba(30,22,14,0.72); z-index:50; }
  .modal-panel { width:min(760px, calc(100vw - 2rem)); max-height:calc(100vh - 2rem);
    overflow:auto; background:var(--earth-dark); border:1px solid var(--stone);
    border-radius:20px; box-shadow:0 20px 60px rgba(0,0,0,0.45); padding:1.25rem; }
  .modal-header { display:flex; justify-content:space-between; align-items:center;
    gap:1rem; margin-bottom:1rem; }
  .modal-header h2 { font-size:1rem; color:var(--moss); }
  .modal-actions { display:flex; gap:0.5rem; align-items:center; }
  .modal-toggle { border:1px solid var(--stone); border-radius:999px;
    background:var(--earth); color:var(--cream); padding:0.4rem 0.8rem; cursor:pointer; }
  .modal-body { display:grid; gap:0.85rem; line-height:1.7; color:var(--cream); }
  .modal-body pre[class*="language-"] { border-radius:8px; overflow-x:auto;
    font-size:0.82rem; margin:0; }
`;
document.head.appendChild(style);

/* ─── Renderer / scene ────────────────────────────────────────────── */
const canvas = document.getElementById('canvas');
const statusEl = document.getElementById('status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // pairs with HDR lighting
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec3dd); // fallback sky until the HDR loads
scene.fog = new THREE.Fog(0xc8d8e4, 14, 34);   // mountain haze for depth

// A soft sun for surface relief; the HDR dome supplies the ambient fill.
const sun = new THREE.DirectionalLight(0xfff2dd, 1.4);
sun.position.set(4, 7, 3);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xdfeaf2, 0.35));

// Image-based "dome light": load the spring HDR, prefilter it into an
// environment map for IBL, and show the raw equirect panorama as the sky.
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
new RGBELoader().load(hdrUrl, (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.background = hdr; // real outdoor sky as the backdrop
  pmrem.dispose();
});

const defaultPreset = combinePreset(
  findById(TERRAINS, DEFAULT_TERRAIN),
  findById(ROUTES, DEFAULT_ROUTE),
);
let cameraRig = setupCamera(renderer, defaultPreset);

/* ─── Shared UI state ─────────────────────────────────────────────── */
const state = {
  terrain: DEFAULT_TERRAIN,
  route: DEFAULT_ROUTE,
  speed: 1,
  heightScale: 0.6,
  showHiker: true,
  showFlag: true,
  showGradF: true,
  showGradG: true,
  showContours: true,
  showPath: true,
  transparentTerrain: false,
};

/* ─── World (rebuilt on preset / height change) ───────────────────── */
const worldGroup = new THREE.Group();
scene.add(worldGroup);

/** @type {{
 *   preset:import('./presets.js').Preset, pathPoints:Array<[number,number]>,
 *   closed:boolean, solution:ReturnType<typeof solveConstraint>,
 *   worldPoints:THREE.Vector3[], startFrac:number,
 *   terrain:THREE.Object3D, contours:THREE.Object3D, path:THREE.Object3D,
 *   hiker:ReturnType<typeof createHiker>, flag:ReturnType<typeof createFlag>,
 *   arrows:ReturnType<typeof createArrows>
 * }|null} */
let world = null;

/* ─── Animation state ─────────────────────────────────────────────── */
const anim = {
  progress: 0,     // fractional index along the path
  walking: false,
  paused: false,
  direction: 1,
  plant: 0,        // flag plant progress [0,1]
};

const clock = new THREE.Clock();

/** Nearest sample index on the path to an arbitrary (x,y). */
function nearestIndex(points, x, y) {
  let best = 0;
  let bestD = Infinity;
  points.forEach(([px, py], i) => {
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

/** Wrapping / clamping linear interpolation over an ordered array. */
function lerpArray(arr, frac, closed, out) {
  const n = arr.length;
  const i = Math.floor(frac);
  const t = frac - i;
  const a = arr[(i % n + n) % n];
  const b = arr[((i + 1) % n + n) % n];
  if (out) return out.copy(a).lerp(b, t);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Build all meshes for the current preset + heightScale. */
function buildWorld() {
  worldGroup.clear();
  const p = world.preset;
  const hs = state.heightScale;

  world.terrain = createTerrain(p, { heightScale: hs });
  world.contours = createContours(p, { heightScale: hs });
  const path = createConstraintPath(world.pathPoints, p, {
    closed: world.closed,
    heightScale: hs,
  });
  world.path = path.group;
  world.worldPoints = path.worldPoints;

  world.hiker = createHiker();
  world.flag = createFlag();
  world.arrows = createArrows();

  const [tx, ty] = world.pathPoints[world.solution.targetIndex];
  world.flag.setAt(surfacePoint(p, tx, ty, hs, 0.0));

  worldGroup.add(
    world.terrain,
    world.contours,
    world.path,
    world.hiker.group,
    world.flag.group,
    world.arrows.group,
  );
  applyVisibility();
}

/** Load a preset from scratch (resamples the curve and re-solves). */
function loadPreset(preset) {
  const { points, closed } = sampleConstraint(preset);
  const solution = solveConstraint(preset, points, closed);
  const [sx, sy] = projectToConstraint(preset.g, preset.grad_g, preset.startPoint);

  world = {
    preset, pathPoints: points, closed, solution,
    worldPoints: [], startFrac: nearestIndex(points, sx, sy),
    terrain: null, contours: null, path: null,
    hiker: null, flag: null, arrows: null,
  };

  anim.progress = world.startFrac;
  anim.walking = false;
  anim.plant = 0;
  buildWorld();

  // Note: the camera is intentionally NOT re-framed here — changing terrain or
  // route must never disturb the user's current orbit view.
  statusEl.textContent = `Loaded: ${preset.label}. Press Go.`;
}

function applyVisibility() {
  if (!world) return;
  world.hiker.group.visible = state.showHiker;
  world.flag.group.visible = state.showFlag;
  world.contours.visible = state.showContours;
  world.path.visible = state.showPath;
  const [aF, aG] = world.arrows.group.children;
  aF.visible = state.showGradF;
  aG.visible = state.showGradG;

  // Semi-transparent terrain keeps gradient arrows visible where they dip into
  // the surface. depthWrite off so the arrows are no longer occluded by it.
  const mat = world.terrain.material;
  mat.transparent = state.transparentTerrain;
  mat.opacity = state.transparentTerrain ? 0.45 : 1;
  mat.depthWrite = !state.transparentTerrain;
  mat.needsUpdate = true;
}

/** Combine the currently-selected terrain + route into a runtime preset. */
function currentPreset() {
  return combinePreset(
    findById(TERRAINS, state.terrain),
    findById(ROUTES, state.route),
  );
}

/* ─── Panel wiring ────────────────────────────────────────────────── */
buildControlPanel(state, {
  onTerrain: () => loadPreset(currentPreset()),
  onRoute: () => loadPreset(currentPreset()),
  onHeightScale: () => { if (world) buildWorld(); },
  onVisibility: applyVisibility,
  onGo: startWalk,
  onReset: resetWalk,
  onPause: () => { anim.paused = !anim.paused; },
});

/** Begin walking toward the solved extremum, choosing the shorter arc. */
function startWalk() {
  if (!world) return;
  const n = world.pathPoints.length;
  const cur = Math.round(anim.progress);
  const target = world.solution.targetIndex;

  if (world.closed) {
    const fwd = (target - cur + n) % n;
    anim.direction = fwd <= n - fwd ? 1 : -1;
  } else {
    anim.direction = target >= cur ? 1 : -1;
  }
  anim.walking = true;
  anim.plant = 0;
  statusEl.textContent = 'Climbing… watch ∇f and ∇g turn parallel.';
}

function resetWalk() {
  if (!world) return;
  anim.progress = world.startFrac;
  anim.walking = false;
  anim.plant = 0;
  world.flag.setProgress(0);
  statusEl.textContent = 'Reset to start. Press Go.';
}

/* ─── Per-frame update ────────────────────────────────────────────── */
const hikerPos = new THREE.Vector3();
const lookPos = new THREE.Vector3();
const tmpMath = [0, 0];

function stepAnimation(dt) {
  if (!world) return;
  const n = world.pathPoints.length;
  const target = world.solution.targetIndex;

  if (anim.walking && !anim.paused) {
    const velocity = state.speed * n * 0.14; // indices per second
    const remaining = anim.direction > 0
      ? (target - anim.progress + n) % n
      : (anim.progress - target + n) % n;
    const move = Math.min(velocity * dt, remaining);
    anim.progress += anim.direction * move;
    if (!world.closed) anim.progress = Math.max(0, Math.min(n - 1, anim.progress));
    else anim.progress = (anim.progress % n + n) % n;

    if (remaining - move <= 1e-3) {
      anim.progress = target;
      anim.walking = false;
      statusEl.textContent = 'Summit reached — ∇f ∥ ∇g. A Lagrange critical point!';
    }
  }

  // Position the hiker + facing.
  const wp = lerpArray(world.worldPoints, anim.progress, world.closed, hikerPos);
  lerpArray(world.worldPoints, anim.progress + 0.5 * anim.direction, world.closed, lookPos);
  world.hiker.placeAt(wp, lookPos);

  // Gradients at the current math point drive the arrows.
  const [mx, my] = lerpArray(world.pathPoints, anim.progress, world.closed);
  tmpMath[0] = mx; tmpMath[1] = my;
  const gradF = world.preset.grad_f(mx, my);
  const gradG = world.preset.grad_g(mx, my);
  const parallel = parallelScore(gradF, gradG) < 0.05;
  world.arrows.update(hikerPos, gradF, gradG, parallel);

  // Plant the flag once we arrive.
  if (!anim.walking && Math.abs(anim.progress - target) < 1e-6) {
    anim.plant = Math.min(1, anim.plant + dt * 1.6);
  }
  world.flag.setProgress(anim.plant);
}

/* ─── Modal (only place Traditional Chinese is allowed) ───────────── */
const openMathBtn = document.getElementById('open-math');
const closeMathBtn = document.getElementById('close-math');
const languageToggle = document.getElementById('language-toggle');
const mathModal = document.getElementById('math-modal');
const mathContent = document.getElementById('math-content');
let modalLanguage = 'en';

const modalCopy = {
  en: `
    <p>We want to <em>maximise or minimise</em> a height field $f(x,y)$ while staying
    on the trail $g(x,y)=0$. The trail is the constraint; we cannot leave it.</p>
    <p>At a constrained extremum, the level curve of $f$ is <strong>tangent</strong> to the
    constraint curve. Tangency means their normals line up, so the gradients are parallel:</p>
    <p>$$ \\nabla f = \\lambda\\, \\nabla g $$</p>
    <p>The scalar $\\lambda$ is the <em>Lagrange multiplier</em>. Two 2D vectors are parallel
    exactly when their cross product vanishes, which is the number the app watches:</p>
    <p>$$ \\text{score} = \\frac{\\lvert \\nabla f \\times \\nabla g \\rvert}{\\lVert \\nabla f \\rVert\\,\\lVert \\nabla g \\rVert} \\to 0 $$</p>
    <pre><code class="language-js">// parallel when the normalised 2D cross product ≈ 0
const cross = gradF[0] * gradG[1] - gradF[1] * gradG[0];
const score = Math.abs(cross) / (norm(gradF) * norm(gradG));
const isCritical = score < 0.05; // ∇f ∥ ∇g → plant the flag</code></pre>
    <p>The hiker walks the trail; where the red ($\\nabla f$) and blue ($\\nabla g$) arrows
    become parallel (turning gold) is the answer the multiplier method predicts.</p>
  `,
  zhTW: `
    <p>我們想在登山步道 $g(x,y)=0$ 上，尋找地形高度 $f(x,y)$ 的<em>極大或極小值</em>。
    這條步道就是限制條件，小人不能離開它。</p>
    <p>在受限極值點上，$f$ 的等高線會與限制曲線<strong>相切</strong>。
    相切代表兩者的法向量方向一致，也就是梯度互相平行：</p>
    <p>$$ \\nabla f = \\lambda\\, \\nabla g $$</p>
    <p>純量 $\\lambda$ 就是<em>拉格朗日乘數</em>。兩個 2D 向量平行的充要條件是叉積為零，
    這正是本程式即時監看的數值：</p>
    <p>$$ \\text{score} = \\frac{\\lvert \\nabla f \\times \\nabla g \\rvert}{\\lVert \\nabla f \\rVert\\,\\lVert \\nabla g \\rVert} \\to 0 $$</p>
    <pre><code class="language-js">// 正規化後的 2D 叉積 ≈ 0 時代表平行
const cross = gradF[0] * gradG[1] - gradF[1] * gradG[0];
const score = Math.abs(cross) / (norm(gradF) * norm(gradG));
const isCritical = score < 0.05; // ∇f ∥ ∇g → 插旗</code></pre>
    <p>小人沿著步道前進，當紅色（$\\nabla f$）與藍色（$\\nabla g$）箭頭轉為平行（變成金色）時，
    那裡就是乘數法所預測的答案。</p>
  `,
};

function renderModal() {
  mathContent.innerHTML = modalCopy[modalLanguage];
  renderMathInElement(mathContent, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
    ],
  });
  Prism.highlightAllUnder(mathContent);
}

openMathBtn.addEventListener('click', () => { renderModal(); mathModal.hidden = false; });
closeMathBtn.addEventListener('click', () => { mathModal.hidden = true; });
languageToggle.addEventListener('click', () => {
  modalLanguage = modalLanguage === 'en' ? 'zhTW' : 'en';
  renderModal();
});

/* ─── Resize + loop ───────────────────────────────────────────────── */
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  cameraRig.camera.aspect = w / h;
  cameraRig.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  stepAnimation(dt);
  if (world) world.flag.wave(clock.elapsedTime);
  cameraRig.update();
  renderer.render(scene, cameraRig.camera);
}

/* ─── Boot ────────────────────────────────────────────────────────── */
loadPreset(currentPreset());
resize();
animate();
