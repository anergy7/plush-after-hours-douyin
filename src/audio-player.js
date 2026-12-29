// Pooled 44.1 kHz MP3 audio player for Douyin Xiaozhan (zero runtime synthesis, zero unpooled new Audio()).
const SFX_NAMES = [
  'tick', 'rotate', 'coin', 'perfect', 'lower', 'touch',
  'close', 'grabbed', 'lift', 'carry', 'release', 'slip',
  'thud', 'miss', 'win', 'orb',
];

const SFX_VOL = {
  tick: 0.55,
  rotate: 0.55,
  coin: 0.72,
  perfect: 0.75,
  lower: 0.58,
  touch: 0.72,
  close: 0.65,
  grabbed: 0.72,
  lift: 0.52,
  carry: 0.45,
  release: 0.60,
  slip: 0.70,
  thud: 0.62,
  miss: 0.68,
  win: 0.82,
  orb: 0.85,
};

const POOL_SIZE = 2;
const pools = Object.create(null);
const cursors = Object.create(null);
let bgm = null;
let muted = false;
let initialized = false;
let wasPlayingBgm = false;

function initPools() {
  if (initialized) return;
  initialized = true;
  if (typeof Audio !== 'function') return;
  for (const name of SFX_NAMES) {
    const arr = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      try {
        const a = new Audio(`./assets/audio/${name}.mp3`);
        a.volume = SFX_VOL[name] ?? 0.65;
        arr.push(a);
      } catch {}
    }
    pools[name] = arr;
    cursors[name] = 0;
  }
  try {
    bgm = new Audio('./assets/audio/bgm.mp3');
    bgm.loop = true;
    bgm.volume = 0.28;
  } catch {
    bgm = null;
  }
}

export function playSfx(name) {
  initPools();
  if (muted) return;
  const arr = pools[name];
  if (!arr || !arr.length) return;
  const idx = cursors[name] % arr.length;
  cursors[name] = (idx + 1) % arr.length;
  const a = arr[idx];
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {}
}

export function startBgm() {
  initPools();
  wasPlayingBgm = true;
  if (muted || !bgm) return;
  try {
    bgm.volume = 0.28;
    const p = bgm.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {}
}

export function pauseAll() {
  if (bgm) {
    try { bgm.pause(); } catch {}
  }
  for (const name of SFX_NAMES) {
    const arr = pools[name];
    if (!arr) continue;
    for (const a of arr) {
      try { a.pause(); } catch {}
    }
  }
}

export function resumeAll() {
  if (wasPlayingBgm && !muted) startBgm();
}

export function setMuted(on) {
  muted = !!on;
  if (muted) pauseAll();
  else if (wasPlayingBgm) startBgm();
}

export function isMuted() {
  return muted;
}

export function disposeAudio() {
  pauseAll();
  bgm = null;
  for (const name of SFX_NAMES) {
    pools[name] = [];
  }
  initialized = false;
}
