// Feed scene (推荐沉浸流): single-tap ONLY, zero drag/long-press/double-tap/popups/toasts.
import { themes, TOTAL } from '../src/catalog.js';
import { MACHINE_TRAITS } from '../src/claw-core.js';
import { resolveSafeRegions, centeredBand, isPointInteractive } from '../safe-layout.js';
import { fillRound, drawClawIcon, drawStarIcon, drawGridIcon, drawChevron, getPortrait, fitText as drawFittedText } from '../src/hud.js';

const TRAIT_SHORT = {
  lowg: '低重力',
  glide: '顺滑滑轨',
  metal: '金属台',
};

export function createFeedScene(ctxApp) {
  let pressedId = '';
  let pressTimer = null;
  let regions = null;
  let press = null;
  let lastPointerTapAt = 0;

  const TAP_SLOP = 18;
  const TAP_TIME = 1200;

  function recompute() {
    const { w, h } = ctxApp.hud.getSize();
    regions = resolveSafeRegions({ left: 0, top: 0, right: w, bottom: h }, ctxApp.getSnapshot(), 'feed');
  }

  function mount() {
    ctxApp.core.resetView();
    ctxApp.core.setDragging(false);
    ctxApp.core.setClawMode('normal');
    press = null;
    recompute();
    ctxApp.hud.invalidate();
  }

  function unmount() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    pressedId = '';
    press = null;
  }

  function flashButton(id) {
    pressedId = id;
    ctxApp.requestHud();
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressTimer = null;
      pressedId = '';
      ctxApp.requestHud();
    }, 150);
  }

  function hudKey() {
    const st = ctxApp.store.state;
    const lc = st.lastCatch && Date.now() - st.lastCatch.at < 4500 ? st.lastCatch.toy.id : '';
    const co = st.callout && Date.now() < st.callout.until ? st.callout.text : '';
    const aimed = st.aimed ? st.aimed.id : '';
    return [
      'feed',
      ctxApp.core.index ?? 0,
      ctxApp.core.phase,
      ctxApp.store.ownedCount(),
      st.statusText,
      st.aimedStrong ? 1 : 0,
      aimed,
      lc,
      co,
      pressedId,
      Math.round(ctxApp.hud.getSize().w),
      Math.round(ctxApp.hud.getSize().h),
    ].join('|');
  }

  function drawHud(ctx, { w, h, font, hitboxes }) {
    if (!regions) recompute();
    const st = ctxApp.store.state;
    const mIdx = ctxApp.core.index ?? 0;
    const theme = themes[mIdx];
    const trait = MACHINE_TRAITS[mIdx];
    const owned = ctxApp.store.ownedCount();
    const s = regions.safe;

    // 1. Top centered header bar (machine title + collection pill)
    const topY = Math.max(12, s.top);
    const barH = 38;
    const topBand = centeredBand(topY, topY + barH, regions, ctxApp.getSnapshot(), 'feed');
    const barW = Math.min(310, Math.max(210, topBand.width - 6));
    const barX = (w - barW) / 2;

    fillRound(ctx, barX, topY, barW, barH, barH / 2, 'rgba(255,255,255,0.92)', 'rgba(24,24,27,0.10)', 1);
    // Sunshine logo dot
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.arc(barX + 19, topY + barH / 2, 12, 0, Math.PI * 2);
    ctx.fill();
    drawClawIcon(ctx, barX + 19, topY + barH / 2, 15, '#18181B');

    const titleText = `0${mIdx + 1} · ${theme[1]}`;
    ctx.textBaseline = 'middle';
    drawFittedText(ctx, titleText, barX + 38 + (barW - 122) / 2, topY + barH / 2 + 0.5, barW - 126, 22, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 15,
      minSize: 11,
      color: '#18181B',
      align: 'center',
    });

    // Dex count badge inside header right
    const badgeW = 76;
    const badgeX = barX + barW - badgeW - 6;
    fillRound(ctx, badgeX, topY + 6, badgeW, 26, 13, '#F4F5F7');
    drawStarIcon(ctx, badgeX + 13, topY + barH / 2, 5.5, '#D97706');
    drawFittedText(ctx, `${owned}/${TOTAL}`, badgeX + 22 + (badgeW - 26) / 2, topY + barH / 2 + 0.5, badgeW - 28, 18, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 12,
      minSize: 10,
      color: '#18181B',
      align: 'center',
    });

    // 2. Inline status / catch feedback pill directly under top bar (ZERO popup / modal!)
    const pillY = topY + barH + 8;
    const pillH = 30;
    const showCatch = st.lastCatch && Date.now() - st.lastCatch.at < 4500;
    const showCallout = st.callout && Date.now() < st.callout.until;
    let infoText = st.statusText;
    let pillBg = 'rgba(255,255,255,0.88)';
    let pillBorder = 'rgba(24,24,27,0.08)';
    let pillColor = '#3F3F46';

    if (showCatch) {
      const c = st.lastCatch;
      infoText = `${c.shiny ? '闪光 ' : ''}抓到 ${c.toy.zh}！已存云图鉴`;
      pillBg = 'rgba(255,244,180,0.96)';
      pillBorder = 'rgba(217,119,6,0.55)';
      pillColor = '#78350F';
    } else if (showCallout) {
      infoText = st.callout.text;
      pillBg = 'rgba(255,237,160,0.95)';
      pillBorder = 'rgba(217,119,6,0.45)';
      pillColor = '#78350F';
    } else if (trait && ctxApp.core.phase === 'ready') {
      infoText = `${TRAIT_SHORT[trait.id]}台 · 点任意娃娃直接抓`;
    }

    const pillBand = centeredBand(pillY, pillY + pillH, regions, ctxApp.getSnapshot(), 'feed');
    const pillW = Math.min(280, Math.max(180, pillBand.width - 10));
    const pillX = (w - pillW) / 2;
    fillRound(ctx, pillX, pillY, pillW, pillH, 15, pillBg, pillBorder, 1);

    if (showCatch) {
      const pImg = getPortrait(st.lastCatch.toy.image, () => {
        ctxApp.hud.invalidate();
        ctxApp.requestHud();
      });
      if (pImg) ctx.drawImage(pImg, pillX + 6, pillY + 3, 24, 24);
      drawFittedText(ctx, infoText, pillX + 34 + (pillW - 42) / 2, pillY + pillH / 2 + 0.5, pillW - 46, 20, {
        fontFamily: font,
        fontWeight: '700',
        maxSize: 12.5,
        minSize: 10,
        color: pillColor,
        align: 'center',
      });
    } else {
      drawFittedText(ctx, infoText, w / 2, pillY + pillH / 2 + 0.5, pillW - 22, 20, {
        fontFamily: font,
        fontWeight: '600',
        maxSize: 12,
        minSize: 10,
        color: pillColor,
        align: 'center',
      });
    }

    // 3. Bottom centered controls inside safe area (clear hierarchy: Primary Tap + Distinct Self-Drawn Detail Entry)
    const bottomLimit = Math.min(h - 24, s.bottom - 10);
    const entryH = 48; // >= 88px at 720w design coord
    const dropH = 54;
    const gap = 12;

    const entryY = bottomLimit - entryH;
    const dropY = entryY - gap - dropH;

    const dropBand = centeredBand(dropY, dropY + dropH, regions, ctxApp.getSnapshot(), 'feed');
    const btnW = Math.min(248, Math.max(176, dropBand.width - 14));
    const dropX = (w - btnW) / 2;
    const isBusy = ctxApp.core.phase !== 'ready';
    const dropPress = pressedId === 'feed-drop' ? 2 : 0;

    // Primary Feed tap button (Sunshine Yellow Pop Mart style)
    if (!isBusy) {
      fillRound(ctx, dropX, dropY + 4, btnW, dropH, dropH / 2, '#D9A700');
    }
    fillRound(
      ctx,
      dropX,
      dropY + dropPress,
      btnW,
      dropH,
      dropH / 2,
      isBusy ? '#E4E4E7' : ctxApp.core.perfectReady ? '#FFE875' : '#FFE14D',
      isBusy ? 'rgba(24,24,27,0.10)' : '#E0B200',
      1.5
    );
    drawClawIcon(ctx, dropX + btnW * 0.25, dropY + dropPress + dropH / 2, 22, isBusy ? '#71717A' : '#18181B');
    const dropLabel = isBusy ? '抓取中...' : '下爪试抓';
    drawFittedText(ctx, dropLabel, w / 2 + 12, dropY + dropPress + dropH / 2 + 0.5, btnW - 64, 28, {
      fontFamily: font,
      fontWeight: '800',
      maxSize: 18,
      minSize: 14,
      color: isBusy ? '#71717A' : '#18181B',
      align: 'center',
    });
    hitboxes.push({ id: 'feed-drop', x: dropX, y: dropY, w: btnW, h: dropH, action: 'drop' });

    // Distinct self-drawn Detail entry button (Charcoal + Champagne Gold border — clear visual separation from primary action!)
    const entryBand = centeredBand(entryY, entryY + entryH, regions, ctxApp.getSnapshot(), 'feed');
    const entryW = Math.min(260, Math.max(186, entryBand.width - 10));
    const entryX = (w - entryW) / 2;
    const entryPress = pressedId === 'feed-detail' ? 2 : 0;

    fillRound(
      ctx,
      entryX,
      entryY + entryPress,
      entryW,
      entryH,
      entryH / 2,
      'rgba(24,21,19,0.92)',
      '#E6C26E',
      1.6
    );
    drawGridIcon(ctx, entryX + 26, entryY + entryPress + entryH / 2, 18, '#FFE17D');
    drawFittedText(ctx, '进入完整娃娃店 · 9台72款', w / 2 + 2, entryY + entryPress + entryH / 2 + 0.5, entryW - 68, 22, {
      fontFamily: font,
      fontWeight: '700',
      maxSize: 14,
      minSize: 11,
      color: '#FFF7E0',
      align: 'center',
    });
    drawChevron(ctx, entryX + entryW - 22, entryY + entryPress + entryH / 2, 14, 'right', '#E6C26E');
    hitboxes.push({ id: 'feed-detail', x: entryX, y: entryY, w: entryW, h: entryH, action: 'enter-detail' });
  }

  // Feed ONLY allows independent single tap (pointerdown/move/up guard + deduped click fallback; zero drag/long-press/double-tap)
  function activateTapAt(uv) {
    const hit = ctxApp.hud.hitTestUV(uv);
    if (hit) {
      flashButton(hit.id);
      if (hit.action === 'enter-detail') {
        ctxApp.audio.playSfx('tick');
        return 'enter-detail';
      }
      if (hit.action === 'drop') {
        ctxApp.doDrop();
        return 'drop';
      }
    }

    // Single tap directly on a 3D plush or Shock Orb aims & drops immediately!
    if (!regions) recompute();
    const { w, h } = ctxApp.hud.getSize();
    const pt = { x: uv.x * w, y: uv.y * h };
    if (isPointInteractive(pt, regions, ctxApp.getSnapshot(), 'feed')) {
      if (ctxApp.core.phase === 'ready') {
        const hitToy = ctxApp.core.pointAimUV(uv);
        if (hitToy) {
          ctxApp.doDrop();
          return 'tap-plush';
        }
      }
    }
    return null;
  }

  function onPointer(type, uv, e) {
    if (!uv) return null;
    const { w, h } = ctxApp.hud.getSize();
    const px = Number.isFinite(e?.clientX) ? e.clientX : uv.x * w;
    const py = Number.isFinite(e?.clientY) ? e.clientY : uv.y * h;
    const now = Date.now();
    const pid = e?.pointerId ?? 0;

    if (type === 'pointerdown') {
      if (!press || now - press.time > TAP_TIME) {
        const hit = ctxApp.hud.hitTestUV(uv);
        press = { id: pid, x: px, y: py, time: now, moved: false };
        if (hit) {
          pressedId = hit.id;
          ctxApp.requestHud();
        }
      }
      return null;
    }

    if (type === 'pointermove') {
      if (press && pid === press.id && !press.moved) {
        if (Math.hypot(px - press.x, py - press.y) > TAP_SLOP) {
          press.moved = true;
          if (pressedId) {
            pressedId = '';
            ctxApp.requestHud();
          }
        }
      }
      return null;
    }

    if (type === 'pointercancel') {
      if (press && pid === press.id) {
        press = null;
        if (pressedId) {
          pressedId = '';
          ctxApp.requestHud();
        }
      }
      return null;
    }

    if (type === 'pointerup') {
      if (!press || pid !== press.id) return null;
      const validTap = !press.moved && now - press.time <= TAP_TIME;
      press = null;
      if (pressedId) {
        pressedId = '';
        ctxApp.requestHud();
      }
      if (!validTap) return null;
      lastPointerTapAt = now;
      return activateTapAt(uv);
    }

    if (type === 'click') {
      if (now - lastPointerTapAt <= 150) return null;
      return activateTapAt(uv);
    }

    return null;
  }

  return {
    name: 'feed',
    mount,
    unmount,
    recompute,
    hudKey,
    drawHud,
    onPointer,
    update: () => {},
  };
}
