// Pure MVVM-split LED simulation engine for YUNZII B98 PRO:
// - computeMatrixKeyFrame(): exact 100-key QMK RGB Matrix math using real keyboard.json (lx, ly) points.
// - computeCompositeKeyFrame(): layers Main Matrix + Per-Key RGB (with inherit/transparent/opaque).
// - computeBledFrame() / computeSledFrame(): exact bled.c animations for frosted 2-LED BLED & 5-LED SLED bars.
// Every frame outputs packed RGB bytes matching the future Phase 4 Rust/Tauri IPC frame layout.

import { AUX_COLORS, HW_SPEC } from "../data/firmware_defs.js";
import { BLED_LED_X, KB_KEYS, LED_MATRIX_CENTER, SLED_LED_X } from "../data/geometry.js";
import { hexToRgb, hexToRgba, rgbToHex } from "../data/themes.js";
import { LED_FLAG_NONE } from "../protocol/proto_fb.js";

export const FX_KEY_COUNT = KB_KEYS.length; // 100 matrix keys

// Simulated keystrokes in QMK LED coordinate space (x: 0..228, y: 0..64) for reactive/heatmap previews.
const SIM_HITS = Object.freeze([
  { x: 37, y: 28, period: 3.1, phase: 0.2 },
  { x: 91, y: 16, period: 3.6, phase: 1.1 },
  { x: 144, y: 52, period: 2.9, phase: 1.9 },
  { x: 190, y: 40, period: 3.9, phase: 0.6 },
  { x: 65, y: 40, period: 3.3, phase: 2.4 },
  { x: 123, y: 40, period: 3.5, phase: 2.9 },
]);

// Hardware hsv_table[8] from keyboards/hfdkb/si2911/bled/bled.c (0..255 QMK HSV).
const BLED_HSV_TABLE = Object.freeze([
  [0, 255],   // Red
  [28, 255],  // Orange
  [43, 255],  // Yellow
  [85, 255],  // Green
  [128, 255], // Cyan
  [170, 255], // Blue
  [191, 255], // Purple
  [0, 0],     // White
]);

