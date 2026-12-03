import { useEffect, useRef, type RefObject } from 'react';
import {
  BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace, WebGLRenderer, type Material, type Texture,
} from 'three';

/**
 * Showcase hero, animated: the Nutrito twin-leaf heart as a soft paper sculpture, a few pollen motes,
 * a paper bird crossing the sky and a tiny sheep that walks out from behind the phone.
 *
 * Loaded lazily by the showcase page only (never by the app), skipped under prefers-reduced-motion.
 * Everything is procedural: no textures, fonts or models are fetched.
 * World units are CSS pixels of the hero; the z = 0 plane maps 1:1 onto it.
 *
 * `?sceneTime=4.5` freezes the scene at that second (for screenshots); visitors never pass it.
 */

type Props = { heroRef: RefObject<HTMLElement>; onReady: () => void };

export default function ShowcaseHeroScene({ heroRef, onReady }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    const host = hostRef.current;
    const hero = heroRef.current;
    if (!host || !hero) return undefined;
    let stage: { dispose: () => void } | null = null;
    try {
      stage = createStage(host, hero, () => readyRef.current());
    } catch {
      return undefined; // no WebGL: the static SVG backdrop stays
    }
    return () => {
      stage?.dispose();
    };
  }, [heroRef]);

  return <div ref={hostRef} className="sc-hero__scene" aria-hidden="true" />;
}

/* ---------- palette (sRGB of the page tokens) ---------- */
const C = {
  leafLight: '#7ec14c', leafMid: '#36892f', leafDeep: '#036127', leafDark: '#004521', leafVein: '#c8ebad',
  wool: '#f5f0e3', woolShade: '#eeeadf', woolWarm: '#f8f4ea', face: '#3a3532', leg: '#403a36', eye: '#f7f3ea',
  birdBack: '#4c8460', birdCream: '#f3efe2', wingInner: '#6f9f79', wingOuter: '#2f6b47', beak: '#d4a05a',
  pollen: '#e3eab0', shadow: '#1d3a2a',
};

/* ---------- small helpers ---------- */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lambert = (color: string, extra: Partial<{ side: typeof DoubleSide }> = {}) =>
  new MeshLambertMaterial({ color, flatShading: true, ...extra });

