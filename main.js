/// <reference path="./.dy/dy.d.ts" />
import * as T from 'three';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { ClawCore } from './src/claw-core.js';
import { createHudOverlay } from './src/hud.js';
import { createState } from './src/state.js';
import { playSfx, startBgm, pauseAll, resumeAll, disposeAudio } from './src/audio-player.js';
import { createFeedScene } from './scenes/feed.js';

const ready = dy.deferFeedReady();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);

const canvasEl = document.getElementById('game');
const renderer = new T.WebGLRenderer({
  canvas: canvasEl,
  antialias: false,
  powerPreference: 'high-performance',
  alpha: false,
});
const getDpr = () => Math.min(window.devicePixelRatio || 1, 1.25);
renderer.setPixelRatio(getDpr());
renderer.autoClear = false;

const scene3d = new T.Scene();
const camera3d = new T.PerspectiveCamera(41, 9 / 16, 0.08, 55);
const hud = createHudOverlay();

let snapshot = null;
let safeAreaSub = null;
let wanted = 'feed';
let activeScene = null;
let activeName = '';
let detailScene = null;
let detailPromise = null;
let readySent = false;
let paused = true;
let disposed = false;
let enteringDetail = false;
let frameId = null;
let lastNow = performance.now();
let hudDirty = true;

function requestHud() {
  hudDirty = true;
}

const store = createState(() => requestHud());

const PHASE_TEXT = {
  ready: '点任意娃娃直接抓 · 闪金光更稳',
  lower: '抓爪下降中...',
  close: '收紧抓爪...',
  lift: '正在提起...',
  carry: '运往取偶口...',
  release: '松爪掉落...',
  return: '回位中...',
};

const CALLOUT_TEXT = {
  perfect: '闪金时机! 抓力加成',
  power: '满格强力保底已激活!',
  orb: '震荡波爆发! 道具各+1',
  magnet: '磁吸锁爪! 金属/闪光稳抓',
  sweep: '推拨横扫! 冲向取偶口',
  close: '差一毫米! 再试一次',
  win: '一爪入魂!',
};

const core = new ClawCore({
  renderer,
  scene: scene3d,
  camera: camera3d,
  casual: true,
  mode: 'night',
  onPhase: (p) => {
    store.state.statusText = PHASE_TEXT[p] || PHASE_TEXT.ready;
    store.state.statusKind = p;
    requestHud();
  },
  onSound: (s) => {
    playSfx(s);
  },
  onCallout: (kind) => {
    const text = CALLOUT_TEXT[kind];
    if (!text) return;
    store.state.callout = { text, kind, until: Date.now() + 2100 };
    requestHud();
  },
  onOrb: () => {
    store.recordOrb();
    store.state.callout = { text: CALLOUT_TEXT.orb, kind: 'orb', until: Date.now() + 2300 };
    playSfx('orb');
    requestHud();
  },
  onTarget: (d, strong, shiny) => {
    store.state.aimed = d;
    store.state.aimedStrong = !!strong;
    store.state.aimedShiny = !!shiny;
    requestHud();
  },
  onCatch: (d, info = {}) => {
    if (!d) {
      store.recordMiss();
      store.state.statusText = '差一点! 保底能量+1';
      playSfx('miss');
      requestHud();
      return;
    }
    const { first, setNow } = store.recordCatch(d, !!info.shiny);
    store.state.statusText = setNow
      ? `集齐本机全部8款!`
      : first
        ? `新解锁 ${d.zh}! 已存云图鉴`
        : `抓到 ${d.zh}! 收藏+1`;
    playSfx('win');
    requestHud();
  },
});

function doDrop() {
  if (!core || core.phase !== 'ready') return false;
  const st = store.state;
  const used = st.clawMode;
  if (used === 'magnet' && st.tools.magnet > 0) st.tools.magnet--;
  else if (used === 'sweep' && st.tools.sweep > 0) st.tools.sweep--;
  core.setClawMode(used);
  core.luck = Math.min(5, st.misses) * 0.06;
  core.pityActive = st.misses >= 5;
  st.plays++;
  playSfx('coin');
  const ok = core.start();
  if (!ok) {
    if (used === 'magnet') st.tools.magnet++;
    if (used === 'sweep') st.tools.sweep++;
  } else if (used !== 'normal') {
    st.clawMode = 'normal';
  }
  requestHud();
  return ok;
}

function switchMachine(idx) {
  if (!core || core.phase !== 'ready' || idx === core.index) return false;
  store.state.machine = idx;
  store.scheduleSave();
  core.setTheme(idx);
  playSfx('tick');
  requestHud();
  return true;
}

const ctxApp = {
  core,
  hud,
  store,
  audio: { playSfx, startBgm, pauseAll, resumeAll },
  getSnapshot: () => snapshot,
  requestHud,
  doDrop,
  switchMachine,
};

const feedScene = createFeedScene(ctxApp);

function applyViewport() {
  const w = Math.max(1, window.innerWidth || 390);
  const h = Math.max(1, window.innerHeight || 844);
  const dpr = getDpr();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  core.setViewport(w, h);
  hud.setSize(w, h, dpr);
  activeScene?.recompute?.();
  requestHud();
}