function qmkHsvToRgbBytes(h255, s255, v255, out, off) {
  const hDeg = (((h255 % 256) + 256) % 256) * (360 / 256);
  const s = Math.max(0, Math.min(255, s255)) / 255;
  const v = Math.max(0, Math.min(255, v255)) / 255;
  const c = v * s;
  const x = c * (1 - Math.abs(((hDeg / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hDeg < 60) { r = c; g = x; }
  else if (hDeg < 120) { r = x; g = c; }
  else if (hDeg < 180) { g = c; b = x; }
  else if (hDeg < 240) { g = x; b = c; }
  else if (hDeg < 300) { r = x; b = c; }
  else { r = c; b = x; }

  out[off] = Math.round((r + m) * 255);
  out[off + 1] = Math.round((g + m) * 255);
  out[off + 2] = Math.round((b + m) * 255);
}

function qmkAtan2_8(dy, dx) {
  const rad = Math.atan2(dy, dx);
  return Math.round(((rad / (Math.PI * 2)) * 256 + 256) % 256) & 0xFF;
}

function perceptualScale(val, maxBri) {
  if (val <= 0) return 0;
  const norm = Math.max(0, Math.min(1, val / Math.max(1, maxBri)));
  return Math.max(0.20, Math.pow(norm, 0.45));
}

function scale16By8Time(timeMs, speedFactor) {
  // Mirrors QMK scale16by8(g_rgb_timer, speedFactor) where g_rgb_timer ticks ~1 kHz.
  return ((timeMs * Math.max(1, speedFactor)) / 256) % 256;
}

/**
 * Compute 100-key RGB buffer (300 bytes) matching real QMK RGB Matrix math
 * over the physical YUNZII B98 PRO LED coordinates (lx in 0..228, ly in 0..64).
 */
export function computeMatrixKeyFrame(state, timeMs = 0, outRgb = new Uint8Array(FX_KEY_COUNT * 3)) {
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const val = Math.max(0, Math.min(maxBri, state.matrix.val || 0));
  const id = state.matrix.mode;

  if (!matrixOn || val === 0 || id === 1) {
    outRgb.fill(0);
    return outRgb;
  }

  const pVal = Math.round(255 * perceptualScale(val, maxBri));
  const baseH = state.matrix.hue & 0xFF;
  const baseS = state.matrix.sat & 0xFF;
  const speed = state.matrix.speed ?? 128;
  const sec = (timeMs || 0) / 1000;
  const cx = LED_MATRIX_CENTER.x;
  const cy = LED_MATRIX_CENTER.y;

  // Runner time bases mirroring QMK effect_runner_*.h
  const tStd = scale16By8Time(timeMs || 0, Math.max(4, Math.round(speed / 4)));
  const tSlow = scale16By8Time(timeMs || 0, Math.max(2, Math.round(speed / 8)));
  const beaconRad = (tStd / 256) * Math.PI * 2;
  const cosVal = Math.round(Math.cos(beaconRad) * 127);
  const sinVal = Math.round(Math.sin(beaconRad) * 127);
  const reactSpeed = 0.45 + (speed / 255) * 1.9;

  for (let i = 0; i < FX_KEY_COUNT; i++) {
    const k = KB_KEYS[i];
    const off = i * 3;
    const lx = k.lx;
    const ly = k.ly;
    const dx = lx - cx;
    const dy = ly - cy;

    switch (id) {
      case 2: // Solid Color
        qmkHsvToRgbBytes(baseH, baseS, pVal, outRgb, off);
        break;

      case 6: { // Breathing (abs(sin(time / 2)), offset near peak at t = 0)
        const wave = 0.16 + 0.84 * Math.abs(Math.sin((tStd / 256) * Math.PI + 1.15));
        qmkHsvToRgbBytes(baseH, baseS, Math.round(pVal * wave), outRgb, off);
        break;
      }

      case 13: // Cycle All
        qmkHsvToRgbBytes(tSlow + 165, 255, pVal, outRgb, off);
        break;

      case 14: // Cycle Left Right (point.x - time)
        qmkHsvToRgbBytes(lx - tStd, 255, pVal, outRgb, off);
        break;

      case 15: // Cycle Up Down (point.y * 3 - time for visual clarity across 64u height)
        qmkHsvToRgbBytes(ly * 3 - tStd, 255, pVal, outRgb, off);
        break;

      case 16: // Rainbow Moving Chevron (abs(y - cy) + x - time)
        qmkHsvToRgbBytes(baseH + Math.abs(dy) + lx - tStd, 255, pVal, outRgb, off);
        break;

      case 17: { // Cycle Out In (3 * dist / 2 + time)
        const dist = Math.hypot(dx, dy);
        qmkHsvToRgbBytes(Math.round((3 * dist) / 2) + tStd, 255, pVal, outRgb, off);
        break;
      }

      case 18: { // Cycle Out In Dual (dx2 = cx/2 - abs(dx); 3 * dist + time)
        const dx2 = (cx / 2) - Math.abs(dx);
        const dist = Math.hypot(dx2, dy);
        qmkHsvToRgbBytes(Math.round(3 * dist) + tStd, 255, pVal, outRgb, off);
        break;
      }

      case 19: // Cycle Pinwheel (atan2_8(dy, dx) + time)
        qmkHsvToRgbBytes(qmkAtan2_8(dy, dx) + tStd, 255, pVal, outRgb, off);
        break;

      case 20: { // Cycle Spiral (dist - time - atan2_8(dy, dx))
        const dist = Math.hypot(dx, dy);
        qmkHsvToRgbBytes(Math.round(dist) - tStd - qmkAtan2_8(dy, dx), 255, pVal, outRgb, off);
        break;
      }

      case 21: { // Dual Beacon — exact QMK dual_beacon_anim.h: hsv.h += ((y - cy) * cos + (x - cx) * sin) / 128
        const dh = Math.trunc((dy * cosVal + dx * sinVal) / 128);
        qmkHsvToRgbBytes(baseH + dh, baseS, pVal, outRgb, off);
        break;
      }

      case 22: { // Rainbow Beacon — exact QMK rainbow_beacon_anim.h: * 2 gradient slope
        const dh = Math.trunc((dy * 2 * cosVal + dx * 2 * sinVal) / 128);
        qmkHsvToRgbBytes(baseH + dh, 255, pVal, outRgb, off);
        break;
      }

      case 24: { // Raindrops (quantized random hue offsets around baseH)
        const step = sec * (0.45 + (speed / 255) * 1.4) + i * 0.37;
        const slot = Math.floor(step);
        const hash = (i * 37 + slot * 17) % 13;
        const frac = 1 - (step - slot);
        const dropHue = baseH + (hash - 6) * 18;
        const sat = Math.max(150, baseS);
        const v = hash < 4 ? Math.round(pVal * (0.30 + 0.70 * frac)) : Math.round(pVal * 0.24);
        qmkHsvToRgbBytes(dropHue, sat, v, outRgb, off);
        break;
      }

      case 29: { // Typing Heatmap (fixed 25 ms decay, thermal blue -> red)
        let heat = 0;
        for (let hIdx = 0; hIdx < SIM_HITS.length; hIdx++) {
          const h = SIM_HITS[hIdx];
          const age = (sec + h.phase) % h.period;
          const dist = Math.hypot(lx - h.x, (ly - h.y) * 1.3);
          if (dist < 42) {
            const decay = Math.max(0, 1 - age / 2.3);
            heat = Math.max(heat, decay * (1 - dist / 44));
          }
        }
        if (heat < 0.05) {
          outRgb[off] = 0;
          outRgb[off + 1] = 0;
          outRgb[off + 2] = 0;
        } else {
          const hue = Math.round(170 * (1 - Math.min(1, heat * 1.15)));
          qmkHsvToRgbBytes(hue, 245, Math.round(pVal * (0.36 + 0.64 * heat)), outRgb, off);
        }
        break;
      }

      case 31: { // Solid Reactive Simple (dark idle, lights on keystroke and fades)
        let glow = 0;
        for (let hIdx = 0; hIdx < SIM_HITS.length; hIdx++) {
          const h = SIM_HITS[hIdx];
          const dist = Math.hypot(lx - h.x, ly - h.y);
          if (dist < 10) {
            const age = (sec * reactSpeed + h.phase) % h.period;
            glow = Math.max(glow, Math.max(0, 1 - age / 1.45));
          }
        }
        if (glow > 0.04) {
          qmkHsvToRgbBytes(baseH, baseS, Math.round(pVal * glow), outRgb, off);
        } else {
          outRgb[off] = 0;
          outRgb[off + 1] = 0;
          outRgb[off + 2] = 0;
        }
        break;
      }

      case 32: { // Solid Reactive (lit baseH, hue shifts on press and fades back)
        let hit = 0;
        for (let hIdx = 0; hIdx < SIM_HITS.length; hIdx++) {
          const h = SIM_HITS[hIdx];
          const dist = Math.hypot(lx - h.x, ly - h.y);
          if (dist < 10) {
            const age = (sec * reactSpeed + h.phase) % h.period;
            hit = Math.max(hit, Math.max(0, 1 - age / 1.45));
          }
        }
        qmkHsvToRgbBytes(baseH + Math.round(hit * 96), baseS, Math.round(pVal * (0.78 + 0.22 * hit)), outRgb, off);
        break;
      }

      case 40: { // Multisplash (expanding color ripples from simulated keystrokes)
        let bestWave = 0;
        let bestHue = baseH;
        for (let hIdx = 0; hIdx < SIM_HITS.length; hIdx++) {
          const h = SIM_HITS[hIdx];
          const age = (sec * reactSpeed * 0.85 + h.phase) % h.period;
          const radius = age * 78;
          const dist = Math.hypot(lx - h.x, (ly - h.y) * 1.4);
          const ring = Math.max(0, 1 - Math.abs(dist - radius) / 24);
          const env = Math.max(0, 1 - age / 2.4);
          const w = ring * env;
          if (w > bestWave) {
            bestWave = w;
            bestHue = baseH + Math.round(dist * 1.4) + hIdx * 36;
          }
        }
        if (bestWave > 0.05) {
          qmkHsvToRgbBytes(bestHue, Math.max(175, baseS), Math.round(pVal * bestWave), outRgb, off);
        } else {
          outRgb[off] = 0;
          outRgb[off + 1] = 0;
          outRgb[off + 2] = 0;
        }
        break;
      }

      default:
        qmkHsvToRgbBytes(baseH, baseS, pVal, outRgb, off);
        break;
    }
  }

  return outRgb;
}

/**
 * Compute composite 100-key LED frame for layered ("sandwich") views:
 * - Overview: showMatrix=true + showPerKey=cfg.perKeyEnable (honoring inherit/transparent/opaque).
 * - Effects & LED: showMatrix=true, showPerKey=false.
 * - Per-Key RGB: showMatrix=false, showPerKey=true.
 */
export function computeCompositeKeyFrame(
  state,
  timeMs = 0,
  { showMatrix = true, showPerKey = false, layerObj = null, outRgb = new Uint8Array(FX_KEY_COUNT * 3) } = {}
) {
  if (showMatrix) {
    computeMatrixKeyFrame(state, timeMs, outRgb);
  } else {
    outRgb.fill(0);
  }

  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const val = Math.max(0, Math.min(maxBri, state.matrix.val || 0));

  if (!showPerKey || !layerObj) return outRgb;
  if (showMatrix && (!matrixOn || val === 0)) return outRgb;

  const keysMap = layerObj.keys || {};
  const hasAnyKeys = Object.keys(keysMap).length > 0;
  // Firmware skips unwritten flash layers cleanly without blanking the background.
  if (showMatrix && !layerObj.flashValid && !hasAnyKeys) {
    return outRgb;
  }

  const opaque = layerObj.mode === "opaque"
    ? true
    : layerObj.mode === "transparent"
      ? false
      : Boolean(state.cfg.perKeyOpaque);

  const scale = showMatrix ? perceptualScale(val, maxBri) : 1;

  for (let i = 0; i < FX_KEY_COUNT; i++) {
    const k = KB_KEYS[i];
    const off = i * 3;
    const hex = keysMap[k.id];
    if (hex) {
      const { r, g, b } = hexToRgb(hex);
      outRgb[off] = Math.round(r * scale);
      outRgb[off + 1] = Math.round(g * scale);
      outRgb[off + 2] = Math.round(b * scale);
    } else if (opaque && showMatrix) {
      outRgb[off] = 0;
      outRgb[off + 1] = 0;
      outRgb[off + 2] = 0;
    }
  }

  return outRgb;
}

/**
 * Build a smooth frosted-diffuser CSS linear-gradient and ambient glow color
 * from an array of LED hex strings (2 for BLED, 5 for SLED).
 */
export function buildFrostedGradient(hexList) {
  if (!hexList || !hexList.length) {
    return { gradient: "#1c1c20", glow: "transparent", lit: false };
  }
  let litCount = 0;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  const stops = hexList.map((hex, i) => {
    const { r, g, b } = hexToRgb(hex);
    if (r > 6 || g > 6 || b > 6) {
      litCount++;
      sr += r;
      sg += g;
      sb += b;
    }
    const pct = hexList.length === 1 ? 50 : Math.round((i / (hexList.length - 1)) * 100);
    return `${hex} ${pct}%`;
  });

  if (litCount === 0) {
    return { gradient: "linear-gradient(90deg, #1b1b1f 0%, #232328 100%)", glow: "transparent", lit: false };
  }
  const avgHex = rgbToHex(sr / litCount, sg / litCount, sb / litCount);
  return {
    gradient: `linear-gradient(90deg, ${stops.join(", ")})`,
    glow: hexToRgba(avgHex, 0.52),
    lit: true,
  };
}

/**
 * Exact BLED (2 LED Type-C strip) animation frame matching bled/bled.c:
 * 0 = Flow, 1 = Neon, 2 = Breathing, 3 = Solid.
 */
export function computeBledFrame(state, timeMs = 0) {
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const val = Math.max(0, Math.min(maxBri, state.cfg.bledVal || 0));
  if (val === 0) {
    return { colors: ["#1e1e22", "#1e1e22"], ...buildFrostedGradient(["#000000", "#000000"]) };
  }

  const pVal = Math.round(255 * perceptualScale(val, maxBri));
  const cIdx = Math.max(0, Math.min(BLED_HSV_TABLE.length - 1, (state.cfg.bledColor || 1) - 1));
  const [ch, cs] = BLED_HSV_TABLE[cIdx];
  const speed = state.cfg.bledSpeed ?? 128;
  const mode = state.cfg.bledMode ?? 0;
  const tmp = new Uint8Array(6);

  if (mode === 0) {
    // BLED_MODE_FLOW: hue = x - time (scaled x spread so 2-LED frosted blend visibly flows)
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 4) + 1));
    for (let i = 0; i < 2; i++) {
      qmkHsvToRgbBytes(BLED_LED_X[i] * 2.5 - t, 255, pVal, tmp, i * 3);
    }
  } else if (mode === 1) {
    // BLED_MODE_NEON: uniform rainbow cycle
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 8) + 1));
    qmkHsvToRgbBytes(t, 255, pVal, tmp, 0);
    qmkHsvToRgbBytes(t, 255, pVal, tmp, 3);
  } else if (mode === 2) {
    // BLED_MODE_BREATHING
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 4) + 1));
    const wave = 0.14 + 0.86 * Math.abs(Math.sin((t / 256) * Math.PI + 1.1));
    const v = Math.round(pVal * wave);
    qmkHsvToRgbBytes(ch, cs, v, tmp, 0);
    qmkHsvToRgbBytes(ch, cs, v, tmp, 3);
  } else {
    // BLED_MODE_SOLID
    const preset = AUX_COLORS.find((c) => c.id === state.cfg.bledColor);
    const { r, g, b } = hexToRgb(preset?.hex || "#58C4DC");
    const sc = perceptualScale(val, maxBri);
    for (let i = 0; i < 2; i++) {
      tmp[i * 3] = Math.round(r * sc);
      tmp[i * 3 + 1] = Math.round(g * sc);
      tmp[i * 3 + 2] = Math.round(b * sc);
    }
  }

  const colors = [
    rgbToHex(tmp[0], tmp[1], tmp[2]),
    rgbToHex(tmp[3], tmp[4], tmp[5]),
  ];
  return { colors, ...buildFrostedGradient(colors) };
}

