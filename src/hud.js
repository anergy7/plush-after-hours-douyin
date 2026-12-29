// Offscreen 2D CanvasTexture HUD layer with vector icons, PNG portrait cache, and hit-testing.
import * as T from 'three';
import { drawFittedText } from '../safe-layout.js';

export function fitText(ctx, text, cx, cy, maxW, maxH, opts = {}) {
  const prevFill = ctx.fillStyle;
  if (opts.color) ctx.fillStyle = opts.color;
  drawFittedText(ctx, text, cx, cy, maxW, maxH, {
    fontFamily: opts.fontFamily || 'sans-serif',
    fontWeight: opts.fontWeight || '600',
    fontSize: opts.maxSize ?? opts.fontSize ?? 14,
    minFontSize: opts.minSize ?? opts.minFontSize ?? 9.5,
    textAlign: opts.align ?? opts.textAlign ?? 'center',
    textBaseline: opts.baseline ?? 'middle',
    maxLines: opts.maxLines ?? 1,
  });
  ctx.fillStyle = prevFill;
}

const PORTRAIT_CACHE = new Map();

export function getPortrait(path, onLoad) {
  if (!path) return null;
  let rec = PORTRAIT_CACHE.get(path);
  if (!rec) {
    rec = { img: null, ready: false, failed: false };
    PORTRAIT_CACHE.set(path, rec);
    if (typeof Image === 'function') {
      const img = new Image();
      img.onload = () => {
        rec.ready = true;
        onLoad?.();
      };
      img.onerror = () => {
        rec.failed = true;
      };
      img.src = path;
      rec.img = img;
    }
  }
  return rec.ready && rec.img && rec.img.width > 0 ? rec.img : null;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function fillRound(ctx, x, y, w, h, r, fill, stroke = null, lw = 1) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function drawClawIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.6, s * 0.12);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.48);
  ctx.lineTo(cx, cy - s * 0.18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.08, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.12, cy);
  ctx.lineTo(cx - s * 0.36, cy + s * 0.24);
  ctx.lineTo(cx - s * 0.22, cy + s * 0.44);
  ctx.moveTo(cx + s * 0.12, cy);
  ctx.lineTo(cx + s * 0.36, cy + s * 0.24);
  ctx.lineTo(cx + s * 0.22, cy + s * 0.44);
  ctx.moveTo(cx, cy + s * 0.06);
  ctx.lineTo(cx, cy + s * 0.34);
  ctx.stroke();
  ctx.restore();
}

export function drawMagnetIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.05, s * 0.28, Math.PI, 0, false);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.32);
  ctx.moveTo(cx - s * 0.28, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.28, cy + s * 0.32);
  ctx.stroke();
  ctx.restore();
}

export function drawSweepIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.34, cy);
  ctx.lineTo(cx - s * 0.32, cy);
  ctx.moveTo(cx - s * 0.08, cy - s * 0.26);
  ctx.lineTo(cx - s * 0.34, cy);
  ctx.lineTo(cx - s * 0.08, cy + s * 0.26);
  ctx.moveTo(cx + s * 0.18, cy - s * 0.20);
  ctx.lineTo(cx + s * 0.36, cy - s * 0.20);
  ctx.moveTo(cx + s * 0.18, cy + s * 0.20);
  ctx.lineTo(cx + s * 0.36, cy + s * 0.20);
  ctx.stroke();
  ctx.restore();
}

export function drawStarIcon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.38;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawGridIcon(ctx, cx, cy, s, color) {
  const g = s * 0.22;
  const b = s * 0.28;
  ctx.save();
  ctx.fillStyle = color;
  fillRound(ctx, cx - g - b / 2, cy - g - b / 2, b, b, 2, color);
  fillRound(ctx, cx + g - b / 2, cy - g - b / 2, b, b, 2, color);
  fillRound(ctx, cx - g - b / 2, cy + g - b / 2, b, b, 2, color);
  fillRound(ctx, cx + g - b / 2, cy + g - b / 2, b, b, 2, color);
  ctx.restore();
}

