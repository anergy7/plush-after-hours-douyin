import { Group } from 'three';
import { makeOrb, makeRing } from '../stage.js';

function freezeStatic(root) {
  if (typeof dy !== 'undefined' && typeof dy?.platform?.freezeStaticHierarchy === 'function') {
    dy.platform.freezeStaticHierarchy(root);
    return;
  }
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj.userData && obj.userData.dynamic) return;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });
}

function disposeGroup(root) {
  if (typeof dy !== 'undefined' && typeof dy?.platform?.disposeHierarchy === 'function') {
    dy.platform.disposeHierarchy(root);
    return;
  }
  root.traverse((obj) => {
    obj.geometry?.dispose?.();
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (!mat) continue;
      for (const key of ['map', 'alphaMap', 'aoMap', 'bumpMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap']) {
        mat[key]?.dispose?.();
      }
      mat.dispose?.();
    }
  });
}

export function createFeed(state, refreshHud) {
  const group = new Group();
  const orb = makeOrb('#6685fa');
  const outer = makeRing(2.39, 0.017, '#8ca6e3', 0.62);
  const middle = makeRing(1.88, 0.012, '#4568c8', 0.28);
  const inner = makeRing(1.26, 0.015, '#4568c8', 0.30);
  outer.scale.y = 0.80;
  middle.scale.y = 0.77;
  inner.scale.y = 0.77;
  group.add(outer, middle, inner, orb);
  // 外环与中环全程静止，冻结矩阵省每帧更新；内环、主光球与卫星每帧动态缩放/公转，保留 matrixAutoUpdate。
  freezeStatic(outer);
  freezeStatic(middle);

  const [core, orbit] = orb.children;
  if (core?.material?.emissive) {
    core.material.emissive.set('#6685fa');
    core.material.emissiveIntensity = 0;
  }

  const satellites = ['#f39738', '#25aa91', '#7056e3'].map((color) => {
    const satellite = makeOrb(color);
    satellite.scale.setScalar(0.29);
    group.add(satellite);
    return satellite;
  });
  let pulse = 0;
  let pressGlow = 0;
  let tapped = false;
  let press = null;
  let lastPointerTapAt = -Infinity;
  const TAP_SLOP = 22;
  const TAP_TIME = 750;
  const detailEntry = {
    get pressed() { return press?.entry && !press.moved; },
    draw(ctx, rect, font, fitText) {
      // 示例仅演示接入。成品请按游戏主题自由设计按钮外观与更有吸引力的文案（不要照抄占位矩形与「进入详情」），复用 rect 热区。
      const { x, y, width, height } = rect;
      ctx.fillStyle = this.pressed ? '#193262' : '#4568c8';
      ctx.fillRect(x, y, width, height);
      ctx.strokeStyle = '#b4c7ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, width - 4, height - 4);
      ctx.fillStyle = '#ffffff';
      fitText(ctx, '进入详情', x + width / 2, y + height / 2, Math.max(24, width - 12), Math.max(18, height - 8), {
        fontSize: 18,
        minFontSize: 13,
        fontWeight: '700',
        fontFamily: font,
        lineHeight: 1.15,
        maxLines: 2,
      });
    },
  };

  function triggerTap() {
    pressGlow = 0;
    pulse = 1;
    const wasTapped = tapped;
    tapped = true;
    // 文案首次切换时再重绘 HUD 纹理，避免重复点击反复上传整张 720×1560 CanvasTexture。
    if (!wasTapped) refreshHud();
  }

  return {
    group,
    detailEntry,
    label: '轻触点亮',
    message() {
      if (state.placed.size) return `已归位 ${state.placed.size} / 3 · 可从详情继续`;
      return tapped ? '光球已点亮 · 进入详情试试归位' : '点一下光球 · 进入详情解锁归位';
    },
    cancel() {
      press = null;
      pressGlow = 0;
    },
    dispose() {
      press = null;
      pressGlow = 0;
      disposeGroup(group);
    },
    update(time, elapsed) {
      const pressed = Boolean(press && press.hit && !press.moved);
      pulse = Math.max(0, pulse - elapsed * 1.8);
      pressGlow = pressed ? 1 : Math.max(0, pressGlow - elapsed * 8);
      const glow = Math.max(pressGlow, pulse);
      orb.scale.setScalar(1.42 - pressGlow * 0.12 + pulse * 0.22);
      orb.rotation.z = time * 0.42;
      orb.position.y = Math.sin(time * 1.6) * 0.28;
      if (core?.material?.emissive) {
        core.material.emissiveIntensity = Math.max(pressGlow * 0.42, pulse * 0.55);
      }
      if (orbit?.material) {
        orbit.material.opacity = 0.62 + glow * 0.36;
        orbit.scale.setScalar(1 + glow * 0.1);
      }
      inner.material.opacity = 0.30 + Math.max(pressGlow * 0.42, pulse * 0.55);
      const innerScale = 1 + pressGlow * 0.08 + pulse * 0.14;
      inner.scale.set(innerScale, 0.77 * innerScale, 1);
      const step = 2 * Math.PI / satellites.length;
      for (let i = 0; i < satellites.length; i++) {
        const angle = time * 0.56 + i * step;
        satellites[i].position.set(Math.cos(angle) * 2.39, Math.sin(angle) * 1.91, 0.18);
      }
    },
    input(type, point, event, inside, entryHit) {
      if (type === 'pointerdown') {
        if (inside && (!press || event.timeStamp - press.time > TAP_TIME)) {
          const hit = !entryHit && point.distanceTo(orb.position) <= 1.28;
          press = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            time: event.timeStamp,
            moved: false,
            hit,
            entry: entryHit,
          };
          // 按下命中光球瞬间立刻亮起并压紧，不等待真机延迟的 pointerup 才有视觉反馈；
          // 真正点亮状态仍待 pointerup 确认，避免上下滑翻页误触发。
          if (hit) pressGlow = 1;
          if (entryHit) refreshHud({ immediate: true });
        }
        return;
      }
      if (type === 'pointermove' || type === 'pointerup' || type === 'pointercancel') {
        if (!press || event.pointerId !== press.id) return;
        if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_SLOP) {
          press.moved = true;
          if (press.entry) refreshHud({ immediate: true });
        }
        if (press.entry) {
          const activate = type === 'pointerup' && entryHit && !press.moved && event.timeStamp - press.time <= TAP_TIME;
          if (type === 'pointerup' || type === 'pointercancel') {
            press = null;
            refreshHud({ immediate: true });
          }
          if (activate) return 'enter-detail';
          return;
        }
        if (type === 'pointerup' && !press.moved && event.timeStamp - press.time <= TAP_TIME &&
            inside && !entryHit && (press.hit || point.distanceTo(orb.position) <= 1.28)) {
          lastPointerTapAt = event.timeStamp;
          triggerTap();
        }
        if (type === 'pointerup' || type === 'pointercancel') press = null;
        return;
      }
      // 兜底兼容纯合成 click 派发；若刚由 pointerup 触发则不重复计次。
      if (type === 'click' && inside && !entryHit && event.timeStamp - lastPointerTapAt > 120 && point.distanceTo(orb.position) <= 1.28) {
        triggerTap();
      }
    },
  };
}
