// Shared game progress & dy Cloud Archive (zero localStorage; 3.2s debounce; safe merge).
import { SET_SIZE, TOTAL, themes, members, machineOf } from './catalog.js';
import { setProgress, completeSet, LUCK_MAX } from './rules.js';

const SAVE_DELAY_MS = 3200;

export function createState(onChange) {
  const state = {
    owned: Object.create(null),
    shiny: Object.create(null),
    sets: [],
    machine: 0,
    misses: 0,
    plays: 0,
    combo: 0,
    best: 0,
    tools: { magnet: 3, sweep: 3 },
    clawMode: 'normal',
    lastCatch: null,
    callout: null,
    statusText: '点任意娃娃直接抓 · 闪金光更稳',
    statusKind: 'ready',
    aimed: null,
    aimedStrong: false,
    aimedShiny: false,
  };

  let archiveLoadedOk = false;
  let archiveDirty = false;
  let saveTimer = null;
  let lastSavedAt = 0;

  function ownedCount() {
    let n = 0;
    for (let i = 0; i < TOTAL; i++) if (state.owned[i] > 0) n++;
    return n;
  }

  function snapshot() {
    const owned = {};
    const shiny = {};
    for (let i = 0; i < TOTAL; i++) {
      if (state.owned[i] > 0) owned[i] = Math.min(999999, state.owned[i] | 0);
      if (state.shiny[i] > 0) shiny[i] = Math.min(999999, state.shiny[i] | 0);
    }
    return {
      v: 1,
      owned,
      shiny,
      sets: [...new Set(state.sets.filter((m) => Number.isInteger(m) && m >= 0 && m < themes.length))].sort((a, b) => a - b),
      machine: Math.max(0, Math.min(themes.length - 1, state.machine | 0)),
      misses: Math.max(0, Math.min(99, state.misses | 0)),
      plays: Math.max(0, Math.min(999999, state.plays | 0)),
      best: Math.max(0, Math.min(999999, state.best | 0)),
      tools: {
        magnet: Math.max(0, Math.min(9, state.tools.magnet | 0)),
        sweep: Math.max(0, Math.min(9, state.tools.sweep | 0)),
      },
    };
  }

  function mergeLoaded(raw) {
    if (!raw || typeof raw !== 'object') return;
    if (raw.owned && typeof raw.owned === 'object') {
      for (let i = 0; i < TOTAL; i++) {
        const val = Number(raw.owned[i]);
        if (Number.isFinite(val) && val > 0) {
          state.owned[i] = Math.min(999999, Math.max(state.owned[i] || 0, Math.floor(val)));
        }
      }
    }
    if (raw.shiny && typeof raw.shiny === 'object') {
      for (let i = 0; i < TOTAL; i++) {
        const val = Number(raw.shiny[i]);
        if (Number.isFinite(val) && val > 0) {
          state.shiny[i] = Math.min(999999, Math.max(state.shiny[i] || 0, Math.floor(val)));
        }
      }
    }
    if (Array.isArray(raw.sets)) {
      const merged = new Set(state.sets);
      for (const m of raw.sets) {
        if (Number.isInteger(m) && m >= 0 && m < themes.length) merged.add(m);
      }
      state.sets = [...merged].sort((a, b) => a - b);
    }
    // Keep machine the player already switched to if they started playing before load finished
    if (state.plays === 0 && Number.isInteger(raw.machine) && raw.machine >= 0 && raw.machine < themes.length) {
      state.machine = raw.machine;
    }
    state.best = Math.max(state.best, Math.max(0, Math.floor(Number(raw.best) || 0)));
    if (state.plays === 0) {
      state.plays = Math.max(0, Math.floor(Number(raw.plays) || 0));
      state.misses = Math.max(0, Math.min(99, Math.floor(Number(raw.misses) || 0)));
      if (raw.tools && typeof raw.tools === 'object') {
        if (Number.isFinite(Number(raw.tools.magnet))) state.tools.magnet = Math.max(0, Math.min(9, Math.floor(Number(raw.tools.magnet))));
        if (Number.isFinite(Number(raw.tools.sweep))) state.tools.sweep = Math.max(0, Math.min(9, Math.floor(Number(raw.tools.sweep))));
      }
    }
  }

  async function initArchive() {
    if (typeof dy === 'undefined' || typeof dy.loadArchive !== 'function') return false;
    try {
      const res = await dy.loadArchive();
      if (!res || !res.ok) return false;
      archiveLoadedOk = true;
      if (res.exist && typeof res.archive === 'string' && res.archive) {
        try {
          mergeLoaded(JSON.parse(res.archive));
        } catch (err) {
          console.warn('[archive] 云档解析失败，保留当前会话进度', err);
        }
      }
      onChange?.('archive');
      if (archiveDirty) scheduleSave();
      return true;
    } catch (err) {
      console.warn('[archive] 云档读取异常', err);
      return false;
    }
  }

  async function flushSave() {
    if (!archiveLoadedOk || !archiveDirty) return;
    if (typeof dy === 'undefined' || typeof dy.saveArchive !== 'function') return;
    archiveDirty = false;
    lastSavedAt = Date.now();
    try {
      const res = await dy.saveArchive(JSON.stringify(snapshot()));
      if (!res || !res.ok) {
        archiveDirty = true;
        console.warn('[archive] 云档保存失败', res?.code, res?.logid);
      }
    } catch (err) {
      archiveDirty = true;
      console.warn('[archive] 云档保存异常', err);
    }
  }

  function scheduleSave() {
    archiveDirty = true;
    if (!archiveLoadedOk || saveTimer !== null) return;
    const elapsed = Date.now() - lastSavedAt;
    const wait = Math.max(SAVE_DELAY_MS, SAVE_DELAY_MS - elapsed);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushSave();
    }, wait);
  }

  function recordCatch(toy, shiny = false) {
    const first = !(state.owned[toy.id] > 0);
    state.owned[toy.id] = Math.min(999999, (state.owned[toy.id] || 0) + 1);
    if (shiny) state.shiny[toy.id] = Math.min(999999, (state.shiny[toy.id] || 0) + 1);
    const setM = machineOf(toy.id);
    const fakeSave = { owned: state.owned, sets: state.sets, coins: 0 };
    const setNow = completeSet(fakeSave, setM);
    state.misses = 0;
    state.combo += 1;
    state.best = Math.max(state.best, state.combo);
    state.tools.magnet = Math.min(9, state.tools.magnet + 1);
    state.tools.sweep = Math.min(9, state.tools.sweep + 1);
    state.lastCatch = { toy, first, shiny: !!shiny, setNow, at: Date.now() };
    scheduleSave();
    return { first, setNow };
  }

  function recordMiss() {
    state.combo = 0;
    state.misses = Math.min(99, state.misses + 1);
    scheduleSave();
    return Math.min(LUCK_MAX, state.misses);
  }

  function recordOrb() {
    state.tools.magnet = Math.min(9, state.tools.magnet + 1);
    state.tools.sweep = Math.min(9, state.tools.sweep + 1);
    scheduleSave();
  }

  function dispose() {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  return {
    state,
    ownedCount,
    setCount: (m) => setProgress(state.owned, m),
    machineMembers: (m) => members(m),
    initArchive,
    scheduleSave,
    flushSave,
    recordCatch,
    recordMiss,
    recordOrb,
    dispose,
  };
}
