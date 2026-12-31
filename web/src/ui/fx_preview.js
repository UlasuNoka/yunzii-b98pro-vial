// Pure MVVM-split LED matrix effect preview:
// - computeEffectFrame(): pure math producing a packed RGB byte buffer (20x6 = 120 tiles, 360 bytes),
//   matching the exact binary frame format planned for Phase 4 Rust/Tauri IPC channels.
// - drawEffectCanvas(): pure View renderer drawing any 360-byte RGB frame onto a HiDPI <canvas>.

import { HW_SPEC } from "../data/firmware_defs.js";
import { LED_FLAG_NONE } from "../protocol/proto_fb.js";

export const FX_GRID_COLS = 20;
export const FX_GRID_ROWS = 6;
export const FX_GRID_COUNT = FX_GRID_COLS * FX_GRID_ROWS;

// Simulated keystrokes on the 20x6 grid for reactive, splash, and heatmap previews.
const SIM_HITS = Object.freeze([
  { c: 3.5, r: 2.0, period: 3.1, phase: 0.2 },
  { c: 8.5, r: 1.0, period: 3.6, phase: 1.1 },
  { c: 13.0, r: 4.0, period: 2.9, phase: 1.9 },
  { c: 16.5, r: 2.5, period: 3.9, phase: 0.6 },
  { c: 6.0, r: 4.5, period: 3.3, phase: 2.4 },
  { c: 11.0, r: 2.5, period: 3.5, phase: 2.9 },
]);

function writeHsvToBuf(buf, off, hDeg, sPct, vPct) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const v = Math.max(0, Math.min(100, vPct)) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }

  buf[off] = Math.round((r + m) * 255);
  buf[off + 1] = Math.round((g + m) * 255);
  buf[off + 2] = Math.round((b + m) * 255);
}

/**
 * Compute a single 20x6 RGB frame (360 bytes) for any of the 18 compiled VialRGB modes.
 * Uses a perceptual brightness curve (pow 0.45) so hardware brightness levels like 135/180
 * render as vivid LEDs on sRGB displays instead of muddy dark hues.
 */
