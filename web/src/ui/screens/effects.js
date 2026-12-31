import {
  AUX_COLORS,
  BLED_MODES,
  BLED_MODE_META,
  HW_SPEC,
  SLED_MODES,
  SLED_MODE_META,
} from "../../data/firmware_defs.js";
import { hexToHsv, hexToQmkHs, hsvToHex } from "../../data/themes.js";
import { LED_FLAG_ALL, LED_FLAG_NONE } from "../../protocol/proto_fb.js";
import { getVialRgbEffectMeta } from "../../protocol/vialrgb.js";
import {
  getLiveBledColors,
  getLiveSledColors,
  getMatrixColorHex,
  isConnected,
} from "../../state/store.js";
import { bindOfflineBanner, renderOfflineBanner } from "../chrome.js";
import { catKnobSvg } from "../icons.js";

const BLED_COLORS = AUX_COLORS.filter((c) => c.id >= 1); // 1..8 (no Rainbow for BLED)
const SLED_SOLID_COLORS = AUX_COLORS.filter((c) => c.id >= 1); // 1..8 alongside Rainbow (0)

function getSaveBadgeMeta(conn, saveState) {
  if (!conn) return { text: "Offline", cls: "" };
  if (saveState === "saving") return { text: "Saving…", cls: "warn" };
  if (saveState === "error") return { text: "Save failed", cls: "warn" };
  return { text: "Saved in EEPROM", cls: "ok" };
}