export function drawChevron(ctx, cx, cy, s, dir, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.18);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (dir === 'left') {
    ctx.moveTo(cx + s * 0.18, cy - s * 0.30);
    ctx.lineTo(cx - s * 0.18, cy);
    ctx.lineTo(cx + s * 0.18, cy + s * 0.30);
  } else if (dir === 'right') {
    ctx.moveTo(cx - s * 0.18, cy - s * 0.30);
    ctx.lineTo(cx + s * 0.18, cy);
    ctx.lineTo(cx - s * 0.18, cy + s * 0.30);
  } else if (dir === 'up') {
    ctx.moveTo(cx - s * 0.28, cy + s * 0.14);
    ctx.lineTo(cx, cy - s * 0.18);
    ctx.lineTo(cx + s * 0.28, cy + s * 0.14);
  } else {
    ctx.moveTo(cx - s * 0.28, cy - s * 0.14);
    ctx.lineTo(cx, cy + s * 0.18);
    ctx.lineTo(cx + s * 0.28, cy - s * 0.14);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawArrowSolid(ctx, cx, cy, s, dir, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  if (dir === 'up') {
    ctx.moveTo(cx, cy - s * 0.34);
    ctx.lineTo(cx + s * 0.32, cy + s * 0.24);
    ctx.lineTo(cx - s * 0.32, cy + s * 0.24);
  } else if (dir === 'down') {
    ctx.moveTo(cx, cy + s * 0.34);
    ctx.lineTo(cx + s * 0.32, cy - s * 0.24);
    ctx.lineTo(cx - s * 0.32, cy - s * 0.24);
  } else if (dir === 'left') {
    ctx.moveTo(cx - s * 0.34, cy);
    ctx.lineTo(cx + s * 0.24, cy - s * 0.32);
    ctx.lineTo(cx + s * 0.24, cy + s * 0.32);
  } else {
    ctx.moveTo(cx + s * 0.34, cy);
    ctx.lineTo(cx - s * 0.24, cy - s * 0.32);
    ctx.lineTo(cx - s * 0.24, cy + s * 0.32);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawRotateIcon(ctx, cx, cy, s, dir, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = s * 0.28;
  ctx.translate(cx, cy + s * 0.03);
  if (dir === 'ccw') ctx.scale(-1, 1);
  // Crisp clockwise 240° arc with arrowhead on top-right
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI * 0.72, Math.PI * 0.85, false);
  ctx.stroke();
  const ax = Math.cos(-Math.PI * 0.72) * r;
  const ay = Math.sin(-Math.PI * 0.72) * r;
  ctx.beginPath();
  ctx.moveTo(ax - s * 0.10, ay - s * 0.12);
  ctx.lineTo(ax - s * 0.01, ay + s * 0.02);
  ctx.lineTo(ax + s * 0.14, ay - s * 0.04);
  ctx.stroke();
  ctx.restore();
}

export function drawResetIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, s * 0.15);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = s * 0.30;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.2, Math.PI * 1.75, false);
  ctx.stroke();
  const ax = cx + Math.cos(Math.PI * 1.75) * r;
  const ay = cy + Math.sin(Math.PI * 1.75) * r;
  ctx.beginPath();
  ctx.moveTo(ax - s * 0.16, ay - s * 0.02);
  ctx.lineTo(ax, ay);
  ctx.lineTo(ax + s * 0.02, ay - s * 0.18);
  ctx.stroke();
  ctx.restore();
}

export function createHudOverlay() {
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 390;
  hudCanvas.height = 844;
  const ctx = hudCanvas.getContext('2d');

  let texture = new T.CanvasTexture(hudCanvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  camera.position.z = 1;
  const geo = new T.PlaneGeometry(2, 2);
  const mat = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new T.Mesh(geo, mat);
  scene.add(quad);

  let w = 390;
  let h = 844;
  let dpr = 1;
  let font = 'sans-serif';
  let lastKey = '';
  let layoutRev = 0;
  let hitboxes = [];

  function setSize(nextW, nextH, nextDpr) {
    w = Math.max(1, Math.round(nextW));
    h = Math.max(1, Math.round(nextH));
    dpr = Math.max(1, Math.min(1.5, nextDpr || 1));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (hudCanvas.width !== pw || hudCanvas.height !== ph) {
      hudCanvas.width = pw;
      hudCanvas.height = ph;
      const old = texture;
      texture = new T.CanvasTexture(hudCanvas);
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = T.LinearFilter;
      texture.magFilter = T.LinearFilter;
      mat.map = texture;
      mat.needsUpdate = true;
      old.dispose();
    }
    layoutRev += 1;
    lastKey = '';
  }

  function invalidate() {
    layoutRev += 1;
    lastKey = '';
  }

  function setFont(family) {
    font = family || 'sans-serif';
    invalidate();
  }

  function draw(key, drawFn) {
    const fullKey = `${layoutRev}|${hudCanvas.width}x${hudCanvas.height}|${font}|${key}`;
    if (fullKey === lastKey) return false;
    lastKey = fullKey;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    hitboxes = [];
    drawFn(ctx, { w, h, font, hitboxes, dpr });
    texture.needsUpdate = true;
    return true;
  }

  function hitTestUV(uv) {
    if (!uv) return null;
    const x = uv.x * w;
    const y = uv.y * h;
    // Check from top-most (last pushed) down
    for (let i = hitboxes.length - 1; i >= 0; i--) {
      const b = hitboxes[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  function dispose() {
    texture.dispose();
    geo.dispose();
    mat.dispose();
  }

  return {
    scene,
    camera,
    setSize,
    setFont,
    invalidate,
    draw,
    hitTestUV,
    getSize: () => ({ w, h }),
    getFont: () => font,
    dispose,
  };
}