export function computeEffectFrame(state, timeMs, outRgb = new Uint8Array(FX_GRID_COUNT * 3)) {
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const val = Math.max(0, Math.min(maxBri, state.matrix.val || 0));
  const id = state.matrix.mode;

  if (!matrixOn || val === 0 || id === 1) {
    outRgb.fill(0);
    return outRgb;
  }

  const normBri = val / Math.max(1, maxBri);
  const brightScale = Math.max(0.18, Math.pow(normBri, 0.45));
  const baseH = ((state.matrix.hue || 0) / 255) * 360;
  const baseS = ((state.matrix.sat ?? 255) / 255) * 100;
  const spd = 0.35 + ((state.matrix.speed ?? 128) / 255) * 2.1;
  const sec = (timeMs || 0) / 1000;
  const t = sec * spd;

  const cx = (FX_GRID_COLS - 1) / 2;
  const cy = (FX_GRID_ROWS - 1) / 2;

  for (let row = 0; row < FX_GRID_ROWS; row++) {
    for (let col = 0; col < FX_GRID_COLS; col++) {
      const idx = row * FX_GRID_COLS + col;
      const off = idx * 3;
      const dx = col - cx;
      const dy = (row - cy) * 1.45;

      switch (id) {
        case 2: // Solid Color
          writeHsvToBuf(outRgb, off, baseH, baseS, 98 * brightScale);
          break;

        case 6: { // Breathing (phase-offset near bright peak at t = 0)
          const wave = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * 1.6 + 0.85));
          writeHsvToBuf(outRgb, off, baseH, baseS, 98 * wave * brightScale);
          break;
        }

        case 13: // Cycle All (uniform rainbow sweep across all 120 tiles)
          writeHsvToBuf(outRgb, off, t * 44 + 195, 88, 96 * brightScale);
          break;

        case 14: // Cycle Left Right
          writeHsvToBuf(outRgb, off, col * 18 - t * 95, 88, 96 * brightScale);
          break;

        case 15: // Cycle Up Down
          writeHsvToBuf(outRgb, off, row * 52 - t * 95, 88, 96 * brightScale);
          break;

        case 16: // Rainbow Moving Chevron
          writeHsvToBuf(outRgb, off, col * 16 + Math.abs(row - cy) * 34 - t * 95, 88, 96 * brightScale);
          break;

        case 17: { // Cycle Out In
          const dist = Math.hypot(dx, dy);
          writeHsvToBuf(outRgb, off, dist * 26 + t * 95, 88, 96 * brightScale);
          break;
        }

        case 18: { // Cycle Out In Dual
          const d1 = Math.hypot(col - 4.5, dy);
          const d2 = Math.hypot(col - 14.5, dy);
          writeHsvToBuf(outRgb, off, Math.min(d1, d2) * 34 + t * 95, 88, 96 * brightScale);
          break;
        }

        case 19: { // Cycle Pinwheel
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          writeHsvToBuf(outRgb, off, ang + t * 115, 88, 96 * brightScale);
          break;
        }

        case 20: { // Cycle Spiral
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          const dist = Math.hypot(dx, dy);
          writeHsvToBuf(outRgb, off, ang + dist * 22 - t * 105, 88, 96 * brightScale);
          break;
        }

        case 21: { // Dual Beacon (anchored to baseH)
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          const beam = Math.sin(((ang * 2) - t * 140) * (Math.PI / 180));
          const hue = baseH + beam * 72;
          const v = 38 + 60 * (0.5 + 0.5 * beam);
          writeHsvToBuf(outRgb, off, hue, baseS, v * brightScale);
          break;
        }

        case 22: { // Rainbow Beacon
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          const beam = 0.5 + 0.5 * Math.cos((ang - t * 130) * (Math.PI / 180));
          writeHsvToBuf(outRgb, off, ang + t * 85, 88, (28 + 70 * beam) * brightScale);
          break;
        }

        case 24: { // Raindrops (baseH + quantized offsets)
          const step = t * 1.4 + idx * 0.41;
          const slot = Math.floor(step);
          const hash = (idx * 37 + slot * 17) % 13;
          const frac = 1 - (step - slot);
          const dropHue = baseH + (hash - 6) * 26;
          if (hash < 4) {
            writeHsvToBuf(outRgb, off, dropHue, Math.max(55, baseS), (28 + 70 * frac) * brightScale);
          } else {
            writeHsvToBuf(outRgb, off, dropHue, Math.max(45, baseS), 16 * brightScale);
          }
          break;
        }

        case 29: { // Typing Heatmap (fixed decay rate, thermal blue -> cyan -> green -> yellow -> red)
          let heat = 0;
          for (let i = 0; i < SIM_HITS.length; i++) {
            const h = SIM_HITS[i];
            const age = (sec + h.phase) % h.period;
            const dist = Math.hypot(col - h.c, (row - h.r) * 1.2);
            if (dist < 3.6) {
              const decay = Math.max(0, 1 - age / 2.3);
              heat = Math.max(heat, decay * (1 - dist / 3.8));
            }
          }
          if (heat < 0.05) {
            outRgb[off] = 0;
            outRgb[off + 1] = 0;
            outRgb[off + 2] = 0;
          } else {
            const hue = 235 * (1 - Math.min(1, heat * 1.15));
            writeHsvToBuf(outRgb, off, hue, 92, (34 + 64 * heat) * brightScale);
          }
          break;
        }

        case 31: { // Solid Reactive Simple (dark background, key lights & fades)
          let glow = 0;
          for (let i = 0; i < SIM_HITS.length; i++) {
            const h = SIM_HITS[i];
            const dist = Math.hypot(col - h.c, row - h.r);
            if (dist < 0.85) {
              const age = (t * 0.9 + h.phase) % h.period;
              glow = Math.max(glow, Math.max(0, 1 - age / 1.45));
            }
          }
          if (glow > 0.04) {
            writeHsvToBuf(outRgb, off, baseH, baseS, 98 * glow * brightScale);
          } else {
            outRgb[off] = 0;
            outRgb[off + 1] = 0;
            outRgb[off + 2] = 0;
          }
          break;
        }

        case 32: { // Solid Reactive (lit baseH, hue shifts on press and decays back)
          let hit = 0;
          for (let i = 0; i < SIM_HITS.length; i++) {
            const h = SIM_HITS[i];
            const dist = Math.hypot(col - h.c, row - h.r);
            if (dist < 0.85) {
              const age = (t * 0.9 + h.phase) % h.period;
              hit = Math.max(hit, Math.max(0, 1 - age / 1.45));
            }
          }
          writeHsvToBuf(outRgb, off, baseH + hit * 135, baseS, (76 + 22 * hit) * brightScale);
          break;
        }

        case 40: { // Multisplash (expanding color ripples from simulated hits)
          let bestWave = 0;
          let bestHue = baseH;
          for (let i = 0; i < SIM_HITS.length; i++) {
            const h = SIM_HITS[i];
            const age = (t * 1.15 + h.phase) % h.period;
            const radius = age * 4.4;
            const dist = Math.hypot(col - h.c, (row - h.r) * 1.35);
            const ring = Math.max(0, 1 - Math.abs(dist - radius) * 0.62) * Math.max(0, 1 - age / 2.2);
            if (ring > bestWave) {
              bestWave = ring;
              bestHue = baseH + dist * 22 + i * 48;
            }
          }
          if (bestWave > 0.05) {
            writeHsvToBuf(outRgb, off, bestHue, Math.max(65, baseS), 98 * bestWave * brightScale);
          } else {
            outRgb[off] = 0;
            outRgb[off + 1] = 0;
            outRgb[off + 2] = 0;
          }
          break;
        }

        default:
          writeHsvToBuf(outRgb, off, baseH, baseS, 92 * brightScale);
          break;
      }
    }
  }

  return outRgb;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Pure View renderer: draws a packed 20x6 RGB byte buffer (360 bytes) onto a HiDPI canvas.
 */
