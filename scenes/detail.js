// Detail scene (详情页): full 9-machine, 72-collectible tactile 3D strategy arcade.
// Zero popups/dim backdrops/DOM/free-text inputs — machine picker & dex are crisp full-canvas views!
import { themes, toys, rarity, members, TOTAL, SET_SIZE } from '../src/catalog.js';
import { MACHINE_TRAITS } from '../src/claw-core.js';
import { LUCK_MAX } from '../src/rules.js';
import { resolveSafeRegions, centeredBand, isPointInteractive } from '../safe-layout.js';
import {
  fillRound,
  fitText as drawFittedText,
  drawClawIcon,
  drawMagnetIcon,
  drawSweepIcon,
  drawStarIcon,
  drawGridIcon,
  drawChevron,
  drawArrowSolid,
  drawRotateIcon,
  drawResetIcon,
  getPortrait,
} from '../src/hud.js';

const TRAIT_SHORT = {
  lowg: '低重力',
  glide: '滑轨',
  metal: '金属',
};

export function createDetailScene(ctxApp) {
  let subView = 'play'; // 'play' | 'machines' | 'dex'
  let dexMachine = 0;
  let regions = null;
  let activePointers = new Map();
  let movingDirs = new Map(); // pointerId -> dir
  let orbitPid = null;
  let orbitPrev = null;
  let orbitMoved = false;
  let pressedId = '';

  const onPortraitLoad = () => {
    ctxApp.hud.invalidate();
    ctxApp.requestHud();
  };

  function recompute() {
    const { w, h } = ctxApp.hud.getSize();
    regions = resolveSafeRegions({ left: 0, top: 0, right: w, bottom: h }, ctxApp.getSnapshot(), 'detail');
  }

  function mount() {
    subView = 'play';
    dexMachine = ctxApp.core.index ?? 0;
    activePointers.clear();
    movingDirs.clear();
    orbitPid = null;
    ctxApp.core.setDragging(false);
    recompute();
    ctxApp.hud.invalidate();
    // Preload 9 machine covers and current machine's 8 plush portraits so panels open crisply
    themes.forEach((_, i) => getPortrait(toys[members(i)[0]].image, onPortraitLoad));
    members(dexMachine).forEach((id) => getPortrait(toys[id].image, onPortraitLoad));
  }

  function unmount() {
    activePointers.clear();
    movingDirs.clear();
    orbitPid = null;
    ctxApp.core.moving.clear();
    ctxApp.core.setDragging(false);
    pressedId = '';
  }

  function update() {
    // Keep D-pad hold-to-move synced with active touch pointers
    ctxApp.core.moving.clear();
    if (subView === 'play') {
      for (const dir of movingDirs.values()) {
        ctxApp.core.moving.add(dir);
      }
    }
  }

  function hudKey() {
    const st = ctxApp.store.state;
    const lc = st.lastCatch && Date.now() - st.lastCatch.at < 4200 ? `${st.lastCatch.toy.id}:${st.lastCatch.shiny ? 1 : 0}` : '';
    const co = st.callout && Date.now() < st.callout.until ? st.callout.text : '';
    return [
      'detail',
      subView,
      dexMachine,
      ctxApp.core.index ?? 0,
      ctxApp.core.phase,
      st.clawMode,
      st.tools.magnet,
      st.tools.sweep,
      st.misses,
      ctxApp.store.ownedCount(),
      st.statusText,
      st.aimed ? st.aimed.id : '',
      st.aimedStrong ? 1 : 0,
      lc,
      co,
      pressedId,
      Math.round(ctxApp.hud.getSize().w),
      Math.round(ctxApp.hud.getSize().h),
    ].join('|');
  }

  function drawTopBar(ctx, w, font, hitboxes) {
    const s = regions.safe;
    const st = ctxApp.store.state;
    const mIdx = ctxApp.core.index ?? 0;
    const theme = themes[mIdx];
    const trait = MACHINE_TRAITS[mIdx];
    const topY = Math.max(12, s.top + 8);
    const barH = 36;
    const band = centeredBand(topY, topY + barH, regions, ctxApp.getSnapshot(), 'detail');
    const totalW = Math.min(358, Math.max(250, band.width - 6));
    const startX = (w - totalW) / 2;

    // Prev machine button
    fillRound(ctx, startX, topY, 32, barH, 16, 'rgba(255,255,255,0.92)', 'rgba(24,24,27,0.10)', 1);
    drawChevron(ctx, startX + 16, topY + barH / 2, 13, 'left', '#18181B');
    hitboxes.push({ id: 'prev-m', x: startX, y: topY, w: 34, h: barH, action: 'prev-machine' });

    // Right side: Dex pill + Camera reset
    const resetW = 34;
    const dexW = 80;
    const resetX = startX + totalW - resetW;
    const dexX = resetX - 6 - dexW;

    fillRound(ctx, resetX, topY, resetW, barH, 17, 'rgba(255,255,255,0.92)', 'rgba(24,24,27,0.10)', 1);
    drawResetIcon(ctx, resetX + resetW / 2, topY + barH / 2, 16, '#18181B');
    hitboxes.push({ id: 'reset-cam', x: resetX, y: topY, w: resetW, h: barH, action: 'reset-cam' });

    fillRound(ctx, dexX, topY, dexW, barH, 18, subView === 'dex' ? '#FFE14D' : 'rgba(255,255,255,0.92)', 'rgba(24,24,27,0.10)', 1);
    drawGridIcon(ctx, dexX + 17, topY + barH / 2, 14, '#18181B');
    drawFittedText(ctx, `${ctxApp.store.ownedCount()}/${TOTAL}`, dexX + 26 + (dexW - 30) / 2, topY + barH / 2 + 0.5, dexW - 32, 18, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 12,
      minSize: 10,
      color: '#18181B',
      align: 'center',
    });
    hitboxes.push({ id: 'open-dex', x: dexX, y: topY, w: dexW, h: barH, action: 'open-dex' });

    // Center Machine Selector pill
    const midX = startX + 38;
    const midW = Math.max(96, dexX - 6 - midX);
    fillRound(ctx, midX, topY, midW, barH, 18, subView === 'machines' ? '#FFE14D' : 'rgba(255,255,255,0.92)', 'rgba(24,24,27,0.10)', 1);
    const label = trait ? `0${mIdx + 1}·${theme[1]} ${TRAIT_SHORT[trait.id]}` : `0${mIdx + 1} · ${theme[1]}`;
    drawFittedText(ctx, label, midX + (midW - 14) / 2 + 4, topY + barH / 2 + 0.5, midW - 24, 20, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 13,
      minSize: 10,
      color: '#18181B',
      align: 'center',
    });
    drawChevron(ctx, midX + midW - 12, topY + barH / 2, 9, 'right', '#52525B');
    hitboxes.push({ id: 'open-machines', x: midX, y: topY, w: midW, h: barH, action: 'open-machines' });

    // Next machine small button sits inline only when space allows, otherwise swipe/grid handles all 9!
    // (Kept clean to guarantee zero text clipping at 360-390px phone widths.)
    const nextY = topY + barH + 8;
    if (subView === 'play') {
      const showCatch = st.lastCatch && Date.now() - st.lastCatch.at < 4200;
      const showCallout = st.callout && Date.now() < st.callout.until;
      if (showCatch) {
        const c = st.lastCatch;
        const cw = Math.min(268, totalW - 16);
        const cx = (w - cw) / 2;
        fillRound(ctx, cx, nextY, cw, 44, 16, 'rgba(255,248,200,0.96)', '#E6B800', 1.4);
        const img = getPortrait(c.toy.image, onPortraitLoad);
        if (img) ctx.drawImage(img, cx + 8, nextY + 4, 36, 36);
        drawFittedText(ctx, `${c.shiny ? '闪光 ' : ''}${c.toy.zh} · 已存云图鉴`, cx + 48 + (cw - 56) / 2, nextY + 17, cw - 60, 18, {
          fontFamily: font,
          fontWeight: '800',
          maxSize: 13,
          minSize: 10,
          color: '#78350F',
          align: 'center',
        });
        const rInfo = rarity[c.toy.level] || rarity[0];
        drawFittedText(ctx, `${rInfo[0]}${c.first ? ' · 新解锁' : ' · 收藏+1'}${c.setNow ? ' · 集齐本机!' : ''}`, cx + 48 + (cw - 56) / 2, nextY + 33, cw - 60, 14, {
          fontFamily: font,
          fontWeight: '600',
          maxSize: 11,
          minSize: 9,
          color: '#92400E',
          align: 'center',
        });
      } else if (showCallout) {
        const cw = Math.min(260, totalW - 24);
        const cx = (w - cw) / 2;
        fillRound(ctx, cx, nextY, cw, 30, 15, 'rgba(255,237,160,0.95)', '#D9A700', 1);
        drawFittedText(ctx, st.callout.text, w / 2, nextY + 15.5, cw - 20, 18, {
          fontFamily: font,
          fontWeight: '700',
          maxSize: 12,
          minSize: 10,
          color: '#78350F',
          align: 'center',
        });
      } else if (st.aimed && ctxApp.core.phase === 'ready') {
        const aw = 148;
        const ax = (w - aw) / 2;
        fillRound(ctx, ax, nextY, aw, 32, 16, 'rgba(255,255,255,0.88)', st.aimedStrong ? '#E6B800' : 'rgba(24,24,27,0.08)', st.aimedStrong ? 1.5 : 1);
        const img = getPortrait(st.aimed.image, onPortraitLoad);
        if (img) ctx.drawImage(img, ax + 6, nextY + 3, 26, 26);
        drawFittedText(ctx, st.aimed.zh, ax + 34 + (aw - 42) / 2, nextY + 16.5, aw - 44, 18, {
          fontFamily: font,
          fontWeight: '700',
          maxSize: 12.5,
          minSize: 10,
          color: '#18181B',
          align: 'center',
        });
      }
    }
  }

  function drawPlayDeck(ctx, w, h, font, hitboxes) {
    const st = ctxApp.store.state;
    const s = regions.safe;
    const bottomY = Math.min(h - 56, s.bottom - 52);
    const deckH = 182;
    const deckY = bottomY - deckH;
    const band = centeredBand(deckY, bottomY, regions, ctxApp.getSnapshot(), 'detail');
    const deckW = Math.min(362, Math.max(280, band.width - 6));
    const deckX = (w - deckW) / 2;

    fillRound(ctx, deckX, deckY, deckW, deckH, 22, 'rgba(255,255,255,0.93)', 'rgba(24,24,27,0.08)', 1);

    // Row 1: Status text + 6-segment Pity gauge
    const r1Y = deckY + 12;
    drawFittedText(ctx, st.statusText, deckX + 12, r1Y + 9, deckW - 128, 16, {
      fontFamily: font,
      fontWeight: '600',
      maxSize: 11,
      minSize: 9.5,
      color: '#52525B',
      align: 'left',
    });
    const cells = 6;
    const filled = Math.min(cells, st.misses);
    const cellW = 13;
    const cellGap = 3;
    const gaugeX = deckX + deckW - 12 - (cells * cellW + (cells - 1) * cellGap);
    for (let i = 0; i < cells; i++) {
      fillRound(ctx, gaugeX + i * (cellW + cellGap), r1Y + 5, cellW, 7, 3.5, i < filled ? '#F5C518' : '#E4E4E7');
    }

    // Row 2: 3 Claw Mode Pills (Classic / Magnet / Sweep)
    const r2Y = deckY + 34;
    const pillGap = 6;
    const pillW = (deckW - 24 - pillGap * 2) / 3;
    const modes = [
      { id: 'normal', label: '经典', count: null, bg: '#FFE14D', fg: '#18181B' },
      { id: 'magnet', label: '磁吸', count: st.tools.magnet, bg: '#0EA5E9', fg: '#FFFFFF' },
      { id: 'sweep', label: '推拨', count: st.tools.sweep, bg: '#F97316', fg: '#FFFFFF' },
    ];
    modes.forEach((m, i) => {
      const px = deckX + 12 + i * (pillW + pillGap);
      const active = st.clawMode === m.id;
      const disabled = m.count !== null && m.count <= 0;
      fillRound(ctx, px, r2Y, pillW, 28, 14, active ? m.bg : '#F4F5F7', active ? null : 'rgba(24,24,27,0.06)', 1);
      const ic = active ? m.fg : disabled ? '#A1A1AA' : '#52525B';
      if (m.id === 'normal') drawClawIcon(ctx, px + 18, r2Y + 14, 14, ic);
      else if (m.id === 'magnet') drawMagnetIcon(ctx, px + 18, r2Y + 14, 14, ic);
      else drawSweepIcon(ctx, px + 18, r2Y + 14, 14, ic);
      const text = m.count === null ? m.label : `${m.label} ${m.count}`;
      drawFittedText(ctx, text, px + 26 + (pillW - 30) / 2, r2Y + 14.5, pillW - 32, 16, {
        fontFamily: font,
        fontWeight: '700',
        maxSize: 11.5,
        minSize: 9.5,
        color: active ? m.fg : disabled ? '#A1A1AA' : '#3F3F46',
        align: 'center',
      });
      hitboxes.push({ id: `claw-${m.id}`, x: px, y: r2Y, w: pillW, h: 28, action: disabled ? 'noop' : `claw-${m.id}` });
    });

    // Row 3: 3-column Gamepad (D-Pad | Rotate | Grab Button with Luck Ring)
    const padAreaY = deckY + 70;
    const padAreaH = 108;
    const padShellW = Math.min(122, Math.floor(deckW * 0.35));
    const padX = deckX + 12;
    fillRound(ctx, padX, padAreaY, padShellW, padAreaH, 18, '#F4F5F7');

    const btnSz = Math.min(34, Math.floor((padShellW - 14) / 3));
    const cx = padX + padShellW / 2;
    const cy = padAreaY + padAreaH / 2;
    const dirs = [
      { id: 'up', x: cx - btnSz / 2, y: cy - btnSz * 1.48, dir: 'up' },
      { id: 'down', x: cx - btnSz / 2, y: cy + btnSz * 0.48, dir: 'down' },
      { id: 'left', x: cx - btnSz * 1.48, y: cy - btnSz / 2, dir: 'left' },
      { id: 'right', x: cx + btnSz * 0.48, y: cy - btnSz / 2, dir: 'right' },
    ];
    dirs.forEach((d) => {
      const held = [...movingDirs.values()].includes(d.dir);
      fillRound(ctx, d.x, d.y, btnSz, btnSz, 10, held ? '#FFE14D' : '#FFFFFF', 'rgba(24,24,27,0.08)', 1);
      drawArrowSolid(ctx, d.x + btnSz / 2, d.y + btnSz / 2, btnSz * 0.48, d.dir, '#18181B');
      hitboxes.push({ id: `pad-${d.id}`, x: d.x - 4, y: d.y - 4, w: btnSz + 8, h: btnSz + 8, action: `move-${d.dir}` });
    });
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Rotate shell (middle column)
    const rotW = 48;
    const rotX = padX + padShellW + Math.max(8, (deckW - 24 - padShellW - 102 - rotW) / 2);
    fillRound(ctx, rotX, padAreaY + 6, rotW, padAreaH - 12, 16, '#F4F5F7');
    ['ccw', 'cw'].forEach((dir, idx) => {
      const rx = rotX + 7;
      const ry = padAreaY + 13 + idx * 42;
      fillRound(ctx, rx, ry, 34, 34, 10, pressedId === `rot-${dir}` ? '#FFE14D' : '#FFFFFF', 'rgba(24,24,27,0.08)', 1);
      drawRotateIcon(ctx, rx + 17, ry + 17, 19, dir, '#18181B');
      hitboxes.push({ id: `rot-${dir}`, x: rx - 4, y: ry - 4, w: 42, h: 42, action: `rot-${dir}` });
    });

    // Big Circular Grab Button with Luck Ring (right column)
    const gR = 45;
    const gx = deckX + deckW - 12 - gR - 4;
    const gy = padAreaY + padAreaH / 2;
    const isBusy = ctxApp.core.phase !== 'ready';
    const luckRatio = Math.min(1, st.misses / LUCK_MAX);

    // Luck track & active arc
    ctx.strokeStyle = 'rgba(24,24,27,0.09)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(gx, gy, gR + 4, 0, Math.PI * 2);
    ctx.stroke();
    if (luckRatio > 0) {
      ctx.strokeStyle = luckRatio >= 1 ? '#F59E0B' : '#F5C518';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(gx, gy, gR + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * luckRatio);
      ctx.stroke();
    }

    if (!isBusy) {
      ctx.fillStyle = '#D9A700';
      ctx.beginPath();
      ctx.arc(gx, gy + 3, gR - 2, 0, Math.PI * 2);
      ctx.fill();
    }
    const gOff = pressedId === 'grab-btn' ? 2 : 0;
    ctx.fillStyle = isBusy ? '#E4E4E7' : ctxApp.core.perfectReady ? '#FFE875' : '#FFE14D';
    ctx.beginPath();
    ctx.arc(gx, gy + gOff, gR - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isBusy ? 'rgba(24,24,27,0.1)' : '#E0B200';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawClawIcon(ctx, gx, gy + gOff - 14, 20, isBusy ? '#71717A' : '#18181B');
    drawFittedText(ctx, isBusy ? '抓取中' : '放下抓爪', gx, gy + gOff + 13, (gR - 6) * 2, 20, {
      fontFamily: font,
      fontWeight: '800',
      maxSize: 13.5,
      minSize: 11,
      color: isBusy ? '#71717A' : '#18181B',
      align: 'center',
    });
    hitboxes.push({ id: 'grab-btn', x: gx - gR - 4, y: gy - gR - 4, w: (gR + 4) * 2, h: (gR + 4) * 2, action: 'drop' });
  }

  function drawMachinesPanel(ctx, w, h, font, hitboxes) {
    const s = regions.safe;
    const panelTop = Math.max(60, s.top + 54);
    const panelBot = Math.min(h - 20, s.bottom - 10);
    const panelH = Math.max(360, panelBot - panelTop);
    const band = centeredBand(panelTop, panelTop + panelH, regions, ctxApp.getSnapshot(), 'detail');
    const panelW = Math.min(358, Math.max(270, band.width - 8));
    const px = (w - panelW) / 2;

    fillRound(ctx, px, panelTop, panelW, panelH, 22, 'rgba(255,255,255,0.97)', 'rgba(24,24,27,0.10)', 1);
    drawFittedText(ctx, '选择主题机台 · 9台', px + panelW / 2, panelTop + 26, panelW - 40, 24, {
      fontFamily: font,
      fontWeight: '800',
      maxSize: 17,
      minSize: 13,
      color: '#18181B',
      align: 'center',
    });

    const gridTop = panelTop + 50;
    const gridBot = panelTop + panelH - 58;
    const gap = 8;
    const cw = (panelW - 24 - gap * 2) / 3;
    const ch = Math.max(76, (gridBot - gridTop - gap * 2) / 3);
    const cur = ctxApp.core.index ?? 0;

    themes.forEach((th, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = px + 12 + col * (cw + gap);
      const y = gridTop + row * (ch + gap);
      const isCur = i === cur;
      const firstToy = toys[members(i)[0]];
      const got = ctxApp.store.setCount(i);
      fillRound(ctx, x, y, cw, ch, 14, isCur ? '#FFF8CC' : '#F4F5F7', isCur ? '#E6B800' : 'rgba(24,24,27,0.06)', isCur ? 1.8 : 1);
      const img = getPortrait(firstToy.image, onPortraitLoad);
      const imgSz = Math.min(72, cw - 16, ch - 40);
      if (img) ctx.drawImage(img, x + (cw - imgSz) / 2, y + Math.max(8, (ch - 34 - imgSz) / 2), imgSz, imgSz);
      drawFittedText(ctx, th[1], x + cw / 2, y + ch - 21, cw - 8, 16, {
        fontFamily: font,
        fontWeight: '700',
        maxSize: 11.5,
        minSize: 9.5,
        color: '#18181B',
        align: 'center',
      });
      const tr = MACHINE_TRAITS[i];
      drawFittedText(ctx, tr ? `${got}/${SET_SIZE}·${TRAIT_SHORT[tr.id]}` : `${got}/${SET_SIZE}`, x + cw / 2, y + ch - 9, cw - 6, 13, {
        fontFamily: font,
        fontWeight: '600',
        maxSize: 10,
        minSize: 8.5,
        color: tr ? '#0369A1' : '#71717A',
        align: 'center',
      });
      hitboxes.push({ id: `pick-m-${i}`, x, y, w: cw, h: ch, action: `pick-m-${i}` });
    });

    const closeW = 160;
    const closeH = 38;
    const closeX = (w - closeW) / 2;
    const closeY = panelTop + panelH - 48;
    fillRound(ctx, closeX, closeY, closeW, closeH, 19, '#18181B');
    drawFittedText(ctx, '返回机台', w / 2, closeY + closeH / 2 + 0.5, closeW - 24, 18, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 13.5,
      minSize: 11,
      color: '#FFFFFF',
      align: 'center',
    });
    hitboxes.push({ id: 'close-sub', x: closeX, y: closeY, w: closeW, h: closeH, action: 'close-sub' });
  }

  function drawDexPanel(ctx, w, h, font, hitboxes) {
    const s = regions.safe;
    const panelTop = Math.max(60, s.top + 54);
    const panelBot = Math.min(h - 20, s.bottom - 10);
    const panelH = Math.max(380, panelBot - panelTop);
    const band = centeredBand(panelTop, panelTop + panelH, regions, ctxApp.getSnapshot(), 'detail');
    const panelW = Math.min(358, Math.max(270, band.width - 8));
    const px = (w - panelW) / 2;
    const st = ctxApp.store.state;

    fillRound(ctx, px, panelTop, panelW, panelH, 22, 'rgba(255,255,255,0.97)', 'rgba(24,24,27,0.10)', 1);
    drawFittedText(ctx, `图鉴收藏 · ${ctxApp.store.ownedCount()} / ${TOTAL}`, px + panelW / 2, panelTop + 24, panelW - 36, 24, {
      fontFamily: font,
      fontWeight: '800',
      maxSize: 16.5,
      minSize: 13,
      color: '#18181B',
      align: 'center',
    });

    // Machine tabs 01..09
    const tabY = panelTop + 44;
    const tabGap = 4;
    const tabW = (panelW - 24 - tabGap * 8) / 9;
    for (let i = 0; i < themes.length; i++) {
      const tx = px + 12 + i * (tabW + tabGap);
      const act = i === dexMachine;
      fillRound(ctx, tx, tabY, tabW, 26, 9, act ? '#FFE14D' : '#F4F5F7', act ? '#E0B200' : null, 1);
      drawFittedText(ctx, `0${i + 1}`, tx + tabW / 2, tabY + 13.5, tabW - 2, 14, {
        fontFamily: font,
        fontWeight: '700',
        maxSize: 11,
        minSize: 9,
        color: act ? '#18181B' : '#52525B',
        align: 'center',
      });
      hitboxes.push({ id: `dex-tab-${i}`, x: tx, y: tabY, w: tabW, h: 28, action: `dex-tab-${i}` });
    }

    drawFittedText(ctx, `${themes[dexMachine][1]} · ${ctxApp.store.setCount(dexMachine)}/${SET_SIZE}`, px + panelW / 2, tabY + 41, panelW - 32, 18, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 13,
      minSize: 11,
      color: '#3F3F46',
      align: 'center',
    });

    // 2x4 grid of the 8 residents in this machine
    const gridTop = tabY + 56;
    const gridBot = panelTop + panelH - 58;
    const cols = 2;
    const rows = 4;
    const gap = 8;
    const cw = (panelW - 24 - gap) / cols;
    const ch = Math.max(54, (gridBot - gridTop - gap * (rows - 1)) / rows);
    const ids = members(dexMachine);

    ids.forEach((id, idx) => {
      const d = toys[id];
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = px + 12 + col * (cw + gap);
      const y = gridTop + row * (ch + gap);
      const owned = st.owned[id] || 0;
      const shiny = st.shiny[id] || 0;
      fillRound(ctx, x, y, cw, ch, 14, owned ? '#FFFBE6' : '#F4F5F7', owned ? '#E6B800' : 'rgba(24,24,27,0.06)', owned ? 1.2 : 1);
      const img = getPortrait(d.image, onPortraitLoad);
      const isz = Math.min(44, ch - 10);
      if (img) {
        ctx.save();
        if (!owned) ctx.globalAlpha = 0.34;
        ctx.drawImage(img, x + 8, y + (ch - isz) / 2, isz, isz);
        ctx.restore();
      }
      if (shiny > 0) drawStarIcon(ctx, x + 16, y + 14, 6, '#F59E0B');
      const tx = x + isz + 14 + (cw - isz - 20) / 2;
      drawFittedText(ctx, d.zh, tx, y + ch / 2 - 7, cw - isz - 20, 17, {
        fontFamily: font,
        fontWeight: '700',
        maxSize: 12.5,
        minSize: 10,
        color: owned ? '#18181B' : '#71717A',
        align: 'center',
      });
      const rInfo = rarity[d.level] || rarity[0];
      drawFittedText(ctx, owned ? `${rInfo[0]} · ×${owned}` : `${rInfo[0]} · 未抓`, tx, y + ch / 2 + 10, cw - isz - 20, 14, {
        fontFamily: font,
        fontWeight: '600',
        maxSize: 10.5,
        minSize: 9,
        color: owned ? '#92400E' : '#A1A1AA',
        align: 'center',
      });
    });

    const closeW = 160;
    const closeH = 38;
    const closeX = (w - closeW) / 2;
    const closeY = panelTop + panelH - 48;
    fillRound(ctx, closeX, closeY, closeW, closeH, 19, '#18181B');
    drawFittedText(ctx, '返回机台', w / 2, closeY + closeH / 2 + 0.5, closeW - 24, 18, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 13.5,
      minSize: 11,
      color: '#FFFFFF',
      align: 'center',
    });
    hitboxes.push({ id: 'close-sub', x: closeX, y: closeY, w: closeW, h: closeH, action: 'close-sub' });
  }

  function drawHud(ctx, { w, h, font, hitboxes }) {
    if (!regions) recompute();
    drawTopBar(ctx, w, font, hitboxes);
    if (subView === 'machines') {
      drawMachinesPanel(ctx, w, h, font, hitboxes);
    } else if (subView === 'dex') {
      drawDexPanel(ctx, w, h, font, hitboxes);
    } else {
      drawPlayDeck(ctx, w, h, font, hitboxes);
    }
  }

  function handleAction(action) {
    const st = ctxApp.store.state;
    if (action === 'open-machines') {
      subView = subView === 'machines' ? 'play' : 'machines';
      ctxApp.audio.playSfx('tick');
    } else if (action === 'open-dex') {
      dexMachine = ctxApp.core.index ?? 0;
      subView = subView === 'dex' ? 'play' : 'dex';
      ctxApp.audio.playSfx('tick');
    } else if (action === 'close-sub') {
      subView = 'play';
      ctxApp.audio.playSfx('tick');
    } else if (action === 'prev-machine') {
      ctxApp.switchMachine(((ctxApp.core.index ?? 0) - 1 + themes.length) % themes.length);
    } else if (action === 'reset-cam') {
      ctxApp.core.resetView();
      ctxApp.audio.playSfx('tick');
    } else if (action.startsWith('pick-m-')) {
      const idx = Number(action.slice(7));
      ctxApp.switchMachine(idx);
      subView = 'play';
    } else if (action.startsWith('dex-tab-')) {
      dexMachine = Number(action.slice(8));
      ctxApp.audio.playSfx('tick');
    } else if (action === 'claw-normal' || action === 'claw-magnet' || action === 'claw-sweep') {
      if (ctxApp.core.phase === 'ready') {
        st.clawMode = action.slice(5);
        ctxApp.core.setClawMode(st.clawMode);
        ctxApp.audio.playSfx('tick');
      }
    } else if (action === 'rot-ccw') {
      ctxApp.core.rotate(-1);
    } else if (action === 'rot-cw') {
      ctxApp.core.rotate(1);
    } else if (action === 'drop') {
      ctxApp.doDrop();
    }
    ctxApp.requestHud();
  }

  function onPointer(type, uv, e) {
    if (!uv) return null;
    const pid = e?.pointerId ?? 0;
    const { w, h } = ctxApp.hud.getSize();
    const px = uv.x * w;
    const py = uv.y * h;

    if (type === 'pointerdown') {
      const hit = ctxApp.hud.hitTestUV(uv);
      if (hit) {
        pressedId = hit.id;
        if (hit.action.startsWith('move-')) {
          const dir = hit.action.slice(5);
          movingDirs.set(pid, dir);
          ctxApp.core.nudge(dir, 0.085);
          ctxApp.audio.playSfx('tick');
          ctxApp.requestHud();
          return hit.action;
        }
        activePointers.set(pid, { kind: 'btn', action: hit.action, id: hit.id });
        ctxApp.requestHud();
        return hit.action;
      }
      // Stage 3D orbit / tap-to-aim (respecting right 44pt back-swipe edge!)
      if (subView === 'play') {
        if (!regions) recompute();
        if (isPointInteractive({ x: px, y: py }, regions, ctxApp.getSnapshot(), 'detail')) {
          orbitPid = pid;
          orbitPrev = [px, py];
          orbitMoved = false;
          ctxApp.core.setDragging(true);
        }
      }
      return null;
    }

    if (type === 'pointermove') {
      if (pid === orbitPid && orbitPrev) {
        const dx = px - orbitPrev[0];
        const dy = py - orbitPrev[1];
        if (Math.hypot(dx, dy) > 4) orbitMoved = true;
        ctxApp.core.orbitBy(dx, dy);
        orbitPrev = [px, py];
      }
      return null;
    }

    if (type === 'pointerup' || type === 'pointercancel') {
      if (movingDirs.has(pid)) {
        movingDirs.delete(pid);
        pressedId = '';
        ctxApp.requestHud();
        return null;
      }
      const btn = activePointers.get(pid);
      if (btn) {
        activePointers.delete(pid);
        pressedId = '';
        if (type === 'pointerup') {
          const hit = ctxApp.hud.hitTestUV(uv);
          if (hit && hit.id === btn.id) handleAction(btn.action);
          else ctxApp.requestHud();
        } else {
          ctxApp.requestHud();
        }
        return btn.action;
      }
      if (pid === orbitPid) {
        if (type === 'pointerup' && !orbitMoved && subView === 'play') {
          ctxApp.core.pointAimUV(uv);
          ctxApp.requestHud();
        }
        orbitPid = null;
        orbitPrev = null;
        orbitMoved = false;
        ctxApp.core.setDragging(false);
      }
      return null;
    }
    return null;
  }

  return {
    name: 'detail',
    mount,
    unmount,
    recompute,
    hudKey,
    drawHud,
    onPointer,
    update,
  };
}