function mountScene(nextScene, name) {
  if (activeScene === nextScene && activeName === name) return;
  activeScene?.unmount?.();
  activeScene = nextScene;
  activeName = name;
  activeScene.mount?.();
  requestHud();
}

function syncScene() {
  if (wanted === 'feed') {
    mountScene(feedScene, 'feed');
    return;
  }
  if (detailScene) {
    mountScene(detailScene, 'detail');
    return;
  }
  if (detailPromise) return;
  detailPromise = import('./scenes/detail.js')
    .then((mod) => {
      detailScene = mod.createDetailScene(ctxApp);
      if (wanted === 'detail' && !disposed) mountScene(detailScene, 'detail');
    })
    .catch((err) => {
      console.warn('[claw] 详情分包加载失败', err);
    })
    .finally(() => {
      detailPromise = null;
    });
}

function renderFrame() {
  if (activeScene) {
    hud.draw(activeScene.hudKey(), activeScene.drawHud);
    hudDirty = false;
  }
  renderer.clear();
  renderer.render(scene3d, camera3d);
  renderer.clearDepth();
  renderer.render(hud.scene, hud.camera);
}

function scheduleFrame() {
  if (!paused && !disposed && frameId === null) {
    frameId = requestAnimationFrame(frame);
  }
}

function frame(now) {
  frameId = null;
  if (paused || disposed) return;
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  activeScene?.update?.(dt);
  core.step(dt);
  if (hudDirty || activeScene) renderFrame();
  if (!readySent && activeScene && activeName === wanted) {
    readySent = true;
    ready();
    setTimeout(() => {
      loadFont().catch(() => {});
      store.initArchive();
      if (wanted === 'feed' && !detailScene && !detailPromise) {
        detailPromise = import('./scenes/detail.js')
          .then((mod) => { detailScene = mod.createDetailScene(ctxApp); })
          .catch(() => {})
          .finally(() => { detailPromise = null; });
      }
    }, 0);
  }
  scheduleFrame();
}

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = dy.loadFont?.(path);
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('ClawFont', `url(${path})`).load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    hud.setFont(`${JSON.stringify(family)}, sans-serif`);
    requestHud();
  }
}

// Unified pointer forwarding using template pointer-coordinates.js
for (const type of ['click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvasEl.addEventListener(type, (e) => {
    if (paused || disposed || !activeScene) return;
    if (type === 'pointerdown') startBgm();
    const uv = pointerToCanvasUV(e, canvasEl);
    if (!uv) return;
    const result = activeScene.onPointer(type, uv, e);
    if (wanted === 'feed' && result === 'enter-detail' && !enteringDetail) {
      enteringDetail = true;
      dy.enterDetail()
        .catch((err) => console.warn('[claw] 进入详情失败', err))
        .finally(() => { enteringDetail = false; });
    }
  });
}

// Initialize cabinet immediately with Machine 01
core.setTheme(0);
applyViewport();

safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  activeScene?.recompute?.();
  hud.invalidate();
  requestHud();
});

dy.onLifecycleChange((s) => {
  const wasPaused = paused;
  paused = !s.visible;
  const next = s.scene ?? 'feed';
  const changed = next !== wanted;
  wanted = next;
  if (paused) {
    pauseAll();
    store.flushSave();
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    return;
  }
  if (wasPaused) {
    lastNow = performance.now();
    resumeAll();
  }
  if (changed || activeName !== wanted) {
    applyViewport();
    syncScene();
  }
  renderFrame();
  scheduleFrame();
});

window.addEventListener('resize', () => {
  if (!safeAreaSub?.supportsChanges && typeof dy.refreshSafeArea === 'function') {
    snapshot = dy.refreshSafeArea();
  }
  applyViewport();
});

canvasEl.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  paused = true;
  if (frameId !== null) {
    cancelAnimationFrame(frameId);
    frameId = null;
  }
});
canvasEl.addEventListener('webglcontextrestored', () => {
  if (disposed) return;
  paused = false;
  lastNow = performance.now();
  hud.invalidate();
  scheduleFrame();
});

function dispose() {
  if (disposed) return;
  disposed = true;
  if (frameId !== null) {
    cancelAnimationFrame(frameId);
    frameId = null;
  }
  paused = true;
  safeAreaSub?.unsubscribe?.();
  activeScene?.unmount?.();
  store.flushSave();
  store.dispose();
  disposeAudio();
  core.dispose();
  hud.dispose();
  renderer.dispose();
  if (typeof dy !== 'undefined') dy.disposePlatform?.({ sceneOnly: false });
}

window.addEventListener('pagehide', (e) => {
  if (e && e.persisted) return;
  dispose();
});
window.addEventListener('pageshow', (e) => {
  if (!e || !e.persisted || disposed) return;
  paused = false;
  lastNow = performance.now();
  hud.invalidate();
  scheduleFrame();
});

// Kick off Feed BGM immediately where permitted
startBgm();
