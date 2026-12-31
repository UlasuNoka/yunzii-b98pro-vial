import { IND_MODE_NAMES, IND_PRESETS, REACT_MODE_NAMES } from "../../data/firmware_defs.js";
import { hexToRgb, readableInk, rgbToHex } from "../../data/themes.js";
import { IND_COLOR_CUSTOM } from "../../protocol/proto_fb.js";
import { getIndColorHex, isConnected } from "../../state/store.js";
import { bindOfflineBanner, renderOfflineBanner } from "../chrome.js";

const LOW_BAT_DIM_FACTOR = 0x38 / 0xC8; // Exact firmware dimming ratio (0.28)

function computeLowBatHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * LOW_BAT_DIM_FACTOR, g * LOW_BAT_DIM_FACTOR, b * LOW_BAT_DIM_FACTOR);
}

function getIndBadgeMeta(conn, saveState) {
  if (!conn) return { text: "Offline draft", cls: "" };
  if (saveState === "saving") return { text: "Saving…", cls: "warn" };
  if (saveState === "error") return { text: "Save failed", cls: "warn" };
  return { text: "Saved in EEPROM", cls: "ok" };
}

export function renderIndicators(state) {
  const conn = isConnected(state);
  const indHex = getIndColorHex(state);
  const dimmedHex = computeLowBatHex(indHex);
  const activePreset = state.cfg.indColorIdx < IND_PRESETS.length
    ? IND_PRESETS[state.cfg.indColorIdx].name
    : "Custom RGB (0xFF)";
  const badge = getIndBadgeMeta(conn, state.cfgSaveState);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Indicators &amp; Sleep</h1>
        <p class="page-desc">Win/Num Lock indicator visibility, color presets (0 = White .. 7 = Purple / Custom), reactive trigger, and power timers</p>
      </div>
      <span id="indStatusBadge" class="quiet-tag ${badge.cls} mono">${badge.text}</span>
    </div>

    ${renderOfflineBanner(state)}

    <section class="split-7-5">
      <!-- Left: IND_MOD, IND_CLR, REACT_TOG -->
      <div class="stack-16">
        <div class="card stack-12">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h2 class="card-title">Status indicator mode (IND_MOD)</h2>
              <div class="card-sub">Controls Win Lock and Num Lock indicators only</div>
            </div>
          </div>
          <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
            ${IND_MODE_NAMES.map((label, idx) => `
              <button class="seg-btn ${state.cfg.indMode === idx ? "active" : ""}" data-ind-mode="${idx}" type="button">${label}</button>
            `).join("")}
          </div>
          <div class="text-muted" style="line-height:1.45;">
            ${state.cfg.indMode === 0
              ? "Win Lock and Num Lock indicators stay visible alongside active matrix lighting."
              : state.cfg.indMode === 1
                ? "Win Lock and Num Lock indicators hide during typing and appear only while holding Fn."
                : "Win Lock and Num Lock indicators are turned off."}
            Caps Lock uses dedicated hardware pin <span class="mono">B10</span>; Low battery, Pairing/Connecting, Charging, and <span class="mono">EE_CLR</span> are never suppressed.
          </div>
        </div>

        <div class="card stack-16">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h2 class="card-title">Indicator color (IND_CLR)</h2>
              <div class="card-sub">Firmware presets 0 (White) .. 7 (Purple) or custom 24-bit RGB · Active: <span class="mono" id="indPresetName">${activePreset}</span></div>
            </div>
            <div class="row-8">
              <input id="indColorPicker" type="color" value="${indHex}" style="width:30px;height:30px;border-radius:6px;border:1px solid var(--hairline-strong);padding:0;background:transparent;" />
              <input id="indHexInput" class="input-text mono" style="width:92px;height:30px;font-size:12px;" value="${indHex}" maxlength="7" aria-label="Indicator hex color" />
            </div>
          </div>

          <div class="swatch-grid">
            ${IND_PRESETS.map((p) => `
              <button class="swatch-btn ${state.cfg.indColorIdx === p.id ? "active" : ""}" data-ind-preset="${p.id}" style="background:${p.hex}" title="#${p.id} ${p.name} (${p.hex})" type="button"></button>
            `).join("")}
          </div>

          <div class="split-2" style="gap:10px;">
            <div style="padding:10px 12px;border-radius:10px;background:#171719;border:1px solid var(--hairline-strong);" class="stack-8">
              <div class="field-row" style="font-size:12px;color:#d4d4d8;">
                <span>Normal (&gt; 20%)</span>
                <span class="mono" style="color:#8b8b93;">1.00x (0xC8)</span>
              </div>
              <div id="indNormalBar" style="height:10px;border-radius:4px;background:${indHex};"></div>
            </div>
            <div style="padding:10px 12px;border-radius:10px;background:#171719;border:1px solid var(--hairline-strong);" class="stack-8">
              <div class="field-row" style="font-size:12px;color:#d4d4d8;">
                <span>Low battery (&le; 20%)</span>
                <span class="mono" style="color:#e9a23b;">0.28x (0x38/0xC8)</span>
              </div>
              <div id="indDimBar" style="height:10px;border-radius:4px;background:${dimmedHex};"></div>
            </div>
          </div>
        </div>

        <div class="card stack-12">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h2 class="card-title">Reactive key response (REACT_TOG)</h2>
              <div class="card-sub">Defines when reactive RGB triggers on keystroke</div>
            </div>
          </div>
          <div class="field-row" style="flex-wrap:wrap;gap:14px;">
            <div class="stack-8" style="flex:1;min-width:220px;">
              <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
                ${REACT_MODE_NAMES.map((label, idx) => `
                  <button class="seg-btn ${state.cfg.reactMode === idx ? "active" : ""}" data-react-mode="${idx}" type="button">${label}</button>
                `).join("")}
              </div>
              <span class="text-muted">Press and hold the test keycap to preview Release, Press, or Hold Glow behavior.</span>
            </div>
            <button id="reactTestKey" class="test-keycap-btn" type="button">
              <span>Test key</span>
              <span id="reactKeyState" class="mono" style="font-size:10px;opacity:0.75;">Idle</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Sleep Timers + Persistence summary -->
      <div class="stack-16">
        <div class="card stack-16">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h2 class="card-title">Sleep timers</h2>
              <div class="card-sub">0 disables timeout (range 0..255 min in ext_cfg)</div>
            </div>
          </div>

          <div class="stack-8">
            <div class="field-row">
              <div>
                <div style="font-size:13px;font-weight:500;">LED sleep timeout</div>
                <div class="text-muted mono">led_off_min</div>
              </div>
              <span id="ledOffVal" class="mono" style="font-size:13px;">${state.cfg.ledOffMin === 0 ? "Never" : `${state.cfg.ledOffMin} min`}</span>
            </div>
            <input id="ledOffRange" type="range" min="0" max="120" value="${Math.min(120, state.cfg.ledOffMin)}" />
          </div>

          <div class="stack-8">
            <div class="field-row">
              <div>
                <div style="font-size:13px;font-weight:500;">Deep sleep timeout</div>
                <div class="text-muted mono">deep_sleep_min</div>
              </div>
              <span id="deepSleepVal" class="mono" style="font-size:13px;">${state.cfg.deepSleepMin === 0 ? "Never" : `${state.cfg.deepSleepMin} min`}</span>
            </div>
            <input id="deepSleepRange" type="range" min="0" max="240" value="${Math.min(240, state.cfg.deepSleepMin)}" />
          </div>

          <div class="meta-table" style="margin-top:4px;">
            <div class="meta-row"><span class="meta-key">LED off after</span><span id="ledOffMeta" class="meta-val">${state.cfg.ledOffMin === 0 ? "Disabled" : `${state.cfg.ledOffMin} min idle`}</span></div>
            <div class="meta-row"><span class="meta-key">MCU deep sleep</span><span id="deepSleepMeta" class="meta-val">${state.cfg.deepSleepMin === 0 ? "Disabled" : `${state.cfg.deepSleepMin} min idle`}</span></div>
          </div>
        </div>

        <div class="card stack-8">
          <h2 class="card-title">Automatic EEPROM sync</h2>
          <p class="text-secondary" style="margin:0;">
            Slider and color drags stream live to RAM (<span class="mono">persist=0</span>) with zero flash wear, then save automatically to <span class="mono">ext_cfg</span> EEPROM (<span class="mono">persist=1</span>) on release or button click.
          </p>
          ${!conn ? `<div class="text-muted">Currently in offline preview — connect via USB cable or enable Demo mode to sync with hardware.</div>` : ""}
        </div>
      </div>
    </section>
  `;
}

export function patchIndicatorsSaveDom(state) {
  const badge = document.getElementById("indStatusBadge");
  if (!badge) return;
  const m = getIndBadgeMeta(isConnected(state), state.cfgSaveState);
  badge.className = `quiet-tag ${m.cls} mono`;
  badge.textContent = m.text;
}

/**
 * Targeted in-place update when hardware IND_MOD / IND_CLR / REACT_TOG keys are pressed.
 */
export function patchIndicatorsLiveDom(state) {
  const active = document.activeElement;
  document.querySelectorAll("[data-ind-mode]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.indMode) === state.cfg.indMode);
  });
  document.querySelectorAll("[data-react-mode]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.reactMode) === state.cfg.reactMode);
  });
  document.querySelectorAll("[data-ind-preset]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.indPreset) === state.cfg.indColorIdx);
  });

  const hex = getIndColorHex(state);
  const picker = document.getElementById("indColorPicker");
  if (picker && active !== picker && picker.value.toUpperCase() !== hex) picker.value = hex;
  const hexInp = document.getElementById("indHexInput");
  if (hexInp && active !== hexInp && hexInp.value.toUpperCase() !== hex) hexInp.value = hex;
  const normBar = document.getElementById("indNormalBar");
  if (normBar) normBar.style.background = hex;
  const dimBar = document.getElementById("indDimBar");
  if (dimBar) dimBar.style.background = computeLowBatHex(hex);
  const nameEl = document.getElementById("indPresetName");
  if (nameEl) {
    nameEl.textContent = state.cfg.indColorIdx < IND_PRESETS.length
      ? IND_PRESETS[state.cfg.indColorIdx].name
      : "Custom RGB (0xFF)";
  }

  const ledOffEl = document.getElementById("ledOffRange");
  if (ledOffEl && active !== ledOffEl) ledOffEl.value = String(Math.min(120, state.cfg.ledOffMin));
  const deepEl = document.getElementById("deepSleepRange");
  if (deepEl && active !== deepEl) deepEl.value = String(Math.min(240, state.cfg.deepSleepMin));
  const ledOffVal = document.getElementById("ledOffVal");
  if (ledOffVal) ledOffVal.textContent = state.cfg.ledOffMin === 0 ? "Never" : `${state.cfg.ledOffMin} min`;
  const deepVal = document.getElementById("deepSleepVal");
  if (deepVal) deepVal.textContent = state.cfg.deepSleepMin === 0 ? "Never" : `${state.cfg.deepSleepMin} min`;
  const ledOffMeta = document.getElementById("ledOffMeta");
  if (ledOffMeta) ledOffMeta.textContent = state.cfg.ledOffMin === 0 ? "Disabled" : `${state.cfg.ledOffMin} min idle`;
  const deepMeta = document.getElementById("deepSleepMeta");
  if (deepMeta) deepMeta.textContent = state.cfg.deepSleepMin === 0 ? "Disabled" : `${state.cfg.deepSleepMin} min idle`;
}

export function bindIndicators(app) {
  const { state } = app;
  bindOfflineBanner(app);

  const syncIndColorDom = (hex, presetIdx = IND_COLOR_CUSTOM) => {
    const upper = hex.toUpperCase();
    const { r, g, b } = hexToRgb(upper);
    state.cfg.indColorIdx = presetIdx;
    state.cfg.indR = r;
    state.cfg.indG = g;
    state.cfg.indB = b;

    const picker = document.getElementById("indColorPicker");
    const hexInp = document.getElementById("indHexInput");
    const normBar = document.getElementById("indNormalBar");
    const dimBar = document.getElementById("indDimBar");
    const nameEl = document.getElementById("indPresetName");
    if (picker && picker.value.toUpperCase() !== upper) picker.value = upper;
    if (hexInp && hexInp.value.toUpperCase() !== upper) hexInp.value = upper;
    if (normBar) normBar.style.background = upper;
    if (dimBar) dimBar.style.background = computeLowBatHex(upper);
    if (nameEl) nameEl.textContent = presetIdx < IND_PRESETS.length ? IND_PRESETS[presetIdx].name : "Custom RGB (0xFF)";
    document.querySelectorAll("[data-ind-preset]").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.indPreset) === presetIdx);
    });
    return { r, g, b };
  };

  document.querySelectorAll("[data-ind-mode]").forEach((b) => {
    b.onclick = () => {
      const indMode = Number(b.dataset.indMode);
      app.applyCfg({ indMode }, { persist: true, rerender: true });
    };
  });

  document.querySelectorAll("[data-ind-preset]").forEach((b) => {
    b.onclick = () => {
      const p = IND_PRESETS[Number(b.dataset.indPreset)];
      if (!p) return;
      syncIndColorDom(p.hex, p.id);
      app.applyCfg({ indColorIdx: p.id, indR: p.r, indG: p.g, indB: p.b }, { persist: true, rerender: false });
    };
  });

  const colorPicker = document.getElementById("indColorPicker");
  colorPicker.oninput = (e) => {
    const { r, g, b } = syncIndColorDom(e.target.value, IND_COLOR_CUSTOM);
    app.applyCfgThrottled({ indColorIdx: IND_COLOR_CUSTOM, indR: r, indG: g, indB: b }, { persist: false });
  };
  colorPicker.onchange = (e) => {
    const { r, g, b } = syncIndColorDom(e.target.value, IND_COLOR_CUSTOM);
    app.applyCfg({ indColorIdx: IND_COLOR_CUSTOM, indR: r, indG: g, indB: b }, { persist: true, rerender: false });
  };

  const hexInput = document.getElementById("indHexInput");
  hexInput.oninput = (e) => {
    const v = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      const { r, g, b } = syncIndColorDom(v, IND_COLOR_CUSTOM);
      app.applyCfgThrottled({ indColorIdx: IND_COLOR_CUSTOM, indR: r, indG: g, indB: b }, { persist: false });
    }
  };
  hexInput.onchange = (e) => {
    const v = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      const { r, g, b } = syncIndColorDom(v, IND_COLOR_CUSTOM);
      app.applyCfg({ indColorIdx: IND_COLOR_CUSTOM, indR: r, indG: g, indB: b }, { persist: true, rerender: false });
    }
  };

  document.querySelectorAll("[data-react-mode]").forEach((b) => {
    b.onclick = () => {
      const reactMode = Number(b.dataset.reactMode);
      app.applyCfg({ reactMode }, { persist: true, rerender: true });
    };
  });

  // Interactive reactive test keycap
  const testKey = document.getElementById("reactTestKey");
  const testLbl = document.getElementById("reactKeyState");
  const flashKey = (ms = 420) => {
    const hex = getIndColorHex(state);
    testKey.style.background = hex;
    testKey.style.color = readableInk(hex);
    testLbl.textContent = "Lit";
    setTimeout(() => {
      testKey.style.background = "";
      testKey.style.color = "";
      testLbl.textContent = "Idle";
    }, ms);
  };
  testKey.onmousedown = () => {
    if (state.cfg.reactMode === 1) flashKey(360);
    else if (state.cfg.reactMode === 2) {
      const hex = getIndColorHex(state);
      testKey.style.background = hex;
      testKey.style.color = readableInk(hex);
      testLbl.textContent = "Holding";
    } else {
      testLbl.textContent = "Armed";
    }
  };
  testKey.onmouseup = () => {
    if (state.cfg.reactMode === 0) flashKey(400);
    else if (state.cfg.reactMode === 2) {
      testKey.style.background = "";
      testKey.style.color = "";
      testLbl.textContent = "Idle";
    }
  };
  testKey.onmouseleave = () => {
    if (state.cfg.reactMode === 2) {
      testKey.style.background = "";
      testKey.style.color = "";
      testLbl.textContent = "Idle";
    }
  };

  const syncSleepDom = () => {
    document.getElementById("ledOffVal").textContent = state.cfg.ledOffMin === 0 ? "Never" : `${state.cfg.ledOffMin} min`;
    document.getElementById("deepSleepVal").textContent = state.cfg.deepSleepMin === 0 ? "Never" : `${state.cfg.deepSleepMin} min`;
    document.getElementById("ledOffMeta").textContent = state.cfg.ledOffMin === 0 ? "Disabled" : `${state.cfg.ledOffMin} min idle`;
    document.getElementById("deepSleepMeta").textContent = state.cfg.deepSleepMin === 0 ? "Disabled" : `${state.cfg.deepSleepMin} min idle`;
  };

  const ledOffEl = document.getElementById("ledOffRange");
  ledOffEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.ledOffMin = v;
    syncSleepDom();
    app.applyCfgThrottled({ ledOffMin: v }, { persist: false });
  };
  ledOffEl.onchange = (e) => {
    const v = Number(e.target.value);
    state.cfg.ledOffMin = v;
    syncSleepDom();
    app.applyCfg({ ledOffMin: v }, { persist: true, rerender: false });
  };

  const deepSleepEl = document.getElementById("deepSleepRange");
  deepSleepEl.oninput = (e) => {
    const v = Number(e.target.value);
    state.cfg.deepSleepMin = v;
    syncSleepDom();
    app.applyCfgThrottled({ deepSleepMin: v }, { persist: false });
  };
  deepSleepEl.onchange = (e) => {
    const v = Number(e.target.value);
    state.cfg.deepSleepMin = v;
    syncSleepDom();
    app.applyCfg({ deepSleepMin: v }, { persist: true, rerender: false });
  };
}
