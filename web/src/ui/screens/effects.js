import {
  AUX_COLORS,
  BLED_MODES,
  BLED_MODE_META,
  HW_SPEC,
  SLED_MODES,
  SLED_MODE_META,
} from "../../data/firmware_defs.js";
import { hexToQmkHs } from "../../data/themes.js";
import { LED_FLAG_ALL, LED_FLAG_NONE } from "../../protocol/proto_fb.js";
import { getVialRgbEffectMeta } from "../../protocol/vialrgb.js";
import {
  getMatrixColorHex,
  isConnected,
} from "../../state/store.js";
import { bindOfflineBanner, renderOfflineBanner } from "../chrome.js";
import {
  FX_KEY_COUNT,
  applyAuxBarFrames,
  applyBoardLedFrame,
  computeBledFrame,
  computeMatrixKeyFrame,
  computeSledFrame,
} from "../fx_preview.js";
import { catKnobSvg } from "../icons.js";
import { renderKeyboardMarkup } from "../keyboard_view.js";

const BLED_COLORS = AUX_COLORS.filter((c) => c.id >= 1); // 1..8 (no Rainbow for BLED)
const SLED_SOLID_COLORS = AUX_COLORS.filter((c) => c.id >= 1); // 1..8 alongside Rainbow (0)
const FX_FRAME_BUF = new Uint8Array(FX_KEY_COUNT * 3);
const FX_LAST_CACHE = new Int32Array(FX_KEY_COUNT);
let fxCachedKeyEls = null;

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
  const bledFrame = computeBledFrame(state, 0);
  const sledFrame = computeSledFrame(state, 0);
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
  const activeLayer = state.telemetry?.activeLayer ?? 0;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Effects &amp; LED</h1>
        <p class="page-desc">Main RGB matrix via VialRGB + 0x0A safe toggle, plus frosted Type-C (BLED) and Cat strip (SLED) in ext_cfg</p>
      </div>
      <span class="quiet-tag mono">VialRGB · ${effects.length} modes</span>
    </div>

    ${renderOfflineBanner(state)}

    <!-- Main Matrix Effect on physical B98 PRO model -->
    <section class="card stack-12">
      <div class="card-head" style="margin-bottom:0;flex-wrap:wrap;">
        <div>
          <h2 class="card-title">Main matrix effect</h2>
          <div class="card-sub">Live QMK reconstruction on the B98 PRO layout (Layer ${activeLayer} keymap · global effect only) · Auto-saves to EEPROM</div>
        </div>
        <div class="row-8">
          <div class="seg">
            <button class="seg-btn ${state.fxViewMode === "keycaps" ? "active" : ""}" data-fx-view="keycaps" type="button">Keycaps + LED</button>
            <button class="seg-btn ${state.fxViewMode === "dim" ? "active" : ""}" data-fx-view="dim" type="button">Dimmed plate</button>
          </div>
          <span class="quiet-tag ${fxSaveBadge.cls} mono" id="fxSaveBadge">${fxSaveBadge.text}</span>
          <span class="text-secondary mono">Matrix LEDs</span>
          <button class="switch ${matrixOn ? "on" : ""}" id="fxMatrixToggle" type="button" role="switch" aria-checked="${matrixOn}" ${usbDisabledAttr}></button>
        </div>
      </div>

      ${renderKeyboardMarkup(state, {
        interactive: false,
        dimPlate: state.fxViewMode === "dim",
        showLed: false,
        mode: "effects",
        labelSource: "keymap",
        keymapLayer: activeLayer,
      })}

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

    <!-- BLED & SLED Frosted Auxiliary Zones -->
    <section class="split-2">
      <!-- BLED (2 LED Type-C) -->
      <div class="card stack-16">
        <div class="card-head" style="margin-bottom:0">
          <div>
            <h2 class="card-title">BLED — Type-C edge (2 LED)</h2>
            <div class="card-sub">Frosted rear USB-C diffuser · bled_val = 0 turns off</div>
          </div>
          <div class="row-8">
            <span class="quiet-tag ${auxSaveBadge.cls} mono" data-aux-save-badge="1">${auxSaveBadge.text}</span>
            <button class="switch ${bledOn ? "on" : ""}" id="bledSwitch" type="button" role="switch" aria-checked="${bledOn}" ${usbDisabledAttr}></button>
          </div>
        </div>

        <div class="led-preview-strip">
          <span class="mono" style="font-size:11px;color:#8b8b93;">USB-C</span>
          <div class="led-frosted-bar" data-bled-bar="1" style="background:${bledFrame.gradient};box-shadow:${bledFrame.lit ? `0 0 10px ${bledFrame.glow}, inset 0 1px 1px rgba(255,255,255,0.34)` : "inset 0 1px 2px rgba(0,0,0,0.45)"};"></div>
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
            <div class="card-sub">Frosted front-right cat diffuser · sled_val = 0 turns off</div>
          </div>
          <div class="row-8">
            <span class="quiet-tag ${auxSaveBadge.cls} mono" data-aux-save-badge="1">${auxSaveBadge.text}</span>
            <button class="switch ${sledOn ? "on" : ""}" id="sledSwitch" type="button" role="switch" aria-checked="${sledOn}" ${usbDisabledAttr}></button>
          </div>
        </div>

        <div class="led-preview-strip">
          <span style="color:var(--kb-detail);display:grid;place-items:center;" title="SLED cat badge">${catKnobSvg(18)}</span>
          <div class="led-frosted-bar" data-sled-bar="1" style="background:${sledFrame.gradient};box-shadow:${sledFrame.lit ? `0 0 10px ${sledFrame.glow}, inset 0 1px 1px rgba(255,255,255,0.34)` : "inset 0 1px 2px rgba(0,0,0,0.45)"};"></div>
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

