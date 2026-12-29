/// <reference path="./.dy/dy.d.ts" />

import { Vector3 } from 'three';
import { createFeed } from './scenes/feed.js';
import { createView } from './view.js';

const ready = dy.deferFeedReady();
const requestDetail = () => dy.enterDetail();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
const canvas = document.getElementById('game');
const view = createView(canvas);
const state = { placed: new Set() };
const point = new Vector3();

let snapshot = null;
let safeAreaSub = null;
let wanted;
let active;
let activeName = '';
let detail;
let detailRequest;
let loadFailed = false;
let loadProgress = 0;
let readySent = false;
let detailPreloaded = false;
let paused = true;
let last = performance.now();
let animationTime = last / 1000;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((error) => {
    detailPreloaded = false;
    console.warn('[光球归位] 详情分包预加载失败', error);
  });
}

function caption() {
  if (activeName === wanted) return active.message();
  if (loadFailed) return '详情加载失败 · 点此重试';
  return `正在加载详情 · ${Math.round(loadProgress * 100)}%`;
}

function refreshHud(options) {
  if (paused) return;
  const progress = activeName !== wanted && !loadFailed ? loadProgress : null;
  const entry = requestDetail && wanted === 'feed' && activeName === 'feed' ? active.detailEntry : null;
  view.drawHud(wanted === activeName ? active.label : '同色归位', caption(), { ...options, progress, entry });
}

const feed = createFeed(state, refreshHud);

function layout({ deferHud = false } = {}) {
  active?.cancel?.();
  view.layout(snapshot, wanted);
  if (!deferHud) refreshHud({ immediate: true });
}

function unmountActive() {
  const prev = active;
  if (!prev) return;
  prev.cancel?.();
  prev.unmount?.();
  view.scene.remove(prev.group);
  // 切离详情场景时触发平台级场景临时资源清理，避免反复切页累积缓存。
  if (prev === detail && typeof dy !== 'undefined') {
    dy.disposePlatform?.({ sceneOnly: true });
  }
  active = null;
  activeName = '';
}

function mount(scene) {
  if (active === scene) return;
  unmountActive();
  active = scene;
  activeName = wanted;
  view.scene.add(scene.group);
  active.mount?.();
  refreshHud({ immediate: true });
}

// CLI 在动态导入前加载 detail 分包，并复用已发起的请求。
function loadDetailModule() {
  return import('./scenes/detail.js');
}

function syncScene() {
  if (wanted === 'feed') {
    mount(feed);
    return;
  }
  if (detail) {
    mount(detail);
    return;
  }
  // 切入详情但分包尚未就绪时立即卸载旧 Feed，避免在详情新尺寸下把旧 Feed 画面拉伸渲染出来。
  if (active && activeName !== wanted) {
    unmountActive();
  }
  loadProgress = Math.max(loadProgress, 0.15);
  refreshHud({ immediate: true });
  if (!paused) view.render();
  if (detail || detailRequest || loadFailed) return;

  detailRequest = loadDetailModule()
    .then((module) => {
      loadProgress = 0.65;
      refreshHud({ immediate: true });
      return module.createDetail(state, refreshHud);
    })
    .then((scene) => {
      loadProgress = 1;
      detail = scene;
    })
    .catch((error) => {
      console.warn('[光球归位] 详情加载失败', error);
      loadFailed = wanted === 'detail';
    })
    .finally(() => {
      detailRequest = null;
      if (wanted === 'detail') syncScene();
    });
}

let enteringDetail = false;
for (const type of ['click', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (event) => {
    if (paused) return;
    const { inside, footer, entryHit } = view.input(event, point);
    if (wanted === 'detail' && loadFailed && (type === 'click' || type === 'pointerup') && footer) {
      loadFailed = false;
      syncScene();
      return;
    }
    if (activeName !== wanted || (type === 'click' && !inside)) return;
    const action = active.input(type, point, event, inside, wanted === 'feed' ? entryHit : footer);
    if (wanted === 'feed' && action === 'enter-detail' && requestDetail && !enteringDetail) {
      enteringDetail = true;
      requestDetail().catch((error) => {
        console.warn('[光球归位] 进入详情失败', error);
      }).finally(() => {
        enteringDetail = false;
      });
    }
  });
}

safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  if (wanted) layout();
});
dy.onLifecycleChange((state) => {
  const wasPaused = paused;
  paused = !state.visible;
  const next = state.scene ?? 'feed';
  const sceneChanged = next !== wanted;
  if (sceneChanged) {
    wanted = next;
    loadFailed = false;
    loadProgress = 0;
  }
  if (paused) {
    active?.cancel?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (wasPaused) last = performance.now();
  if (sceneChanged || activeName !== wanted) {
    // syncScene()/mount() 会立即刷新 HUD，这里先更新几何，避免冷启/切页连续重绘两次 HUD
    layout({ deferHud: true });
    syncScene();
  } else if (wasPaused) {
    refreshHud({ immediate: true });
  }
  if (readySent && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  scheduleFrame();
});
window.addEventListener('resize', () => {
  if (!safeAreaSub?.supportsChanges) snapshot = dy.refreshSafeArea();
  if (wanted) layout();
});

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = dy.loadFont?.(path);
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('OrbUI', 'url(' + path + ')').load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    view.setFont(JSON.stringify(family) + ', sans-serif');
    refreshHud({ immediate: true });
  }
}

function scheduleFrame() {
  if (!paused && frameId === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  animationTime += elapsed;
  active?.update?.(animationTime, Math.min(0.05, elapsed));
  view.render();
  if (!readySent && active && activeName === wanted) {
    readySent = true;
    ready();
    setTimeout(() => {
      loadFont().catch((error) => console.warn('[font] 中文字体加载失败', error));
      prefetchDetailIfFeed();
    }, 0);
  }
  scheduleFrame();
}

let disposed = false;

function dispose() {
  if (disposed) return;
  disposed = true;
  if (frameId !== null) {
    cancelAnimationFrame(frameId);
    frameId = null;
  }
  paused = true;
  safeAreaSub?.unsubscribe();
  safeAreaSub = null;
  active?.cancel?.();
  active?.unmount?.();
  if (detail) {
    view.scene.remove(detail.group);
    detail.dispose?.();
    detail = null;
  }
  view.scene.remove(feed.group);
  feed.dispose?.();
  view.dispose?.();
  if (typeof dy !== 'undefined') dy.disposePlatform?.({ sceneOnly: false });
}
// 切后台/切页隐藏只暂停不销毁；pagehide 仅在非 bfcache 真正卸载页面时释放 WebGLRenderer。
window.addEventListener('pagehide', (event) => {
  if (event && event.persisted) return;
  dispose();
});
window.addEventListener('pageshow', (event) => {
  if (!event || !event.persisted || disposed) return;
  paused = false;
  last = performance.now();
  refreshHud({ immediate: true });
  scheduleFrame();
});
