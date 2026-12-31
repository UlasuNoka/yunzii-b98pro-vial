import { AUX_COLORS, BLED_MODES, HW_SPEC, SLED_MODES } from "../../data/firmware_defs.js";
import { hexToHsv, hexToQmkHs, hsvToHex } from "../../data/themes.js";
import { LED_FLAG_ALL, LED_FLAG_NONE } from "../../protocol/proto_fb.js";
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

export function renderEffects(state) {
  const conn = isConnected(state);
  const effects = state.matrix.supportedEffects;
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const matrixColorHex = getMatrixColorHex(state);
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const bledOn = state.cfg.bledVal > 0;
  const sledOn = state.cfg.sledVal > 0;
  const bledColors = getLiveBledColors(state);
  const sledColors = getLiveSledColors(state);
  const bledColorObj = AUX_COLORS.find((c) => c.id === state.cfg.bledColor) || AUX_COLORS[5];
  const sledColorObj = AUX_COLORS.find((c) => c.id === state.cfg.sledColor) || AUX_COLORS[0];
  const usbDisabledAttr = conn ? "" : `disabled title="Connect via USB cable or enable Demo mode"`;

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
          <div class="card-sub">Enumerated from firmware via VialRGB (0x07..0x09) · Matrix On/Off via 0xFB 0x0A preserves indicators</div>
        </div>
        <div class="row-8">
          <span class="text-secondary mono">Matrix LEDs</span>
          <button class="switch ${matrixOn ? "on" : ""}" id="fxMatrixToggle" type="button" role="switch" aria-checked="${matrixOn}" ${usbDisabledAttr}></button>
          <button class="btn btn-sm btn-primary" id="fxSaveBtn" type="button" ${usbDisabledAttr}>Save to EEPROM</button>
        </div>
      </div>

      <div id="fxMatrixPreview" class="effect-preview-matrix" aria-label="Live matrix effect preview">
        ${Array.from({ length: 48 }, (_, i) => `<div class="effect-cell" data-fx-cell="${i}"></div>`).join("")}
      </div>

      <div class="split-2">
        <div class="stack-12">
          <div class="stack-8">
            <label class="text-secondary" for="fxSelect">Effect mode (${effects.length} compiled)</label>
            <select id="fxSelect" class="select-box" style="width:100%;" ${usbDisabledAttr}>
              ${effects.map((f) => `<option value="${f.id}" ${f.id === state.matrix.mode ? "selected" : ""}>#${f.id} — ${f.name}</option>`).join("")}
            </select>
          </div>

          <div class="field-row">
            <span class="text-secondary">Base hue / saturation</span>
            <div class="row-8">
              <input id="fxColorPicker" type="color" value="${matrixColorHex}" style="width:32px;height:32px;border-radius:6px;border:1px solid var(--hairline-strong);padding:0;background:transparent;" ${usbDisabledAttr} />
              <span id="fxColorHex" class="mono" style="font-size:12px;">${matrixColorHex}</span>
            </div>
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

          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="fxSpeedVal" class="mono" style="font-size:12px;">${state.matrix.speed} / 255</span>
            </div>
            <input id="fxSpeed" type="range" min="0" max="255" value="${state.matrix.speed}" ${usbDisabledAttr} />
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
          <button class="switch ${bledOn ? "on" : ""}" id="bledSwitch" type="button" role="switch" aria-checked="${bledOn}" ${usbDisabledAttr}></button>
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

        <div class="stack-8">
          <div class="field-row">
            <span class="text-secondary">Color (8 hardware presets: 1..8)</span>
            <span class="mono text-muted">${bledColorObj.name}</span>
          </div>
          <div class="swatch-grid">
            ${BLED_COLORS.map((c) => `
              <button class="swatch-btn ${state.cfg.bledColor === c.id ? "active" : ""}" data-bled-col="${c.id}" style="background:${c.hex}" title="${c.name}" type="button" ${usbDisabledAttr}></button>
            `).join("")}
          </div>
        </div>

        <div class="split-2">
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Brightness</span>
              <span id="bledValLabel" class="mono text-muted">${state.cfg.bledVal} / ${maxBri}</span>
            </div>
            <input id="bledValRange" type="range" min="0" max="${maxBri}" value="${state.cfg.bledVal}" ${usbDisabledAttr} />
          </div>
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="bledSpeedLabel" class="mono text-muted">${state.cfg.bledSpeed} / 255</span>
            </div>
            <input id="bledSpeedRange" type="range" min="0" max="255" value="${state.cfg.bledSpeed}" ${usbDisabledAttr} />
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
          <button class="switch ${sledOn ? "on" : ""}" id="sledSwitch" type="button" role="switch" aria-checked="${sledOn}" ${usbDisabledAttr}></button>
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

        <div class="stack-8">
          <div class="field-row">
            <span class="text-secondary">Color (Rainbow 0 + 8 presets: 1..8)</span>
            <span class="mono text-muted">${sledColorObj.name}</span>
          </div>
          <div class="row-8" style="gap:6px;">
            <button class="btn btn-sm ${state.cfg.sledColor === 0 ? "is-active" : ""}" data-sled-col="0" type="button" ${usbDisabledAttr}>Rainbow</button>
            <div class="swatch-grid" style="flex:1;">
              ${SLED_SOLID_COLORS.map((c) => `
                <button class="swatch-btn ${state.cfg.sledColor === c.id ? "active" : ""}" data-sled-col="${c.id}" style="background:${c.hex}" title="${c.name}" type="button" ${usbDisabledAttr}></button>
              `).join("")}
            </div>
          </div>
        </div>

        <div class="split-2">
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Brightness</span>
              <span id="sledValLabel" class="mono text-muted">${state.cfg.sledVal} / ${maxBri}</span>
            </div>
            <input id="sledValRange" type="range" min="0" max="${maxBri}" value="${state.cfg.sledVal}" ${usbDisabledAttr} />
          </div>
          <div class="stack-8">
            <div class="field-row">
              <span class="text-secondary">Speed</span>
              <span id="sledSpeedLabel" class="mono text-muted">${state.cfg.sledSpeed} / 255</span>
            </div>
            <input id="sledSpeedRange" type="range" min="0" max="255" value="${state.cfg.sledSpeed}" ${usbDisabledAttr} />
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
  const brightScale = state.matrix.val / maxBri;
  const spd = 0.4 + (state.matrix.speed / 255) * 2.2;
  const id = state.matrix.mode;

  cells.forEach((cell, idx) => {
    const col = idx % 16;
    const row = Math.floor(idx / 16);
    let hex = baseHex;
    if (id === 2) {
      // Solid Color
      hex = hsvToHex(base.h, base.s, Math.round(95 * brightScale));
    } else if (id === 6) {
      // Breathing
      const wave = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tick * 0.08 * spd));
      hex = hsvToHex(base.h, base.s, Math.round(95 * wave * brightScale));
    } else if (id >= 13 && id <= 22) {
      // Cycle / Rainbow / Beacon family
      const hue = (tick * 4 * spd + col * 16 + row * 22) % 360;
      hex = hsvToHex(hue, 72, Math.round(92 * brightScale));
    } else if (id === 24) {
      // Raindrops
      const drop = ((idx * 17 + Math.floor(tick * 0.4 * spd)) % 11 === 0) ? 1 : 0.25;
      const hue = (idx * 37 + tick * 2) % 360;
      hex = hsvToHex(hue, 70, Math.round(92 * drop * brightScale));
    } else {
      // Reactive / Heatmap / Multisplash
      const pulse = ((col + row * 5 + Math.floor(tick * 0.35 * spd)) % 9 === 0) ? 1 : 0.26;
      hex = hsvToHex(base.h, base.s, Math.round(95 * pulse * brightScale));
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

  document.getElementById("fxSaveBtn").onclick = () => app.saveVialRgb();

  document.getElementById("fxSelect").onchange = (e) => {
    state.matrix.mode = Number(e.target.value);
    app.pushVialRgbLive();
  };

  document.getElementById("fxColorPicker").oninput = (e) => {
    const hex = e.target.value.toUpperCase();
    const { hue, sat } = hexToQmkHs(hex);
    state.matrix.hue = hue;
    state.matrix.sat = sat;
    const hexEl = document.getElementById("fxColorHex");
    if (hexEl) hexEl.textContent = hex;
    app.pushVialRgbLiveThrottled();
  };

  document.getElementById("fxBright").oninput = (e) => {
    state.matrix.val = Number(e.target.value);
    document.getElementById("fxBrightVal").textContent = `${state.matrix.val} / ${maxBri}`;
    const navMeta = document.querySelector('[data-nav-meta="effects"]');
    if (navMeta) navMeta.textContent = `${state.matrix.val}`;
    app.pushVialRgbLiveThrottled();
  };

  document.getElementById("fxSpeed").oninput = (e) => {
    state.matrix.speed = Number(e.target.value);
    document.getElementById("fxSpeedVal").textContent = `${state.matrix.speed} / 255`;
    app.pushVialRgbLiveThrottled();
  };

  // BLED controls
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

  // SLED controls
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