/**
 * Targeted in-place update when hardware key combos change brightness, color, speed,
 * or toggles while Effects & LED is open (without interrupting active slider drags).
 */
export function patchEffectsLiveDom(state) {
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;
  const active = document.activeElement;
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const fxMeta = getVialRgbEffectMeta(state.matrix.mode);
  const matrixColorHex = getMatrixColorHex(state);

  const matSw = document.getElementById("fxMatrixToggle");
  if (matSw) {
    matSw.classList.toggle("on", matrixOn);
    matSw.setAttribute("aria-checked", String(matrixOn));
  }
  const fxSel = document.getElementById("fxSelect");
  if (fxSel && active !== fxSel && Number(fxSel.value) !== state.matrix.mode) {
    fxSel.value = String(state.matrix.mode);
  }
  const fxCol = document.getElementById("fxColorPicker");
  if (fxCol && active !== fxCol && fxCol.value.toUpperCase() !== matrixColorHex) {
    fxCol.value = matrixColorHex;
  }
  const fxColHex = document.getElementById("fxColorHex");
  if (fxColHex && fxMeta.usesColor) fxColHex.textContent = matrixColorHex;

  const fxBri = document.getElementById("fxBright");
  if (fxBri && active !== fxBri) fxBri.value = String(state.matrix.val);
  const fxBriVal = document.getElementById("fxBrightVal");
  if (fxBriVal) fxBriVal.textContent = `${state.matrix.val} / ${maxBri}`;

  const fxSpd = document.getElementById("fxSpeed");
  if (fxSpd && active !== fxSpd) fxSpd.value = String(state.matrix.speed);
  const fxSpdVal = document.getElementById("fxSpeedVal");
  if (fxSpdVal && fxMeta.usesSpeed) fxSpdVal.textContent = `${state.matrix.speed} / 255`;

  const bledOn = state.cfg.bledVal > 0;
  const bledSw = document.getElementById("bledSwitch");
  if (bledSw) {
    bledSw.classList.toggle("on", bledOn);
    bledSw.setAttribute("aria-checked", String(bledOn));
  }
  document.querySelectorAll("[data-bled-mode]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.bledMode) === state.cfg.bledMode);
  });
  document.querySelectorAll("[data-bled-col]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.bledCol) === state.cfg.bledColor);
  });
  const bledVal = document.getElementById("bledValRange");
  if (bledVal && active !== bledVal) bledVal.value = String(state.cfg.bledVal);
  const bledValLbl = document.getElementById("bledValLabel");
  if (bledValLbl) bledValLbl.textContent = `${state.cfg.bledVal} / ${maxBri}`;
  const bledSpd = document.getElementById("bledSpeedRange");
  if (bledSpd && active !== bledSpd) bledSpd.value = String(state.cfg.bledSpeed);
  const bledSpdLbl = document.getElementById("bledSpeedLabel");
  if (bledSpdLbl && (BLED_MODE_META[state.cfg.bledMode]?.usesSpeed)) {
    bledSpdLbl.textContent = `${state.cfg.bledSpeed} / 255`;
  }

  const sledOn = state.cfg.sledVal > 0;
  const sledSw = document.getElementById("sledSwitch");
  if (sledSw) {
    sledSw.classList.toggle("on", sledOn);
    sledSw.setAttribute("aria-checked", String(sledOn));
  }
  document.querySelectorAll("[data-sled-mode]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.sledMode) === state.cfg.sledMode);
  });
  document.querySelectorAll("[data-sled-col]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.sledCol) === state.cfg.sledColor);
  });
  const sledVal = document.getElementById("sledValRange");
  if (sledVal && active !== sledVal) sledVal.value = String(state.cfg.sledVal);
  const sledValLbl = document.getElementById("sledValLabel");
  if (sledValLbl) sledValLbl.textContent = `${state.cfg.sledVal} / ${maxBri}`;
  const sledSpd = document.getElementById("sledSpeedRange");
  if (sledSpd && active !== sledSpd) sledSpd.value = String(state.cfg.sledSpeed);
  const sledSpdLbl = document.getElementById("sledSpeedLabel");
  if (sledSpdLbl && (SLED_MODE_META[state.cfg.sledMode]?.usesSpeed)) {
    sledSpdLbl.textContent = `${state.cfg.sledSpeed} / 255`;
  }
}

export function updateFxAnimationFrame(state, timeMs = 0) {
  if (!fxCachedKeyEls || !fxCachedKeyEls.length || !fxCachedKeyEls[0].isConnected) {
    fxCachedKeyEls = Array.from(document.querySelectorAll("#kbFrameEl .kb-key"));
    FX_LAST_CACHE.fill(-1);
  }
  if (fxCachedKeyEls.length) {
    computeMatrixKeyFrame(state, timeMs, FX_FRAME_BUF);
    applyBoardLedFrame(fxCachedKeyEls, FX_FRAME_BUF, state.fxViewMode === "dim", FX_LAST_CACHE);
  }
  applyAuxBarFrames(state, timeMs);
}

export function bindEffects(app) {
  const { state } = app;
  bindOfflineBanner(app);
  const maxBri = state.info?.maxBrightness ?? HW_SPEC.maxBrightness;

  fxCachedKeyEls = Array.from(document.querySelectorAll("#kbFrameEl .kb-key"));
  FX_LAST_CACHE.fill(-1);
  app.registerPageCleanup(() => { fxCachedKeyEls = null; });

  document.querySelectorAll("[data-fx-view]").forEach((b) => {
    b.onclick = () => {
      state.fxViewMode = b.dataset.fxView;
      app.renderPage();
    };
  });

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
