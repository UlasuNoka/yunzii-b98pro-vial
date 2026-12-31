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

export function renderIndicators(state) {
  const conn = isConnected(state);
  const indHex = getIndColorHex(state);
  const dimmedHex = computeLowBatHex(indHex);
  const usbDisabledAttr = conn ? "" : `disabled title="Connect via USB cable or enable Demo mode"`;
  const activePreset = state.cfg.indColorIdx < IND_PRESETS.length
    ? IND_PRESETS[state.cfg.indColorIdx].name
    : "Custom RGB (0xFF)";

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Indicators &amp; Sleep</h1>
        <p class="page-desc">Win/Num Lock indicator visibility, color presets (0 = White .. 7 = Purple / Custom), reactive trigger, and power timers</p>
      </div>
      <span id="indStatusBadge" class="quiet-tag ${!conn ? "" : state.indicatorsDirty ? "warn" : "ok"} mono">
        ${!conn ? "Offline draft" : state.indicatorsDirty ? "Modified in RAM" : "Synced · ext_cfg"}
      </span>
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

      <!-- Right: Sleep Timers + Live vs Save -->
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

        <div class="card stack-12">
          <h2 class="card-title">Apply mode</h2>
          <p class="text-secondary" style="margin:0;">
            <strong>Apply live</strong> tests settings immediately in RAM over <span class="mono">0xFB</span> (<span class="mono">persist=0</span>) without flash wear. <strong>Save to EEPROM</strong> writes <span class="mono">ext_cfg</span> permanently (<span class="mono">persist=1</span>).
          </p>
          ${!conn ? `<div class="text-muted">Connect via USB cable or enable Demo mode to apply live or save to EEPROM.</div>` : ""}
          <div class="row-8" style="padding-top:4px;">
            <button class="btn" id="indLiveBtn" style="flex:1;" type="button" ${usbDisabledAttr}>Apply live (RAM)</button>
            <button class="btn btn-primary" id="indSaveBtn" style="flex:1;" type="button" ${usbDisabledAttr}>Save to EEPROM</button>
          </div>
        </div>
      </div>
    </section>
  `;
}

export function bindIndicators(app) {
  const { state } = app;
  bindOfflineBanner(app);

  const markIndDirty = () => {
    state.indicatorsDirty = true;
    const badge = document.getElementById("indStatusBadge");
    if (badge && isConnected(state)) {
      badge.className = "quiet-tag warn mono";
      badge.textContent = "Modified in RAM";
    }
  };

  const syncIndColorDom = (hex, presetIdx = IND_COLOR_CUSTOM) => {
    const upper = hex.toUpperCase();
    const { r, g, b } = hexToRgb(upper);
    state.cfg.indColorIdx = presetIdx;
    state.cfg.indR = r;
    state.cfg.indG = g;
    state.cfg.indB = b;
    markIndDirty();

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
  };

  document.querySelectorAll("[data-ind-mode]").forEach((b) => {
    b.onclick = () => {
      state.cfg.indMode = Number(b.dataset.indMode);
      state.indicatorsDirty = true;
      app.renderAll();
    };
  });

  document.querySelectorAll("[data-ind-preset]").forEach((b) => {
    b.onclick = () => {
      const p = IND_PRESETS[Number(b.dataset.indPreset)];
      if (p) syncIndColorDom(p.hex, p.id);
    };
  });

  document.getElementById("indColorPicker").oninput = (e) => syncIndColorDom(e.target.value, IND_COLOR_CUSTOM);
  document.getElementById("indHexInput").oninput = (e) => {
    const v = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) syncIndColorDom(v, IND_COLOR_CUSTOM);
  };

  document.querySelectorAll("[data-react-mode]").forEach((b) => {
    b.onclick = () => {
      state.cfg.reactMode = Number(b.dataset.reactMode);
      state.indicatorsDirty = true;
      app.renderPage();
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
    markIndDirty();
  };
  document.getElementById("ledOffRange").oninput = (e) => {
    state.cfg.ledOffMin = Number(e.target.value);
    syncSleepDom();
  };
  document.getElementById("deepSleepRange").oninput = (e) => {
    state.cfg.deepSleepMin = Number(e.target.value);
    syncSleepDom();
  };

  const buildPayload = () => ({
    indMode: state.cfg.indMode,
    indColorIdx: state.cfg.indColorIdx,
    indR: state.cfg.indR,
    indG: state.cfg.indG,
    indB: state.cfg.indB,
    reactMode: state.cfg.reactMode,
    ledOffMin: state.cfg.ledOffMin,
    deepSleepMin: state.cfg.deepSleepMin,
  });

  document.getElementById("indLiveBtn").onclick = () => {
    app.applyCfg(buildPayload(), { persist: false, toast: "Applied live to RAM (persist=0)" });
  };
  document.getElementById("indSaveBtn").onclick = async () => {
    const ok = await app.applyCfg(buildPayload(), { persist: true, toast: "Saved ext_cfg to EEPROM (persist=1)" });
    if (ok) {
      state.indicatorsDirty = false;
      app.renderPage();
    }
  };
}