export function renderEffects(state) {
  const conn = isConnected(state);
  const effects = state.matrix.supportedEffects;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const matrixColorHex = getMatrixColorHex(state);
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const fxMeta = getVialRgbEffectMeta(state.matrix.mode);
  const bledOn = state.cfg.bledVal > 0;
  const sledOn = state.cfg.sledVal > 0;
  const bledColors = getLiveBledColors(state);
  const sledColors = getLiveSledColors(state);
  const bledMeta = BLED_MODE_META[state.cfg.bledMode] || BLED_MODE_META[0];
  const sledMeta = SLED_MODE_META[state.cfg.sledMode] || SLED_MODE_META[0];
  const bledColorObj = AUX_COLORS.find((c) => c.id === state.cfg.bledColor) || AUX_COLORS[5];
  const sledColorObj = AUX_COLORS.find((c) => c.id === state.cfg.sledColor) || AUX_COLORS[0];

  const usbDisabledAttr = conn ? "" : `disabled title="Connect via USB cable or enable Demo mode"`;
  const fxColorDisabled = !conn || !fxMeta.usesColor;
  const fxSpeedDisabled = !conn || !fxMeta.usesSpeed;
  const fxColorTitle = !conn ? "Connect via USB cable or enable Demo mode" : (fxMeta.colorHint || "");
  const fxSpeedTitle = !conn ? "Connect via USB cable or enable Demo mode" : (fxMeta.speedHint || "");

  const bledColorDisabled = !conn || !bledMeta.usesColor;
  const bledSpeedDisabled = !conn || !bledMeta.usesSpeed;
  const sledColorDisabled = !conn || !sledMeta.usesColor;
  const sledSpeedDisabled = !conn || !sledMeta.usesSpeed;

  const fxSaveBadge = getSaveBadgeMeta(conn, state.matrix.saveState);
  const auxSaveBadge = getSaveBadgeMeta(conn, state.cfgSaveState);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Effects &amp; LED</h1>
        <p class="page-desc">Main RGB matrix via VialRGB + 0x0A safe toggle, plus Type-C (BLED) and Cat strip (SLED) in ext_cfg</p>
      </div>
      <span class="quiet-tag mono">VialRGB · ${effects.length} modes</span>
    </div>

    ${renderOfflineBanner(state)}

    <!-- Main Matrix Effect -->
    <section class="card stack-16">
      <div class="card-head" style="margin-bottom:0">
        <div>
          <h2 class="card-title">Main matrix effect</h2>
          <div class="card-sub">Enumerated from firmware via VialRGB (0x07..0x09) · Auto-saves to EEPROM on change · Matrix On/Off via 0x0A preserves indicators</div>
        </div>
        <div class="row-8">
          <span class="quiet-tag ${fxSaveBadge.cls} mono" id="fxSaveBadge">${fxSaveBadge.text}</span>
          <span class="text-secondary mono">Matrix LEDs</span>
          <button class="switch ${matrixOn ? "on" : ""}" id="fxMatrixToggle" type="button" role="switch" aria-checked="${matrixOn}" ${usbDisabledAttr}></button>
        </div>
      </div>

      <div id="fxMatrixPreview" class="effect-preview-matrix" aria-label="Live matrix effect preview">
        ${Array.from({ length: 48 }, (_, i) => `<div class="effect-cell" data-fx-cell="${i}"></div>`).join("")}
      </div>

      ${fxMeta.isDirect ? `
        <div class="inline-notice" id="fxDirectNotice" role="status">
          <span><strong>Direct Control (#1)</strong> — ${fxMeta.note}</span>
          <span class="quiet-tag mono">External USB stream only</span>
        </div>
      ` : ""}

      <div class="split-2">
        <div class="stack-12">
          <div class="stack-8">
            <label class="text-secondary" for="fxSelect">Effect mode (${effects.length} compiled)</label>
            <select id="fxSelect" class="select-box" style="width:100%;" ${usbDisabledAttr}>
              ${effects.map((f) => `<option value="${f.id}" ${f.id === state.matrix.mode ? "selected" : ""}>#${f.id} — ${f.name}${f.id === 1 ? " (External USB stream)" : ""}</option>`).join("")}
            </select>
          </div>

          <div class="stack-8 ${!fxMeta.usesColor ? "control-gated" : ""}" id="fxColorBlock">
            <div class="field-row">
              <span class="text-secondary">Base hue / saturation</span>
              <div class="row-8">
                <input id="fxColorPicker" type="color" value="${matrixColorHex}" style="width:32px;height:32px;border-radius:6px;border:1px solid var(--hairline-strong);padding:0;background:transparent;" ${fxColorDisabled ? "disabled" : ""} ${fxColorTitle ? `title="${fxColorTitle}"` : ""} />
                <span id="fxColorHex" class="mono" style="font-size:12px;">${fxMeta.usesColor ? matrixColorHex : "Unused"}</span>
              </div>
            </div>
            ${!fxMeta.usesColor ? `<div class="text-muted" id="fxColorHint">${fxMeta.colorHint}</div>` : ""}
          </div>
        </div>

        <div class="stack-12">
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Brightness</span>
              <span id="fxBrightVal" class="mono" style="font-size:12px;">${state.matrix.val} / ${maxBri}</span>
            </div>
            <input id="fxBright" type="range" min="0" max="${maxBri}" value="${state.matrix.val}" ${usbDisabledAttr} />
          </div>

          <div class="stack-8 ${!fxMeta.usesSpeed ? "control-gated" : ""}" id="fxSpeedBlock">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="fxSpeedVal" class="mono" style="font-size:12px;">${fxMeta.usesSpeed ? `${state.matrix.speed} / 255` : "Unused"}</span>
            </div>
            <input id="fxSpeed" type="range" min="0" max="255" value="${state.matrix.speed}" ${fxSpeedDisabled ? "disabled" : ""} ${fxSpeedTitle ? `title="${fxSpeedTitle}"` : ""} />
            ${!fxMeta.usesSpeed ? `<div class="text-muted" id="fxSpeedHint">${fxMeta.speedHint}</div>` : ""}
          </div>
        </div>
      </div>
    </section>

    <!-- BLED & SLED Auxiliary Zones -->
    <section class="split-2">
      <!-- BLED (2 LED Type-C) -->
      <div class="card stack-16">
        <div class="card-head" style="margin-bottom:0">
          <div>
            <h2 class="card-title">BLED — Type-C edge (2 LED)</h2>
            <div class="card-sub">Rear USB-C edge strip · bled_val = 0 turns off</div>
          </div>
          <div class="row-8">
            <span class="quiet-tag ${auxSaveBadge.cls} mono" data-aux-save-badge="1">${auxSaveBadge.text}</span>
            <button class="switch ${bledOn ? "on" : ""}" id="bledSwitch" type="button" role="switch" aria-checked="${bledOn}" ${usbDisabledAttr}></button>
          </div>
        </div>

        <div class="led-preview-strip">
          <span class="mono" style="font-size:11px;color:#8b8b93;margin-right:6px;">USB-C</span>
          ${bledColors.map((c) => `<div class="led-node" style="background:${c};opacity:${bledOn ? Math.max(0.25, state.cfg.bledVal / maxBri) : 0.2};"></div>`).join("")}
        </div>

        <div class="stack-8">
          <span class="text-secondary">Mode</span>
          <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(4,1fr);">
            ${BLED_MODES.map((m, idx) => `<button class="seg-btn ${state.cfg.bledMode === idx ? "active" : ""}" data-bled-mode="${idx}" type="button" ${usbDisabledAttr}>${m}</button>`).join("")}
          </div>
        </div>

        <div class="stack-8 ${!bledMeta.usesColor ? "control-gated" : ""}">
          <div class="field-row">
            <span class="text-secondary">Color (8 hardware presets: 1..8)</span>
            <span class="mono text-muted">${bledMeta.usesColor ? bledColorObj.name : "Unused"}</span>
          </div>
          <div class="swatch-grid">
            ${BLED_COLORS.map((c) => `
              <button class="swatch-btn ${state.cfg.bledColor === c.id ? "active" : ""}" data-bled-col="${c.id}" style="background:${c.hex}" title="${bledColorDisabled ? (bledMeta.colorHint || "Connect via USB cable") : c.name}" type="button" ${bledColorDisabled ? "disabled" : ""}></button>
            `).join("")}
          </div>
          ${!bledMeta.usesColor ? `<div class="text-muted">${bledMeta.colorHint}</div>` : ""}
        </div>

        <div class="split-2">
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Brightness</span>
              <span id="bledValLabel" class="mono text-muted">${state.cfg.bledVal} / ${maxBri}</span>
            </div>
            <input id="bledValRange" type="range" min="0" max="${maxBri}" value="${state.cfg.bledVal}" ${usbDisabledAttr} />
          </div>
          <div class="stack-8 ${!bledMeta.usesSpeed ? "control-gated" : ""}">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="bledSpeedLabel" class="mono text-muted">${bledMeta.usesSpeed ? `${state.cfg.bledSpeed} / 255` : "Unused"}</span>
            </div>
            <input id="bledSpeedRange" type="range" min="0" max="255" value="${state.cfg.bledSpeed}" ${bledSpeedDisabled ? "disabled" : ""} ${!bledMeta.usesSpeed ? `title="${bledMeta.speedHint}"` : usbDisabledAttr} />
            ${!bledMeta.usesSpeed ? `<div class="text-muted">${bledMeta.speedHint}</div>` : ""}
          </div>
        </div>
      </div>

      <!-- SLED (5 LED Cat strip) -->
      <div class="card stack-16">
        <div class="card-head" style="margin-bottom:0">
          <div>
            <h2 class="card-title">SLED — Cat strip (5 LED)</h2>
            <div class="card-sub">Front-right cat badge · sled_val = 0 turns off</div>
          </div>
          <div class="row-8">
            <span class="quiet-tag ${auxSaveBadge.cls} mono" data-aux-save-badge="1">${auxSaveBadge.text}</span>
            <button class="switch ${sledOn ? "on" : ""}" id="sledSwitch" type="button" role="switch" aria-checked="${sledOn}" ${usbDisabledAttr}></button>
          </div>
        </div>

        <div class="led-preview-strip">
          <span style="color:var(--kb-detail);display:grid;place-items:center;margin-right:6px;" title="SLED cat badge">${catKnobSvg(18)}</span>
          ${sledColors.map((c) => `<div class="led-node" style="background:${c};opacity:${sledOn ? Math.max(0.25, state.cfg.sledVal / maxBri) : 0.2};"></div>`).join("")}
        </div>

        <div class="stack-8">
          <span class="text-secondary">Mode</span>
          <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(5,1fr);">
            ${SLED_MODES.map((m, idx) => `<button class="seg-btn ${state.cfg.sledMode === idx ? "active" : ""}" data-sled-mode="${idx}" type="button" ${usbDisabledAttr}>${m}</button>`).join("")}
          </div>
        </div>

        <div class="stack-8 ${!sledMeta.usesColor ? "control-gated" : ""}">
          <div class="field-row">
            <span class="text-secondary">Color (Rainbow 0 + 8 presets: 1..8)</span>
            <span class="mono text-muted">${sledMeta.usesColor ? sledColorObj.name : "Unused"}</span>
          </div>
          <div class="row-8" style="gap:6px;">
            <button class="btn btn-sm ${state.cfg.sledColor === 0 ? "is-active" : ""}" data-sled-col="0" type="button" ${sledColorDisabled ? "disabled" : ""} ${!sledMeta.usesColor ? `title="${sledMeta.colorHint}"` : usbDisabledAttr}>Rainbow</button>
            <div class="swatch-grid" style="flex:1;">
              ${SLED_SOLID_COLORS.map((c) => `
                <button class="swatch-btn ${state.cfg.sledColor === c.id ? "active" : ""}" data-sled-col="${c.id}" style="background:${c.hex}" title="${sledColorDisabled ? (sledMeta.colorHint || "Connect via USB cable") : c.name}" type="button" ${sledColorDisabled ? "disabled" : ""}></button>
              `).join("")}
            </div>
          </div>
          ${!sledMeta.usesColor ? `<div class="text-muted">${sledMeta.colorHint}</div>` : ""}
        </div>

        <div class="split-2">
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Brightness</span>
              <span id="sledValLabel" class="mono text-muted">${state.cfg.sledVal} / ${maxBri}</span>
            </div>
            <input id="sledValRange" type="range" min="0" max="${maxBri}" value="${state.cfg.sledVal}" ${usbDisabledAttr} />
          </div>
          <div class="stack-8 ${!sledMeta.usesSpeed ? "control-gated" : ""}">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="sledSpeedLabel" class="mono text-muted">${sledMeta.usesSpeed ? `${state.cfg.sledSpeed} / 255` : "Unused"}</span>
            </div>
            <input id="sledSpeedRange" type="range" min="0" max="255" value="${state.cfg.sledSpeed}" ${sledSpeedDisabled ? "disabled" : ""} ${!sledMeta.usesSpeed ? `title="${sledMeta.speedHint}"` : usbDisabledAttr} />
            ${!sledMeta.usesSpeed ? `<div class="text-muted">${sledMeta.speedHint}</div>` : ""}
          </div>
        </div>
      </div>
    </section>

    <section class="card card-compact">
      <div class="field-row" style="flex-wrap:wrap;gap:12px;">
        <div>
          <h3 class="card-title">External flash expansion reserve</h3>
          <div class="card-sub" style="margin-top:4px;max-width:72ch;">
            ${HW_SPEC.extReservedKb} KB remains unallocated on ${HW_SPEC.extFlashName} (JEDEC ${HW_SPEC.extFlashJedec}) after the ${HW_SPEC.extEepromKb} KB wear-leveling EEPROM and ${HW_SPEC.extPerKeyKb} KB Per-Key table.
          </div>
        </div>
        <span class="quiet-tag mono">${HW_SPEC.extReservedKb} KB free</span>
      </div>
    </section>
  `;
}

export function patchEffectsSaveDom(state) {
  const conn = isConnected(state);
  const fxBadge = document.getElementById("fxSaveBadge");
  if (fxBadge) {
    const m = getSaveBadgeMeta(conn, state.matrix.saveState);
    fxBadge.className = `quiet-tag ${m.cls} mono`;
    fxBadge.textContent = m.text;
  }
  const auxMeta = getSaveBadgeMeta(conn, state.cfgSaveState);
  document.querySelectorAll("[data-aux-save-badge]").forEach((el) => {
    el.className = `quiet-tag ${auxMeta.cls} mono`;
    el.textContent = auxMeta.text;
  });
}

// Simulated key hits for reactive / splash / heatmap preview cells (col, row, period, phase).
const SIM_HITS = [
  { c: 3, r: 1, period: 20, phase: 0 },
  { c: 7, r: 0, period: 23, phase: 7 },
  { c: 11, r: 2, period: 19, phase: 12 },
  { c: 14, r: 1, period: 25, phase: 4 },
  { c: 5, r: 2, period: 21, phase: 15 },
];

export function updateFxAnimationFrame(state, tick) {
  const cells = document.querySelectorAll("#fxMatrixPreview .effect-cell");
  if (!cells.length) return;

  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  if (!matrixOn || state.matrix.val === 0) {
    cells.forEach((cell) => { cell.style.background = "#1e1e21"; });
    return;
  }

  const baseHex = getMatrixColorHex(state);
  const base = hexToHsv(baseHex);
  const brightScale = Math.max(0.08, state.matrix.val / maxBri);
  const spd = 0.35 + (state.matrix.speed / 255) * 2.4;
  const id = state.matrix.mode;
  const t = tick * spd;

  cells.forEach((cell, idx) => {
    const col = idx % 16;
    const row = Math.floor(idx / 16);
    const dx = col - 7.5;
    const dy = (row - 1) * 2.4;
    let hex = "#1b1b1e";

    switch (id) {
      case 1: // Direct (external USB stream only — dark without host frames)
        hex = "#1a1a1d";
        break;
      case 2: // Solid Color
        hex = hsvToHex(base.h, base.s, Math.round(95 * brightScale));
        break;
      case 6: { // Breathing
        const wave = 0.16 + 0.84 * (0.5 + 0.5 * Math.sin(t * 0.14));
        hex = hsvToHex(base.h, base.s, Math.round(95 * wave * brightScale));
        break;
      }
      case 13: // Cycle All
        hex = hsvToHex(t * 5, 82, Math.round(92 * brightScale));
        break;
      case 14: // Cycle Left Right
        hex = hsvToHex(col * 22 - t * 6, 82, Math.round(92 * brightScale));
        break;
      case 15: // Cycle Up Down
        hex = hsvToHex(row * 68 - t * 6, 82, Math.round(92 * brightScale));
        break;
      case 16: // Rainbow Moving Chevron
        hex = hsvToHex(col * 18 + Math.abs(row - 1) * 38 - t * 6, 82, Math.round(92 * brightScale));
        break;
      case 17: { // Cycle Out In
        const dist = Math.hypot(dx, dy);
        hex = hsvToHex(dist * 30 + t * 6, 82, Math.round(92 * brightScale));
        break;
      }
      case 18: { // Cycle Out In Dual
        const d1 = Math.hypot(col - 3.5, dy);
        const d2 = Math.hypot(col - 11.5, dy);
        hex = hsvToHex(Math.min(d1, d2) * 38 + t * 6, 82, Math.round(92 * brightScale));
        break;
      }
      case 19: { // Cycle Pinwheel
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        hex = hsvToHex(ang + t * 8, 82, Math.round(92 * brightScale));
        break;
      }
      case 20: { // Cycle Spiral
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const dist = Math.hypot(dx, dy);
        hex = hsvToHex(ang + dist * 24 - t * 7, 82, Math.round(92 * brightScale));
        break;
      }
      case 21: { // Dual Beacon (anchored to base.h)
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const beam = Math.sin(((ang * 2) - t * 10) * (Math.PI / 180));
        const hue = base.h + beam * 75;
        const v = 42 + 53 * (0.5 + 0.5 * beam);
        hex = hsvToHex(hue, base.s, Math.round(v * brightScale));
        break;
      }
      case 22: { // Rainbow Beacon
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const beam = 0.5 + 0.5 * Math.cos((ang - t * 9) * (Math.PI / 180));
        hex = hsvToHex(ang + t * 6, 85, Math.round((30 + 65 * beam) * brightScale));
        break;
      }
      case 24: { // Raindrops (base.h + quantized offsets)
        const slot = Math.floor((t * 0.45 + idx * 0.73));
        const hash = ((idx * 37 + slot * 17) % 13);
        const dropHue = base.h + (hash - 6) * 28;
        const phase = 1 - ((t * 0.45 + idx * 0.73) % 1);
        const active = hash < 4 ? (0.35 + 0.65 * phase) : 0.16;
        hex = hsvToHex(dropHue, Math.max(45, base.s), Math.round(92 * active * brightScale));
        break;
      }
      case 29: { // Typing Heatmap (fixed decay speed, blue -> cyan -> green -> yellow -> red)
        let heat = 0;
        for (const h of SIM_HITS) {
          const age = (tick + h.phase) % h.period;
          const dist = Math.hypot(col - h.c, (row - h.r) * 1.4);
          if (dist < 2.8) {
            const decay = Math.max(0, 1 - age / 14);
            heat = Math.max(heat, decay * (1 - dist / 3.0));
          }
        }
        if (heat < 0.05) {
          hex = "#1b1c22";
        } else {
          const hue = 230 * (1 - Math.min(1, heat));
          hex = hsvToHex(hue, 88, Math.round((30 + 65 * heat) * brightScale));
        }
        break;
      }
      case 31: { // Solid Reactive Simple (dark background, key lights & fades)
        let glow = 0;
        for (const h of SIM_HITS) {
          if (col === h.c && row === h.r) {
            const age = (t * 0.8 + h.phase) % h.period;
            glow = Math.max(glow, Math.max(0, 1 - age / 9));
          }
        }
        hex = glow > 0.04
          ? hsvToHex(base.h, base.s, Math.round(95 * glow * brightScale))
          : "#1d1d21";
        break;
      }
      case 32: { // Solid Reactive (lit base.h, hue shifts on press and decays back)
        let hit = 0;
        for (const h of SIM_HITS) {
          if (col === h.c && row === h.r) {
            const age = (t * 0.8 + h.phase) % h.period;
            hit = Math.max(hit, Math.max(0, 1 - age / 9));
          }
        }
        hex = hsvToHex(base.h + hit * 130, base.s, Math.round((78 + 18 * hit) * brightScale));
        break;
      }
      case 40: { // Multisplash (expanding color ripples from simulated hits)
        let bestWave = 0;
        let bestHue = base.h;
        for (const h of SIM_HITS) {
          const age = (t * 0.9 + h.phase) % h.period;
          const radius = age * 0.75;
          const dist = Math.hypot(col - h.c, (row - h.r) * 1.6);
          const ring = Math.max(0, 1 - Math.abs(dist - radius) * 0.65) * Math.max(0, 1 - age / 14);
          if (ring > bestWave) {
            bestWave = ring;
            bestHue = base.h + dist * 26 + h.phase * 14;
          }
        }
        hex = bestWave > 0.05
          ? hsvToHex(bestHue, Math.max(60, base.s), Math.round(95 * bestWave * brightScale))
          : "#1b1b1f";
        break;
      }
      default:
        hex = hsvToHex(base.h, base.s, Math.round(88 * brightScale));
        break;
    }
    cell.style.background = hex;
  });
}

export function bindEffects(app) {
  const { state } = app;
  bindOfflineBanner(app);
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;

  document.getElementById("fxMatrixToggle").onclick = () => {
    const next = state.matrix.flags === LED_FLAG_NONE ? LED_FLAG_ALL : LED_FLAG_NONE;
    app.setMatrixFlags(next, { persist: true });
  };

  document.getElementById("fxSelect").onchange = (e) => {
    state.matrix.mode = Number(e.target.value);
    app.pushVialRgbLive();
    app.scheduleVialRgbAutoSave(380);
    app.renderPage();
  };

  const fxColor = document.getElementById("fxColorPicker");
  fxColor.oninput = (e) => {
    const hex = e.target.value.toUpperCase();
    const { hue, sat } = hexToQmkHs(hex);
    state.matrix.hue = hue;
    state.matrix.sat = sat;
    const hexEl = document.getElementById("fxColorHex");
    if (hexEl) hexEl.textContent = hex;
    state.matrix.saveState = "saving";
    patchEffectsSaveDom(state);
    app.pushVialRgbLiveThrottled();
  };
  fxColor.onchange = () => app.scheduleVialRgbAutoSave(300);

  const fxBright = document.getElementById("fxBright");
  fxBright.oninput = (e) => {
    state.matrix.val = Number(e.target.value);
    document.getElementById("fxBrightVal").textContent = `${state.matrix.val} / ${maxBri}`;
    const navMeta = document.querySelector('[data-nav-meta="effects"]');
    if (navMeta) navMeta.textContent = `${state.matrix.val}`;
    state.matrix.saveState = "saving";
    patchEffectsSaveDom(state);
    app.pushVialRgbLiveThrottled();
  };
  fxBright.onchange = () => app.scheduleVialRgbAutoSave(300);

  const fxSpeed = document.getElementById("fxSpeed");
  fxSpeed.oninput = (e) => {
    state.matrix.speed = Number(e.target.value);
    document.getElementById("fxSpeedVal").textContent = `${state.matrix.speed} / 255`;
    state.matrix.saveState = "saving";
    patchEffectsSaveDom(state);
    app.pushVialRgbLiveThrottled();
  };
  fxSpeed.onchange = () => app.scheduleVialRgbAutoSave(300);

  // BLED controls (auto-save to EEPROM via ext_cfg)
  document.getElementById("bledSwitch").onclick = () => {
    if (state.cfg.bledVal > 0) {
      state.lastNonZeroBledVal = state.cfg.bledVal;
      app.applyCfg({ bledVal: 0 }, { persist: true, toast: "BLED off (bled_val = 0)" });
    } else {
      app.applyCfg({ bledVal: state.lastNonZeroBledVal || maxBri }, { persist: true, toast: "BLED on" });
    }
  };
  document.querySelectorAll("[data-bled-mode]").forEach((b) => {
    b.onclick = () => app.applyCfg({ bledMode: Number(b.dataset.bledMode) }, { persist: true });
  });
  document.querySelectorAll("[data-bled-col]").forEach((b) => {
    b.onclick = () => app.applyCfg({ bledColor: Number(b.dataset.bledCol) }, { persist: true });
  });

  const bledValEl = document.getElementById("bledValRange");
  bledValEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.bledVal = v;
    if (v > 0) state.lastNonZeroBledVal = v;
    document.getElementById("bledValLabel").textContent = `${v} / ${maxBri}`;
    app.applyCfgThrottled({ bledVal: v }, { persist: false });
  };
  bledValEl.onchange = (e) => app.applyCfg({ bledVal: Number(e.target.value) }, { persist: true, rerender: true });

  const bledSpdEl = document.getElementById("bledSpeedRange");
  bledSpdEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.bledSpeed = v;
    document.getElementById("bledSpeedLabel").textContent = `${v} / 255`;
    app.applyCfgThrottled({ bledSpeed: v }, { persist: false });
  };
  bledSpdEl.onchange = (e) => app.applyCfg({ bledSpeed: Number(e.target.value) }, { persist: true, rerender: false });

  // SLED controls (auto-save to EEPROM via ext_cfg)
  document.getElementById("sledSwitch").onclick = () => {
    if (state.cfg.sledVal > 0) {
      state.lastNonZeroSledVal = state.cfg.sledVal;
      app.applyCfg({ sledVal: 0 }, { persist: true, toast: "SLED off (sled_val = 0)" });
    } else {
      app.applyCfg({ sledVal: state.lastNonZeroSledVal || maxBri }, { persist: true, toast: "SLED on" });
    }
  };
  document.querySelectorAll("[data-sled-mode]").forEach((b) => {
    b.onclick = () => app.applyCfg({ sledMode: Number(b.dataset.sledMode) }, { persist: true });
  });
  document.querySelectorAll("[data-sled-col]").forEach((b) => {
    b.onclick = () => app.applyCfg({ sledColor: Number(b.dataset.sledCol) }, { persist: true });
  });

  const sledValEl = document.getElementById("sledValRange");
  sledValEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.sledVal = v;
    if (v > 0) state.lastNonZeroSledVal = v;
    document.getElementById("sledValLabel").textContent = `${v} / ${maxBri}`;
    app.applyCfgThrottled({ sledVal: v }, { persist: false });
  };
  sledValEl.onchange = (e) => app.applyCfg({ sledVal: Number(e.target.value) }, { persist: true, rerender: true });

  const sledSpdEl = document.getElementById("sledSpeedRange");
  sledSpdEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.sledSpeed = v;
    document.getElementById("sledSpeedLabel").textContent = `${v} / 255`;
    app.applyCfgThrottled({ sledSpeed: v }, { persist: false });
  };
  sledSpdEl.onchange = (e) => app.applyCfg({ sledSpeed: Number(e.target.value) }, { persist: true, rerender: false });

  updateFxAnimationFrame(state, 0);
}