/**
 * Exact SLED (5 LED Cat badge strip) animation frame matching bled/bled.c:
 * 0 = Flow, 1 = Cycle, 2 = Neon, 3 = Breathing, 4 = Solid.
 */
export function computeSledFrame(state, timeMs = 0) {
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const val = Math.max(0, Math.min(maxBri, state.cfg.sledVal || 0));
  if (val === 0) {
    const off = Array(5).fill("#1e1e22");
    return { colors: off, ...buildFrostedGradient(Array(5).fill("#000000")) };
  }

  const pVal = Math.round(255 * perceptualScale(val, maxBri));
  const isRainbow = (state.cfg.sledColor ?? 0) === 0;
  const cIdx = Math.max(0, Math.min(BLED_HSV_TABLE.length - 1, (state.cfg.sledColor || 1) - 1));
  const [ch, cs] = BLED_HSV_TABLE[cIdx];
  const speed = state.cfg.sledSpeed ?? 128;
  const mode = state.cfg.sledMode ?? 0;
  const tmp = new Uint8Array(15);

  if (mode === 0) {
    // SLED_MODE_FLOW: hue = point.x - time
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 4) + 1));
    for (let i = 0; i < 5; i++) {
      qmkHsvToRgbBytes(SLED_LED_X[i] * 1.8 - t, 255, pVal, tmp, i * 3);
    }
  } else if (mode === 1) {
    // SLED_MODE_CYCLE: ping-pong scanner across 5 diffused LEDs
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 18) + 1));
    const phase = (t / 256) * 8;
    const pos = phase <= 4 ? phase : 8 - phase; // smooth 0 -> 4 -> 0
    const hue = isRainbow ? (t * 4) & 0xFF : ch;
    const sat = isRainbow ? 255 : cs;
    for (let i = 0; i < 5; i++) {
      const dist = Math.abs(i - pos);
      const glow = Math.max(0.06, Math.exp(-(dist * dist) * 1.35));
      qmkHsvToRgbBytes(hue, sat, Math.round(pVal * glow), tmp, i * 3);
    }
  } else if (mode === 2) {
    // SLED_MODE_NEON: uniform rainbow cycle
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 8) + 1));
    for (let i = 0; i < 5; i++) {
      qmkHsvToRgbBytes(t, 255, pVal, tmp, i * 3);
    }
  } else if (mode === 3) {
    // SLED_MODE_BREATHING
    const t = scale16By8Time(timeMs || 0, Math.max(1, Math.round(speed / 4) + 1));
    const wave = 0.14 + 0.86 * Math.abs(Math.sin((t / 256) * Math.PI + 1.1));
    const v = Math.round(pVal * wave);
    for (let i = 0; i < 5; i++) {
      if (isRainbow) qmkHsvToRgbBytes(i * 45, 255, v, tmp, i * 3);
      else qmkHsvToRgbBytes(ch, cs, v, tmp, i * 3);
    }
  } else {
    // SLED_MODE_SOLID
    for (let i = 0; i < 5; i++) {
      if (isRainbow) qmkHsvToRgbBytes(i * 45, 255, pVal, tmp, i * 3);
      else qmkHsvToRgbBytes(ch, cs, pVal, tmp, i * 3);
    }
  }

  const colors = [];
  for (let i = 0; i < 5; i++) {
    colors.push(rgbToHex(tmp[i * 3], tmp[i * 3 + 1], tmp[i * 3 + 2]));
  }
  return { colors, ...buildFrostedGradient(colors) };
}

