import { Group, Vector2 } from 'three';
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

export async function createDetail(state, refreshHud) {
  const response = await fetch('detail/assets/level.json');
  if (!response.ok) throw new Error('关卡资源加载失败');
  const { orbs } = await response.json();
  const group = new Group();
  const items = orbs.map(({ color, start, target }, index) => {
    const orb = makeOrb(color);
    const placed = state.placed.has(index);
    orb.position.x = placed ? target[0] : start[0];
    orb.position.y = placed ? target[1] : start[1];
    if (placed) orb.scale.setScalar(0.83);
    const socket = makeRing(0.79, 0.054, color);
    socket.position.set(target[0], target[1], 0.02);
    if (placed) socket.scale.setScalar(1.11);
    const guide = makeRing(0.59, 0.014, color, 0.40);
    socket.add(guide);
    // 目标底座圆环仅在归位/重置时改一次缩放，冻结矩阵以省每帧遍历开销；可拖拽光球保留动态矩阵更新。
    freezeStatic(socket);
    group.add(orb, socket);
    return { orb, start: new Vector2(...start), target: new Vector2(...target), socket };
  });

  let drag = null;
  function setSocketScale(item, scale) {
    item.socket.scale.setScalar(scale);
    item.socket.updateMatrix();
  }
  function resetOrb(item) {
    item.orb.position.set(item.start.x, item.start.y, 0.44);
    item.orb.scale.setScalar(1);
  }
  function cancel() {
    if (!drag) return;
    resetOrb(drag.item);
    drag = null;
  }
  function dispose() {
    cancel();
    disposeGroup(group);
  }
  function complete() {
    return state.placed.size === items.length;
  }

  return {
    group,
    label: '同色归位',
    message() {
      return complete() ? '全部归位 · 再来一局' : `拖到同色圆环 · ${state.placed.size} / ${items.length}`;
    },
    cancel,
    unmount: cancel,
    dispose,
    input(type, point, event, inside, footer) {
      if ((type === 'click' || type === 'pointerup') && footer && complete()) {
        state.placed.clear();
        items.forEach((item) => {
          resetOrb(item);
          setSocketScale(item, 1);
        });
        refreshHud({ immediate: true });
        return;
      }
      if (type === 'pointerdown' && inside) {
        // 新按下先复位残留 drag，避免宿主手势截断丢 pointercancel 后锁死拖拽。
        if (drag) cancel();
        const item = items.find(({ orb }, index) => (
          !state.placed.has(index) && point.distanceTo(orb.position) < 0.9
        ));
        if (!item) return;
        drag = {
          item,
          pointer: event.pointerId,
          dx: item.orb.position.x - point.x,
          dy: item.orb.position.y - point.y,
        };
        item.orb.scale.setScalar(1.10);
      }
      if (!drag || drag.pointer !== event.pointerId) return;
      const { item, dx, dy } = drag;
      if (type === 'pointermove' || type === 'pointerup') {
        item.orb.position.x = Math.min(2.82, Math.max(-2.82, point.x + dx));
        item.orb.position.y = Math.min(2.55, Math.max(-2.55, point.y + dy));
      }
      if (type === 'pointercancel') cancel();
      if (type === 'pointerup') {
        const { x, y } = item.orb.position;
        if (!inside || Math.hypot(x - item.target.x, y - item.target.y) > 0.69) {
          cancel();
          return;
        }
        state.placed.add(items.indexOf(item));
        item.orb.position.set(item.target.x, item.target.y, 0.44);
        item.orb.scale.setScalar(0.83);
        setSocketScale(item, 1.11);
        drag = null;
        refreshHud({ immediate: true });
      }
    },
  };
}