export function drawEffectCanvas(canvas, rgbBytes) {
  if (!canvas || !rgbBytes || rgbBytes.length < FX_GRID_COUNT * 3) return;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (cssW <= 0 || cssH <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Dark housing backdrop
  ctx.fillStyle = "#141417";
  ctx.fillRect(0, 0, cssW, cssH);

  const padX = 12;
  const padY = 10;
  const gap = 4;
  const tileW = (cssW - padX * 2 - gap * (FX_GRID_COLS - 1)) / FX_GRID_COLS;
  const tileH = (cssH - padY * 2 - gap * (FX_GRID_ROWS - 1)) / FX_GRID_ROWS;
  const radius = Math.max(2, Math.min(4, tileH * 0.24));
  const glowBlur = Math.max(4, Math.min(10, tileH * 0.48));

  for (let row = 0; row < FX_GRID_ROWS; row++) {
    const y = padY + row * (tileH + gap);
    for (let col = 0; col < FX_GRID_COLS; col++) {
      const x = padX + col * (tileW + gap);
      const off = (row * FX_GRID_COLS + col) * 3;
      const r = rgbBytes[off];
      const g = rgbBytes[off + 1];
      const b = rgbBytes[off + 2];
      const sum = r + g + b;

      if (sum < 8) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#1f1f24";
        drawRoundedRect(ctx, x, y, tileW, tileH, radius);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.04)";
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        const lum = Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255);
        ctx.shadowColor = `rgba(${r},${g},${b},${(0.32 + 0.42 * lum).toFixed(2)})`;
        ctx.shadowBlur = glowBlur * (0.45 + 0.55 * lum);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        drawRoundedRect(ctx, x, y, tileW, tileH, radius);
        ctx.fill();

        // Subtle luminous top sheen so LED tiles read as backlit diodes, not flat paint.
        ctx.shadowBlur = 0;
        ctx.fillStyle = `rgba(255,255,255,${(0.06 + 0.14 * lum).toFixed(2)})`;
        drawRoundedRect(ctx, x + 0.5, y + 0.5, Math.max(1, tileW - 1), Math.max(1, tileH * 0.42), radius);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}