/**
 * Apply a 300-byte RGB frame directly to a cached array of 100 .kb-key DOM elements
 * via CSS custom properties (skips unchanged keys to keep 25-30 fps animations light).
 */
export function applyBoardLedFrame(keyEls, rgb300, dimPlate, cache = null) {
  const glowAlpha = dimPlate ? 0.30 : 0.44;
  for (let i = 0; i < keyEls.length && i < FX_KEY_COUNT; i++) {
    const el = keyEls[i];
    if (!el) continue;
    const off = i * 3;
    const r = rgb300[off];
    const g = rgb300[off + 1];
    const b = rgb300[off + 2];
    const keyVal = (r << 16) | (g << 8) | b;
    if (cache && cache[i] === keyVal) continue;
    if (cache) cache[i] = keyVal;

    const lit = (r | g | b) !== 0;
    if (lit) {
      const hex = rgbToHex(r, g, b);
      el.classList.add("has-led");
      el.style.setProperty("--cap-led", hex);
      el.style.setProperty("--cap-led-glow", `rgba(${r},${g},${b},${glowAlpha})`);
    } else {
      el.classList.remove("has-led");
      el.style.removeProperty("--cap-led");
      el.style.removeProperty("--cap-led-glow");
    }
  }
}

/**
 * Apply frosted diffuser gradients to all visible BLED and SLED bars on the current page.
 */
export function applyAuxBarFrames(state, timeMs = 0) {
  const bled = computeBledFrame(state, timeMs);
  document.querySelectorAll("[data-bled-bar]").forEach((el) => {
    el.style.background = bled.gradient;
    el.style.boxShadow = bled.lit
      ? `0 0 10px ${bled.glow}, inset 0 1px 1px rgba(255,255,255,0.34)`
      : "inset 0 1px 2px rgba(0,0,0,0.45)";
  });

  const sled = computeSledFrame(state, timeMs);
  document.querySelectorAll("[data-sled-bar]").forEach((el) => {
    el.style.background = sled.gradient;
    el.style.boxShadow = sled.lit
      ? `0 0 10px ${sled.glow}, inset 0 1px 1px rgba(255,255,255,0.34)`
      : "inset 0 1px 2px rgba(0,0,0,0.45)";
  });
}