/** A custom flat mesh from a list of triangles (each a flat array of 9 numbers). */
function triangles(tris: number[][]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

type Rect = { x: number; y: number; w: number; h: number };

function createStage(host: HTMLDivElement, hero: HTMLElement, onReady: () => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  const canvas = renderer.domElement;
  host.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 10, 20000);
  scene.add(new HemisphereLight('#ffffff', '#d5e3cf', 2.1));
  const sun = new DirectionalLight('#fff4e2', 2.2);
  sun.position.set(-0.55, 1, 0.9);
  scene.add(sun);

  const textures: Texture[] = [];

  /* ---------- 1. the twin-leaf heart ---------- */
  const leaf = buildLeafHeart(textures);
  scene.add(leaf.root);

  /* ---------- 2. pollen motes ---------- */
  const moteGeo = new SphereGeometry(1, 10, 8);
  const motes = Array.from({ length: 9 }, (_, i) => {
    const m = new Mesh(moteGeo, new MeshBasicMaterial({ color: C.pollen, transparent: true, opacity: 0, depthWrite: false }));
    const r = (k: number) => {
      const s = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    scene.add(m);
    return { m, fx: r(1), fy: r(2), z: (r(3) - 0.5) * 160, size: 1.4 + r(4) * 1.8, speed: 0.6 + r(5) * 0.7, seed: r(6) * 10 };
  });

  /* ---------- 3. the bird ---------- */
  const bird = buildBird();
  scene.add(bird.root);

  /* ---------- 4. the sheep ---------- */
  const sheep = buildSheep(textures);
  scene.add(sheep.root);

  /* ---------- layout: read the page, map it onto the scene ---------- */
  let W = 1;
  let H = 1;
  let stacked = false;
  let device: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let text: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let actions: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let controls: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let motif = { x: 0, y: 0, s: 512 };
  let motifOpacity = 0.32;

  const measure = () => {
    const hr = hero.getBoundingClientRect();
    const rel = (sel: string): Rect => {
      const el = hero.querySelector(sel);
      if (!el) return { x: 0, y: 0, w: 0, h: 0 };
      const r = el.getBoundingClientRect();
      return { x: r.left - hr.left, y: r.top - hr.top, w: r.width, h: r.height };
    };
    W = Math.max(1, hr.width);
    H = Math.max(1, hr.height);
    stacked = W < 1024;
    device = rel('.sc-device');
    text = rel('.sc-hero__text');
    actions = rel('.sc-hero__actions');
    controls = rel('.sc-stage__controls');
    const m = hero.querySelector<HTMLElement>('.sc-hero__motif');
    if (m) motif = { x: m.offsetLeft, y: m.offsetTop, s: m.offsetWidth || 512 };
    const o = parseFloat(getComputedStyle(hero).getPropertyValue('--motif-opacity'));
    if (Number.isFinite(o) && o > 0) motifOpacity = o;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.set(0, 0, H / 2 / Math.tan((camera.fov * Math.PI) / 360));
    camera.near = camera.position.z / 20;
    camera.far = camera.position.z * 4;
    camera.updateProjectionMatrix();
    leaf.setFade(H * dpr);
  };

  // hero px (y down) → world (y up, origin at the hero centre)
  const wx = (x: number) => x - W / 2;
  const wy = (y: number) => H / 2 - y;

  /* ---------- pointer tilt (desktop only) ---------- */
  const fine = window.matchMedia?.('(pointer: fine)').matches ?? false;
  let tiltX = 0;
  let tiltY = 0;
  let aimX = 0;
  let aimY = 0;
  const onPointer = (e: PointerEvent) => {
    aimX = (e.clientX / window.innerWidth - 0.5) * 2;
    aimY = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  if (fine) window.addEventListener('pointermove', onPointer, { passive: true });

  /* ---------- choreography ---------- */
  const BIRD = { start: 0.9, dur: 7.6, period: 16 };
  const SHEEP = { start: 2.4, period: 24, pause: 1.15, ramp: 0.4 };

  const update = (t: number, dt: number) => {
    const scroll = clamp(window.scrollY || 0, 0, 1400);
    const k = Math.min(1, dt * 3);
    tiltX += (aimX - tiltX) * k;
    tiltY += (aimY - tiltY) * k;

    // Leaf heart: same placement and scroll drift as the CSS motif, plus breath and tilt.
    const s = motif.s;
    leaf.root.position.set(wx(motif.x + s * 0.3) - scroll * 0.04, wy(motif.y + s * 0.3) - scroll * 0.3, 0);
    leaf.root.rotation.set(tiltY * 0.05, tiltX * 0.07, ((8 + scroll * 0.016) * Math.PI) / 180);
    leaf.root.scale.setScalar((s / 512) * (1 + scroll * 0.00022));
    leaf.animate(t, motifOpacity);

    // Pollen: drifting slowly upward through the leaf's side of the hero.
    const spanW = stacked ? W : W * 0.56;
    motes.forEach((p, i) => {
      const yy = ((p.fy * H - t * 7 * p.speed) % H + H) % H;
      const xx = p.fx * spanW + Math.sin(t * 0.35 * p.speed + p.seed) * 26;
      p.m.position.set(wx(xx), wy(yy) - scroll * 0.12, p.z + Math.sin(t * 0.2 + i) * 30);
      p.m.scale.setScalar(p.size);
      const edge = smooth(0, 0.12, yy / H) * (1 - smooth(0.8, 1, yy / H));
      (p.m.material as MeshBasicMaterial).opacity = (0.35 + 0.3 * Math.sin(t * 0.9 * p.speed + p.seed)) * edge * 0.9;
    });

    // Bird: a quadratic arc from the right edge to the left, above the headline.
    const bt = (t - BIRD.start) % BIRD.period;
    const bu = t >= BIRD.start ? bt / BIRD.dur : -1;
    bird.root.visible = bu >= 0 && bu <= 1;
    if (bird.root.visible) {
      const sc = stacked ? 0.66 : 1.1;
      const top = stacked ? 0 : text.y;
      const p0 = { x: W + 70, y: stacked ? 70 : top * 0.82 };
      const p1 = { x: W * 0.55, y: stacked ? 4 : top * -0.05 };
      const p2 = { x: -70, y: stacked ? 30 : top * 0.42 };
      const at = (u: number) => {
        const a = (1 - u) * (1 - u);
        const b = 2 * (1 - u) * u;
        const c = u * u;
        return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
      };
      const u = bu * (0.92 + 0.08 * bu); // eases off a touch as it leaves
      const pos = at(u);
      const ahead = at(Math.min(1, u + 0.01));
      const behind = at(Math.max(0, u - 0.01));
      const slope = Math.atan2(-(ahead.y - pos.y), Math.abs(ahead.x - pos.x) + 0.001);
      const slopePrev = Math.atan2(-(pos.y - behind.y), Math.abs(pos.x - behind.x) + 0.001);
      const flap = bird.animate(t);
      bird.root.position.set(wx(pos.x), wy(pos.y) + flap.bob * sc - scroll * 0.18, 40);
      bird.root.scale.setScalar(sc);
      bird.pitch.rotation.z = -slope * 0.9;
      bird.bank.rotation.x = 0.42 + clamp((slope - slopePrev) * 40, -0.35, 0.35);
    }

    // Sheep: out from behind the phone, along the open baseline under the buttons, off the left edge.
    const sheepScale = stacked ? 0.82 : 1.12;
    const v = stacked ? 44 : 64;
    let startX: number;
    let baseY: number;
    let pauseX: number;
    if (stacked) {
      startX = W + 40;
      const gapTop = actions.y + actions.h;
      const gapBottom = controls.h ? controls.y : gapTop + 64;
      baseY = gapTop + (gapBottom - gapTop) * 0.8;
      pauseX = W * 0.46;
    } else {
      startX = device.x + device.w * 0.55;
      const below = actions.y + actions.h;
      baseY = clamp(below + 80, below + 50, Math.max(below + 50, device.y + device.h - 16));
      pauseX = text.x + text.w * 0.52;
    }
    const endX = -60;
    const total = startX - endX;
    const pauseDist = clamp(startX - pauseX, 0, total);
    const r = SHEEP.ramp;
    const T1 = Math.max(0, (pauseDist - (v * r) / 2) / v);
    const walkTime = T1 + 2 * r + SHEEP.pause + (total - pauseDist - (v * r) / 2) / v;
    const st = t - SHEEP.start;
    const tau = st >= 0 ? st % Math.max(SHEEP.period, walkTime + 4) : -1;
    const dist = sheepDistance(tau, v, T1, r, SHEEP.pause);
    sheep.root.visible = tau >= 0 && dist < total;
    if (sheep.root.visible) {
      const moving = tau < T1 + r ? 1 - smooth(T1, T1 + r, tau) : smooth(T1 + r + SHEEP.pause, T1 + 2 * r + SHEEP.pause, tau);
      const nib = tau > T1 + r && tau < T1 + r + SHEEP.pause ? (tau - T1 - r) / SHEEP.pause : -1;
      sheep.animate(dist, moving, nib, t);
      sheep.root.position.set(wx(startX - dist), wy(baseY), 0);
      sheep.root.scale.setScalar(sheepScale);
    }
  };

  /* ---------- loop: runs only while the hero is on screen and the tab is visible ---------- */
  const param = new URLSearchParams(window.location.search).get('sceneTime');
  const frozenAt = param !== null && Number.isFinite(Number(param)) ? Number(param) : null;
  let time = frozenAt ?? 0;
  let raf = 0;
  let last = 0;
  let running = false;
  let heroOnScreen = true;
  let readySent = false;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    if (frozenAt === null) time += dt;
    update(time, frozenAt === null ? dt : 1);
    renderer.render(scene, camera);
    if (!readySent) {
      readySent = true;
      onReady();
    }
  };
  const sync = () => {
    const should = !document.hidden && heroOnScreen;
    if (should && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  };

  measure();
  const ro = new ResizeObserver(() => measure());
  ro.observe(hero);
  const dev = hero.querySelector('.sc-device');
  if (dev) ro.observe(dev);
  const io = new IntersectionObserver((entries) => {
    heroOnScreen = entries.some((e) => e.isIntersecting);
    sync();
  });
  io.observe(hero);
  document.addEventListener('visibilitychange', sync);
  sync();

  return {
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pointermove', onPointer);
      const mats = new Set<Material>();
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: Material) => mats.add(m));
        }
      });
      mats.forEach((m) => m.dispose());
      textures.forEach((tx) => tx.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** Distance walked after tau seconds: constant speed, a smooth stop at the pause, then on again. */
function sheepDistance(tau: number, v: number, T1: number, r: number, pause: number) {
  if (tau < 0) return 0;
  if (tau < T1) return v * tau;
  const d1 = v * T1;
  if (tau < T1 + r) {
    const x = tau - T1;
    return d1 + v * x - (v * x * x) / (2 * r);
  }
  const d2 = d1 + (v * r) / 2;
  const t2 = T1 + r + pause;
  if (tau < t2) return d2;
  if (tau < t2 + r) {
    const x = tau - t2;
    return d2 + (v * x * x) / (2 * r);
  }
  return d2 + (v * r) / 2 + v * (tau - t2 - r);
}

/* ======================================================================
 * Leaf heart: the two logo leaves drawn from the SVG paths onto canvases,
 * mapped onto gently cupped planes that sway around their shared stem.
 * ====================================================================== */
const BACK = 'M248 470C140 410 18 310 22 190C26 95 95 58 150 70C196 80 226 102 238 132C262 214 268 370 248 470Z';
const BACK_VEINS = [
  'M248 466C205 380 150 250 128 82',
  'M222 412Q160 392 108 362M194 342Q130 322 70 292M170 272Q110 246 52 220M151 204Q102 172 58 142M137 140Q106 108 82 88',
];
const FRONT = 'M258 474C205 410 178 300 212 205C250 110 350 58 458 34C492 125 498 262 440 345C390 418 318 455 258 474Z';
const FRONT_SHADE = 'M258 474C300 360 365 190 458 34C492 125 498 262 440 345C390 418 318 455 258 474Z';
const FRONT_VEINS = [
  'M260 470C300 360 365 190 454 40',
  'M290 386Q255 346 216 322M318 316Q280 266 234 236M348 246Q310 192 272 162M380 176Q352 128 322 102M412 110Q396 82 382 64',
  'M300 360Q350 370 386 388M330 286Q390 290 444 310M360 216Q420 216 474 230M392 148Q440 145 482 150M425 86Q455 82 476 90',
];

function leafTexture(draw: (g: CanvasRenderingContext2D) => void) {
  const size = 1024;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d');
  if (!g) throw new Error('no 2d context');
  g.scale(size / 512, size / 512);
  draw(g);
  // the motif's radial mask: solid to 54 %, gone at the closest side
  g.globalCompositeOperation = 'destination-in';
  const cx = 256;
  const cy = 512 * 0.48;
  const rad = Math.min(cx, cy);
  const m = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
  m.addColorStop(0.54, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m;
  g.fillRect(0, 0, 512, 512);
  const tx = new CanvasTexture(cv);
  tx.colorSpace = SRGBColorSpace;
  tx.anisotropy = 4;
  return tx;
}

function grad(g: CanvasRenderingContext2D, box: [number, number, number, number], v: [number, number, number, number], stops: [number, string][]) {
  const [bx, by, bw, bh] = box;
  const l = g.createLinearGradient(bx + v[0] * bw, by + v[1] * bh, bx + v[2] * bw, by + v[3] * bh);
  stops.forEach(([o, c]) => l.addColorStop(o, c));
  return l;
}

function veins(g: CanvasRenderingContext2D, paths: string[]) {
  g.lineCap = 'round';
  g.strokeStyle = C.leafVein;
  paths.forEach((d, i) => {
    g.globalAlpha = i === 0 ? 0.9 : 0.6;
    g.lineWidth = i === 0 ? 3.2 : 2;
    g.stroke(new Path2D(d));
  });
  g.globalAlpha = 1;
}

/** Plane in 512-space (SVG coords), cupped across its midrib A→B and curling back toward the tip. */
function leafGeometry(a: [number, number], b: [number, number], cup: number, curl: number) {
  const geo = new PlaneGeometry(512, 512, 48, 48);
  const pos = geo.getAttribute('position');
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  for (let i = 0; i < pos.count; i += 1) {
    const sx = pos.getX(i) + 256;
    const sy = 256 - pos.getY(i);
    const along = ((sx - a[0]) * dx + (sy - a[1]) * dy) / (len * len);
    const across = ((sx - a[0]) * dy - (sy - a[1]) * dx) / len;
    const z = cup * (across / 120) ** 2 - curl * clamp(along, 0, 1.2) ** 2;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildLeafHeart(textures: Texture[]) {
  const backTex = leafTexture((g) => {
    g.fillStyle = grad(g, [18, 58, 250, 412], [0.15, 0.05, 0.75, 1], [[0, C.leafMid], [1, C.leafDeep]]);
    g.fill(new Path2D(BACK));
    veins(g, BACK_VEINS);
  });
  const frontTex = leafTexture((g) => {
    g.fillStyle = grad(g, [178, 34, 310, 440], [0.2, 0.1, 0.85, 0.95], [[0, C.leafLight], [0.55, C.leafMid], [1, C.leafDeep]]);
    g.fill(new Path2D(FRONT));
    g.globalAlpha = 0.8;
    g.fillStyle = grad(g, [258, 34, 240, 440], [0.3, 0, 0.7, 1], [[0, C.leafDeep], [1, C.leafDark]]);
    g.fill(new Path2D(FRONT_SHADE));
    g.globalAlpha = 1;
    veins(g, FRONT_VEINS);
  });
  textures.push(backTex, frontTex);

  const fadeUniform = { value: 1000 };
  const material = (map: Texture) => {
    const m = new MeshLambertMaterial({ map, transparent: true, depthWrite: false, side: DoubleSide, opacity: 0 });
    // Same bottom fade as the CSS backdrop mask (solid to 62 % of the hero, gone at its foot).
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uHeroH = fadeUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uHeroH;\nvoid main() {')
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n  gl_FragColor.a *= clamp((gl_FragCoord.y / uHeroH) / 0.38, 0.0, 1.0);',
        );
    };
    return m;
  };
  const backMat = material(backTex);
  const frontMat = material(frontTex);

  // Both leaves hinge at the shared stem (≈ 254, 472 in SVG space).
  const stem = { x: 254 - 256, y: 256 - 472 };
  const mk = (geo: PlaneGeometry, mat: MeshLambertMaterial, z: number) => {
    const pivot = new Group();
    pivot.position.set(stem.x, stem.y, z);
    const mesh = new Mesh(geo, mat);
    mesh.position.set(-stem.x, -stem.y, 0);
    pivot.add(mesh);
    return pivot;
  };
  const back = mk(leafGeometry([248, 466], [128, 82], 26, 34), backMat, -18);
  const front = mk(leafGeometry([260, 470], [454, 40], 30, 40), frontMat, 12);

  // root sits on the motif's transform origin (30 % / 30 %); inner shifts the 512 square back under it
  const root = new Group();
  const inner = new Group();
  inner.position.set(256 - 153.6, -(256 - 153.6), 0);
  inner.add(back, front);
  root.add(inner);

  return {
    root,
    setFade(px: number) {
      fadeUniform.value = px;
    },
    animate(t: number, opacity: number) {
      const breath = Math.sin(t * 0.55);
      back.rotation.set(0.05 * Math.sin(t * 0.43 + 1.2), 0.07 * Math.sin(t * 0.37), 0.018 * breath);
      front.rotation.set(0.06 * Math.sin(t * 0.47), -0.08 * Math.sin(t * 0.33 + 0.8), -0.022 * Math.sin(t * 0.6 + 0.4));
      inner.scale.setScalar(1 + 0.008 * breath);
      backMat.opacity = opacity;
      frontMat.opacity = opacity;
    },
  };
}

/* ======================================================================
 * Bird: a folded-paper swallow-ish bird, nose toward −x.
 * Wings hinge at the shoulder (inner panel) and wrist (outer panel).
 * ====================================================================== */
function buildBird() {
  const root = new Group(); // position + view yaw
  const pitch = new Group();
  const bank = new Group();
  root.add(pitch);
  pitch.add(bank);
  root.rotation.y = 0.32;

  // body: a faceted spindle, sage on top and cream below
  const bodyGeo = new SphereGeometry(1, 8, 6);
  bodyGeo.scale(13, 4.2, 4.6);
  const pos = bodyGeo.getAttribute('position');
  const colors: number[] = [];
  const top = [0x4c / 255, 0x84 / 255, 0x60 / 255];
  const cream = [0xf3 / 255, 0xef / 255, 0xe2 / 255];
  for (let i = 0; i < pos.count; i += 1) {
    // taper the tail end
    const x = pos.getX(i);
    if (x > 0) pos.setY(i, pos.getY(i) * (1 - (x / 13) * 0.45));
    colors.push(...(pos.getY(i) > -0.6 ? top : cream).map((c) => c ** 2.2));
  }
  bodyGeo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  bodyGeo.computeVertexNormals();
  const body = new Mesh(bodyGeo, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  bank.add(body);

  const headGeo = new IcosahedronGeometry(1, 0);
  headGeo.scale(4.8, 4.2, 4.2);
  const head = new Mesh(headGeo, lambert(C.birdBack));
  head.position.set(-11.5, 2, 0);
  bank.add(head);
  const beakGeo = new CylinderGeometry(0, 1.3, 4.6, 4);
  const beak = new Mesh(beakGeo, lambert(C.beak));
  beak.rotation.z = Math.PI / 2;
  beak.position.set(-17.6, 1.4, 0);
  bank.add(beak);

  // forked tail, horizontal
  const tail = new Mesh(
    triangles([
      [10, 0.6, 0, 23, 1.6, -5.5, 18, 1, 0],
      [10, 0.6, 0, 18, 1, 0, 23, 1.6, 5.5],
    ]),
    lambert(C.wingOuter, { side: DoubleSide }),
  );
  bank.add(tail);

  // wings: inner panel from the shoulder, outer panel from the wrist (z outward, leading edge toward −x)
  const innerGeo = triangles([
    [-6, 0, 0, 5, 0, 0, 3, 0.6, 15],
    [-6, 0, 0, 3, 0.6, 15, -4, 0.9, 15],
  ]);
  const outerGeo = triangles([
    [-4, 0, 0, 3, 0, 0, 9, -0.5, 23],
    [-4, 0, 0, 9, -0.5, 23, -1.5, 1, 13],
  ]);
  const mirror = (g: BufferGeometry) => {
    const m = g.clone();
    m.scale(1, 1, -1);
    // keep the winding (and so the lit side) consistent after the mirror
    const p = m.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
      p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
      p.setXYZ(i + 2, x, y, z);
    }
    m.computeVertexNormals();
    return m;
  };
  const innerMat = lambert(C.wingInner, { side: DoubleSide });
  const outerMat = lambert(C.wingOuter, { side: DoubleSide });
  const wing = (side: 1 | -1) => {
    const shoulder = new Group();
    shoulder.position.set(-2, 2, 3 * side);
    shoulder.add(new Mesh(side > 0 ? innerGeo : mirror(innerGeo), innerMat));
    const wrist = new Group();
    wrist.position.set(-1, 0.75, 15 * side);
    wrist.add(new Mesh(side > 0 ? outerGeo : mirror(outerGeo), outerMat));
    shoulder.add(wrist);
    bank.add(shoulder);
    return { shoulder, wrist, side };
  };
  const wings = [wing(1), wing(-1)];

  return {
    root,
    pitch,
    bank,
    /** Wingbeat with gliding pauses: ~1.5 s of flapping, ~1.1 s of glide. */
    animate(t: number) {
      const cycle = 2.6;
      const c = t % cycle;
      const amp = smooth(0, 0.25, c) * (1 - smooth(1.3, 1.6, c));
      const phase = t * Math.PI * 2 * 3.1;
      const beat = Math.sin(phase);
      const glide = 0.16;
      wings.forEach(({ shoulder, wrist, side }) => {
        const up = glide + amp * (0.08 + 0.78 * beat);
        const tip = 0.06 + amp * (0.38 * Math.sin(phase - 0.7));
        shoulder.rotation.x = -up * side;
        wrist.rotation.x = -tip * side;
      });
      return { bob: -amp * 1.6 * beat };
    },
  };
}

/* ======================================================================
 * Sheep: clustered wool puffs, charcoal face with drooping ears,
 * four slender legs on a trot gait, a fluffy tail. Nose toward −x.
 * ====================================================================== */
function buildSheep(textures: Texture[]) {
  const root = new Group(); // ground point, under the body
  const yaw = new Group();
  yaw.rotation.y = 0.42; // a little three-quarter, toward the viewer
  root.add(yaw);
  const body = new Group();
  yaw.add(body);

  const puff = new IcosahedronGeometry(1, 1);
  const woolMats = [lambert(C.wool), lambert(C.woolShade), lambert(C.woolWarm)];
  const puffs: [number, number, number, number, number][] = [
    [-11, 3, 2, 9.5, 0], [-3, 7.5, 3, 10.5, 2], [7, 6.5, -1, 10.5, 0], [15, 2.5, 1, 8.5, 1],
    [0, -3, 6, 10, 2], [10, -3.5, 5, 8.5, 0], [-10, -3.5, 4, 8.5, 1], [2, 0, -6, 11, 1],
    [-6, 2, -5, 9.5, 0], [16, -3, -3, 7, 1], [-1, 10.5, -2, 7.5, 2], [11, 10, 1, 6.5, 2], [-13, 8, -1, 6.5, 0],
  ];
  puffs.forEach(([x, y, z, r, m]) => {
    const p = new Mesh(puff, woolMats[m]);
    p.position.set(x, y, z);
    p.scale.set(r, r * 0.92, r);
    body.add(p);
  });
  const tail = new Mesh(puff, woolMats[0]);
  tail.position.set(23, 4, 0);
  tail.scale.setScalar(4);
  body.add(tail);

  // head on a neck pivot so it can nod down to nibble
  const neck = new Group();
  neck.position.set(-16, 5, 0);
  body.add(neck);
  const faceMat = lambert(C.face);
  const headGeo = new IcosahedronGeometry(1, 1);
  headGeo.scale(7.4, 4.7, 4.4);
  const head = new Mesh(headGeo, faceMat);
  head.position.set(-7, 0.2, 0);
  head.rotation.z = 0.62; // muzzle points down-forward
  neck.add(head);
  [[-1.5, 6.2, 0.5, 4.4], [1, 4.6, 2.4, 3.6], [0.5, 4.6, -2.4, 3.4]].forEach(([x, y, z, r]) => {
    const tuft = new Mesh(puff, woolMats[2]);
    tuft.position.set(x, y, z);
    tuft.scale.setScalar(r);
    neck.add(tuft);
  });
  const earGeo = new SphereGeometry(1, 6, 4);
  earGeo.scale(4.4, 1.3, 2.1);
  earGeo.translate(3.6, 0, 0); // hinge at the ear root
  [1, -1].forEach((side) => {
    const ear = new Mesh(earGeo, faceMat);
    ear.position.set(-4.6, 2.6, 3.6 * side);
    ear.rotation.set(0.5 * side, -1.05 * side, -0.55);
    neck.add(ear);
  });
  const eyeGeo = new SphereGeometry(0.95, 8, 6);
  const eye = new Mesh(eyeGeo, new MeshBasicMaterial({ color: C.eye }));
  eye.position.set(-8.4, 2.4, 3.7);
  neck.add(eye);

  // legs: hinge at the top
  const legGeo = new CylinderGeometry(1.45, 1.1, 14.5, 6);
  legGeo.translate(0, -7.25, 0);
  const legMat = lambert(C.leg);
  const legs = ([[-10, 4.5, 0], [-10, -4.5, 1], [10, 4.5, 1], [10, -4.5, 0]] as const).map(([x, z, pair]) => {
    const leg = new Mesh(legGeo, legMat);
    leg.position.set(x, -7, z);
    body.add(leg);
    return { leg, pair };
  });

  // soft contact shadow, a camera-facing ellipse
  const sc = document.createElement('canvas');
  sc.width = 64;
  sc.height = 64;
  const g = sc.getContext('2d');
  if (!g) throw new Error('no 2d context');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const shadowTex = new CanvasTexture(sc);
  textures.push(shadowTex);
  const shadow = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ color: C.shadow, alphaMap: shadowTex, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  shadow.scale.set(54, 7, 1);
  shadow.position.set(1, 0.5, -10);
  root.add(shadow);

  const hip = 21.5; // body centre above the ground
  return {
    root,
    /** dist: px walked (drives the gait) · moving: 0..1 · nib: 0..1 through the pause, or −1 */
    animate(dist: number, moving: number, nib: number, t: number) {
      const stride = 23; // px per full gait cycle
      const p = (dist / stride) * Math.PI * 2;
      const swing = 0.46 * moving;
      legs.forEach(({ leg, pair }) => {
        leg.rotation.z = (pair ? 1 : -1) * swing * Math.sin(p);
      });
      const bob = moving * 1.3 * (0.5 - 0.5 * Math.cos(2 * p));
      body.position.y = hip + bob;
      body.rotation.z = moving * 0.03 * Math.sin(p);
      // breathing while standing, a nod-and-nibble during the pause
      let nod = 0.05 * Math.sin(2 * p) * moving + 0.02 * Math.sin(t * 2.2) * (1 - moving);
      if (nib >= 0) {
        const down = smooth(0, 0.28, nib) * (1 - smooth(0.74, 1, nib));
        nod += down * (0.82 + 0.07 * Math.sin(nib * Math.PI * 10));
      }
      neck.rotation.z = nod;
    },
  };
}
