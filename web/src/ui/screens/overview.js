import { DEVS_LABELS, HW_SPEC, IND_MODE_NAMES, REACT_MODE_NAMES } from "../../data/firmware_defs.js";
import { LED_FLAG_ALL, LED_FLAG_NONE } from "../../protocol/proto_fb.js";
import { VIALRGB_EFFECT_NAMES } from "../../protocol/vialrgb.js";
import {
  countValidFlashSlots,
  formatUptime,
  getActiveTheme,
  isConnected,
  persistPrefs,
} from "../../state/store.js";
import { bindOfflineBanner, renderOfflineBanner, showToast } from "../chrome.js";
import {
  FX_KEY_COUNT,
  applyAuxBarFrames,
  applyBoardLedFrame,
  computeCompositeKeyFrame,
} from "../fx_preview.js";
import { renderKeyboardMarkup } from "../keyboard_view.js";

const OV_FRAME_BUF = new Uint8Array(FX_KEY_COUNT * 3);
const OV_LAST_CACHE = new Int32Array(FX_KEY_COUNT);
let ovCachedKeyEls = null;

function buildOverviewLayerSummary(state) {
  const activeLayer = state.telemetry?.activeLayer ?? 0;
  const fxName = VIALRGB_EFFECT_NAMES[state.matrix.mode] || `#${state.matrix.mode}`;
  const matrixOn = state.matrix.flags !== LED_FLAG_NONE;
  const pkPart = state.cfg.perKeyEnable ? `Per-Key P${state.cfg.perKeyProfile}` : "Per-Key Off";
  return `Composite: Keymap L${activeLayer} + ${matrixOn ? fxName : "Matrix Off"} + ${pkPart} + BLED/SLED`;
}

function buildLockChips(tel) {
  const locks = tel?.locks || {
    caps: false, num: false, scroll: false, winLock: false, nkro: false, capsWord: false, combos: false,
  };
  return [
    { id: "caps", key: "Caps", val: locks.caps ? "On" : "Off", on: locks.caps, title: "OS Caps Lock (hardware LED on pin B10)" },
    { id: "num", key: "Num", val: locks.num ? "On" : "Off", on: locks.num, title: "OS NumLock · key LED lights up when Off" },
    { id: "scroll", key: "Scroll", val: locks.scroll ? "On" : "Off", on: locks.scroll, title: "OS Scroll Lock" },
    { id: "winLock", key: "Win Lock", val: locks.winLock ? "Locked" : "Off", on: locks.winLock, title: "GUI / Win key lock (GU_TOGG)" },
    { id: "nkro", key: "NKRO", val: locks.nkro ? "On" : "6KRO", on: locks.nkro, title: "N-Key Rollover state (NK_TOGG)" },
    { id: "capsWord", key: "Caps Word", val: locks.capsWord ? "On" : "Idle", on: locks.capsWord, title: "QMK Caps Word state (CW_TOGG / LShift+RShift)" },
    { id: "combos", key: "Combos", val: locks.combos ? "On" : "Off", on: locks.combos, title: "QMK Combos enabled (CM_TOGG)" },
  ];
}

function buildBatterySub(conn, tel) {
  if (!conn || !tel) return "Connect USB cable to read pvol";
  const lowVol = Boolean(tel.chargeFlags.lowVol || tel.pvol <= 20);
  if (tel.chargeFlags.full) return "USB cable · Charge full";
  if (tel.chargeFlags.charging) {
    return lowVol ? "USB cable · Charging (low_vol)" : "USB cable · Charging";
  }
  return lowVol ? "Low battery warning active" : "USB cable · Idle";
}

export function renderOverview(state) {
  const th = getActiveTheme(state);
  const conn = isConnected(state);
  const info = state.info;
  const tel = state.telemetry;

  const flashTotalKb = info?.flashSizeKb ?? 1024;
  const eepromPct = ((HW_SPEC.extEepromKb / flashTotalKb) * 100).toFixed(2);
  const pkPct = ((HW_SPEC.extPerKeyKb / flashTotalKb) * 100).toFixed(2);
  const freeKb = Math.max(0, flashTotalKb - HW_SPEC.extEepromKb - HW_SPEC.extPerKeyKb - 4);

  const validSlots = countValidFlashSlots(state);
  const totalSlots = (info?.profileCount ?? 8) * (info?.layerCount ?? 6);
  const slotsPct = ((validSlots / totalSlots) * 100).toFixed(1);

  const osName = tel ? (tel.defaultLayer === 2 ? "Mac" : "Win") : "—";
  const devsName = tel ? (DEVS_LABELS[tel.devs] || `#${tel.devs}`) : "—";
  const matrixOn = Boolean(tel ? tel.rgbEnabled : state.matrix.flags !== LED_FLAG_NONE);
  const lockChips = buildLockChips(tel);
  const usbDisabledAttr = conn ? "" : `disabled title="Connect via USB cable or enable Demo mode"`;
  const batSub = buildBatterySub(conn, tel);
  const activeLayer = tel?.activeLayer ?? 0;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Overview</h1>
        <p class="page-desc">Live hardware telemetry, external SPI flash allocation, and quick switches over vendor HID 0xFB</p>
      </div>
      <div class="row-8">
        ${state.connMode === "webhid"
          ? `<button class="btn" style="height:34px;" id="ovDisconnectBtn" type="button">Disconnect USB</button>`
          : `<button class="btn btn-primary" style="height:34px;" id="ovConnectBtn" type="button">Connect USB</button>`}
        <button class="btn ${state.connMode === "mock" ? "is-active" : ""}" style="height:34px;" id="ovDemoBtn" type="button" ${state.connMode === "webhid" ? "disabled" : ""}>
          ${state.connMode === "mock" ? "Exit demo" : "Demo mode"}
        </button>
        <button class="btn" style="height:34px;" id="ovExportBtn" type="button">Export backup</button>
      </div>
    </div>

    ${renderOfflineBanner(state)}

    <!-- 4 Stat Cards populated strictly from live 0xFB GET_INFO + GET_TELEMETRY -->
    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Battery <span class="mono text-muted">pvol</span></div>
        <div class="stat-figure tabular" id="ovBatVal">${conn && tel ? `${tel.pvol}%` : "—"}</div>
        <div class="stat-sub" id="ovBatSub">${batSub}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Transport &amp; OS layer</div>
        <div class="stat-figure" id="ovConnVal">${conn && tel ? `${devsName} · ${osName}` : "Disconnected"}</div>
        <div class="stat-sub" id="ovConnSub">${conn && tel ? `default_layer=${tel.defaultLayer} · active_layer=${tel.activeLayer}` : "Set rear mode switch to USB"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Per-Key state</div>
        <div class="stat-figure tabular" id="ovPkStateVal">P${state.cfg.perKeyProfile} · L${activeLayer}</div>
        <div class="stat-sub" id="ovPkStateSub">${validSlots} / ${totalSlots} valid flash slots · ${state.cfg.perKeyEnable ? "PK On" : "PK Off"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Session uptime</div>
        <div class="stat-figure mono" id="ovUptimeVal">${conn && tel ? formatUptime(tel.uptimeMs) : "—"}</div>
        <div class="stat-sub" id="ovUptimeSub">${conn && info ? `uptime_ms · 0xFB v${info.protoVer}` : "No active USB session"}</div>
      </div>
    </section>

    <!-- Asymmetric 8/4 Split: Live Composite Board + External Flash & Protocol Metadata -->
    <section class="split-8-4">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
        <div class="card-head" style="margin-bottom:0;flex-wrap:wrap;">
          <div>
            <h2 class="card-title">Live keyboard model</h2>
            <div class="card-sub" id="ovCompositeSub">${buildOverviewLayerSummary(state)}</div>
          </div>
          <div class="row-8">
            <span class="quiet-tag mono">${th.name}</span>
            <button class="btn btn-sm" id="ovOpenKeymapBtn" type="button">Open Keymap</button>
            <button class="btn btn-sm" id="ovOpenEditorBtn" type="button">Open Per-Key</button>
          </div>
        </div>

        ${renderKeyboardMarkup(state, {
          interactive: false,
          dimPlate: false,
          showLed: false,
          mode: "overview",
          labelSource: "keymap",
          keymapLayer: activeLayer,
        })}

        <!-- Quick Hardware Switches Row -->
        <div style="border-top:1px solid var(--hairline);padding-top:10px;" class="row-12">
          <div class="row-8">
            <span class="text-secondary mono">IND_MOD</span>
            <div class="seg" id="ovIndModSeg">
              ${IND_MODE_NAMES.map((label, idx) => `<button class="seg-btn ${state.cfg.indMode === idx ? "active" : ""}" data-ind="${idx}" type="button" ${usbDisabledAttr}>${label}</button>`).join("")}
            </div>
          </div>
          <div class="row-8">
            <span class="text-secondary mono">REACT_TOG</span>
            <div class="seg" id="ovReactSeg">
              ${REACT_MODE_NAMES.map((label, idx) => `<button class="seg-btn ${state.cfg.reactMode === idx ? "active" : ""}" data-react="${idx}" type="button" ${usbDisabledAttr}>${label}</button>`).join("")}
            </div>
          </div>
          <div class="row-8" style="margin-left:auto;">
            <span class="text-secondary mono">Matrix</span>
            <button class="switch ${matrixOn ? "on" : ""}" id="ovMatrixSwitch" type="button" role="switch" aria-checked="${matrixOn}" aria-label="Toggle Matrix LEDs safely via 0x0A" ${usbDisabledAttr}></button>
            <span class="text-secondary mono" style="margin-left:6px;">PK_TOG</span>
            <button class="switch ${state.cfg.perKeyEnable ? "on" : ""}" id="ovPkSwitch" type="button" role="switch" aria-checked="${state.cfg.perKeyEnable}" aria-label="Toggle Per-Key RGB" ${usbDisabledAttr}></button>
          </div>
        </div>
      </div>

      <!-- External Flash & Live Protocol Capabilities (strictly from CMD_GET_INFO / CMD_GET_TELEMETRY) -->
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <div class="card-head" style="margin-bottom:0">
          <div>
            <h2 class="card-title">External flash &amp; firmware</h2>
            <div class="card-sub">${HW_SPEC.extFlashName} SPI flash &amp; 0xFB capabilities</div>
          </div>
          <span class="quiet-tag ${conn ? "ok" : ""} mono">${state.connMode === "webhid" ? "USB" : state.connMode === "mock" ? "Demo" : "Offline"}</span>
        </div>

        <div class="stack-12">
          <div class="mem-item">
            <div class="mem-head">
              <span>${HW_SPEC.extFlashName} <span class="text-muted">(${flashTotalKb} KB)</span></span>
              <span class="mono" style="font-size:12px;">${freeKb} KB <span class="text-muted">free</span></span>
            </div>
            <div class="mem-bar">
              <div class="mem-seg" style="width:${eepromPct}%;background:var(--ink-1);" title="64 KB EEPROM wear-leveling (Block 0)"></div>
              <div class="mem-seg" style="width:${pkPct}%;background:var(--accent);" title="256 KB Per-Key table (8 profiles x 8 sectors)"></div>
            </div>
            <div class="row-12 text-muted mono" style="font-size:11px;gap:10px;">
              <span>64 KB EEPROM</span>
              <span style="color:var(--accent);">256 KB Per-Key</span>
              <span>${freeKb} KB reserved</span>
            </div>
          </div>

          <div class="mem-item">
            <div class="mem-head">
              <span>Per-Key valid slots</span>
              <span class="mono" id="ovValidSlotsLabel" style="font-size:12px;">${validSlots} / ${totalSlots} <span class="text-muted">(${slotsPct}%)</span></span>
            </div>
            <div class="mem-bar">
              <div class="mem-seg" id="ovValidSlotsBar" style="width:${slotsPct}%;background:var(--accent);"></div>
            </div>
          </div>
        </div>

        <div class="meta-table" style="margin-top:auto;">
          <div class="meta-row"><span class="meta-key">MCU / LED driver</span><span class="meta-val">${HW_SPEC.mcu} · ${HW_SPEC.ledDriver}</span></div>
          <div class="meta-row"><span class="meta-key">SPI Flash JEDEC</span><span class="meta-val">${HW_SPEC.extFlashJedec} · ${flashTotalKb} KB</span></div>
          <div class="meta-row"><span class="meta-key">Geometry</span><span class="meta-val">${info ? `${info.keyLedCount} keys + ${info.auxLedCount} aux LED` : "100 keys + 7 aux LED"}</span></div>
          <div class="meta-row"><span class="meta-key">BUILD_ID</span><span class="meta-val">${info ? info.buildIdHex : "Connect to read"}</span></div>
          <div class="meta-row"><span class="meta-key">Protocol / ext_cfg</span><span class="meta-val">${info ? `0xFB v${info.protoVer} · ext_cfg v${info.extCfgVer}` : "0xFB v1"}</span></div>
          <div class="meta-row"><span class="meta-key">Matrix brightness / flags</span><span class="meta-val" id="ovMatrixMeta">${conn && tel ? `${tel.rgbVal} / ${info?.maxBrightness ?? 180} · 0x${tel.rgbFlags.toString(16).toUpperCase().padStart(2, "0")}` : `Max ${HW_SPEC.maxBrightness} / 255`}</span></div>
        </div>
      </div>
    </section>

    <!-- Bottom Strip: Live Locks (data[16]) + Local BT1..BT3 Labels -->
    <section class="card ov-bottom-card">
      <div class="stack-8">
        <div class="field-row">
          <span style="font-size:13px;font-weight:500;">Locks &amp; firmware switches</span>
          <span class="text-muted mono">${conn ? "Live · 0xFB data[16]" : "Offline"}</span>
        </div>
        <div class="lock-chips" id="ovLockChips">
          ${lockChips.map((c) => `
            <span class="lock-chip ${c.on && conn ? "is-on" : ""}" data-lock-key="${c.id}" title="${c.title}">
              <span class="lock-chip-dot"></span>
              <span>${c.key}</span>
              <span class="mono lock-chip-val" style="color:${c.on && conn ? "var(--ink-1)" : "var(--ink-3)"};">${conn ? c.val : "—"}</span>
            </span>
          `).join("")}
        </div>
      </div>

      <div class="ov-bottom-div" aria-hidden="true"></div>

      <div class="stack-8">
        <div class="field-row">
          <span style="font-size:13px;font-weight:500;">Local BT channel notes</span>
          <span class="text-muted mono">localStorage · 0xFB is USB-only</span>
        </div>
        <div class="bt-inline-grid">
          ${["BT1", "BT2", "BT3"].map((ch) => `
            <label class="bt-inline-slot">
              <span class="mono" style="font-size:11.5px;color:var(--ink-2);">${ch}</span>
              <input
                class="bt-label-input"
                data-bt-label="${ch}"
                type="text"
                maxlength="24"
                value="${(state.btLabels[ch] || "").replace(/"/g, "&quot;")}"
                placeholder="Add device note..."
                aria-label="Local note for ${ch}"
              />
            </label>
          `).join("")}
        </div>
      </div>
    </section>
  `;
}

export function updateOverviewAnimationFrame(state, timeMs = 0) {
  if (!ovCachedKeyEls || !ovCachedKeyEls.length || !ovCachedKeyEls[0].isConnected) {
    ovCachedKeyEls = Array.from(document.querySelectorAll("#kbFrameEl .kb-key"));
    OV_LAST_CACHE.fill(-1);
  }
  if (ovCachedKeyEls.length) {
    const pIdx = Math.max(0, Math.min(state.profiles.length - 1, state.cfg.perKeyProfile || 0));
    const lIdx = Math.max(0, Math.min(5, state.telemetry?.activeLayer ?? 0));
    const layerObj = state.profiles[pIdx]?.layers?.[lIdx] || null;
    computeCompositeKeyFrame(state, timeMs, {
      showMatrix: true,
      showPerKey: Boolean(state.cfg.perKeyEnable),
      layerObj,
      outRgb: OV_FRAME_BUF,
    });
    applyBoardLedFrame(ovCachedKeyEls, OV_FRAME_BUF, false, OV_LAST_CACHE);
  }
  applyAuxBarFrames(state, timeMs);
}

/**
 * Targeted in-place DOM update for Overview live polling (preserves BT1..BT3 input focus
 * and hover tooltips without rebuilding the Overview tree).
 */
export function patchOverviewDom(state) {
  const conn = isConnected(state);
  const info = state.info;
  const tel = state.telemetry;
  if (!conn || !tel) return;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  };

  const osName = tel.defaultLayer === 2 ? "Mac" : "Win";
  const devsName = DEVS_LABELS[tel.devs] || `#${tel.devs}`;
  const validSlots = countValidFlashSlots(state);
  const totalSlots = (info?.profileCount ?? 8) * (info?.layerCount ?? 6);
  const slotsPct = ((validSlots / totalSlots) * 100).toFixed(1);
  const matrixOn = Boolean(tel.rgbEnabled);

  setText("ovBatVal", `${tel.pvol}%`);
  setText("ovBatSub", buildBatterySub(conn, tel));
  setText("ovConnVal", `${devsName} · ${osName}`);
  setText("ovConnSub", `default_layer=${tel.defaultLayer} · active_layer=${tel.activeLayer}`);
  setText("ovPkStateVal", `P${state.cfg.perKeyProfile} · L${tel.activeLayer}`);
  setText("ovPkStateSub", `${validSlots} / ${totalSlots} valid flash slots · ${state.cfg.perKeyEnable ? "PK On" : "PK Off"}`);
  setText("ovUptimeVal", formatUptime(tel.uptimeMs));
  setText("ovMatrixMeta", `${tel.rgbVal} / ${info?.maxBrightness ?? 180} · 0x${tel.rgbFlags.toString(16).toUpperCase().padStart(2, "0")}`);
  setText("ovCompositeSub", buildOverviewLayerSummary(state));

  const slotsLbl = document.getElementById("ovValidSlotsLabel");
  if (slotsLbl) slotsLbl.innerHTML = `${validSlots} / ${totalSlots} <span class="text-muted">(${slotsPct}%)</span>`;
  const slotsBar = document.getElementById("ovValidSlotsBar");
  if (slotsBar) slotsBar.style.width = `${slotsPct}%`;

  for (const chip of buildLockChips(tel)) {
    const el = document.querySelector(`#ovLockChips [data-lock-key="${chip.id}"]`);
    if (!el) continue;
    el.classList.toggle("is-on", Boolean(chip.on));
    const valEl = el.querySelector(".lock-chip-val");
    if (valEl) {
      if (valEl.textContent !== chip.val) valEl.textContent = chip.val;
      valEl.style.color = chip.on ? "var(--ink-1)" : "var(--ink-3)";
    }
  }

  document.querySelectorAll("#ovIndModSeg [data-ind]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.ind) === state.cfg.indMode);
  });
  document.querySelectorAll("#ovReactSeg [data-react]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.react) === state.cfg.reactMode);
  });

  const matSw = document.getElementById("ovMatrixSwitch");
  if (matSw) {
    matSw.classList.toggle("on", matrixOn);
    matSw.setAttribute("aria-checked", String(matrixOn));
  }
  const pkSw = document.getElementById("ovPkSwitch");
  if (pkSw) {
    pkSw.classList.toggle("on", Boolean(state.cfg.perKeyEnable));
    pkSw.setAttribute("aria-checked", String(Boolean(state.cfg.perKeyEnable)));
  }
}

export function bindOverview(app) {
  const { state } = app;
  bindOfflineBanner(app);

  ovCachedKeyEls = Array.from(document.querySelectorAll("#kbFrameEl .kb-key"));
  OV_LAST_CACHE.fill(-1);
  app.registerPageCleanup(() => { ovCachedKeyEls = null; });

  const cBtn = document.getElementById("ovConnectBtn");
  if (cBtn) cBtn.onclick = () => app.connectWebHid();
  const dBtn = document.getElementById("ovDisconnectBtn");
  if (dBtn) dBtn.onclick = () => app.disconnect();
  const demoBtn = document.getElementById("ovDemoBtn");
  if (demoBtn) demoBtn.onclick = () => app.toggleDemoMode();

  document.getElementById("ovOpenEditorBtn").onclick = () => app.navigate("perkey");
  document.getElementById("ovOpenKeymapBtn").onclick = () => app.navigate("keymap");
  document.getElementById("ovExportBtn").onclick = () => app.exportFullBackup();

  document.querySelectorAll("#ovIndModSeg [data-ind]").forEach((b) => {
    b.onclick = () => app.applyCfg({ indMode: Number(b.dataset.ind) }, { persist: true, toast: `IND_MOD: ${b.textContent}` });
  });
  document.querySelectorAll("#ovReactSeg [data-react]").forEach((b) => {
    b.onclick = () => app.applyCfg({ reactMode: Number(b.dataset.react) }, { persist: true, toast: `REACT_TOG: ${b.textContent}` });
  });
  document.getElementById("ovMatrixSwitch").onclick = () => {
    const currentlyOn = Boolean(state.telemetry ? state.telemetry.rgbEnabled : state.matrix.flags !== LED_FLAG_NONE);
    app.setMatrixFlags(currentlyOn ? LED_FLAG_NONE : LED_FLAG_ALL, { persist: true });
  };
  document.getElementById("ovPkSwitch").onclick = () => app.togglePerKeyEnable();

  document.querySelectorAll("[data-bt-label]").forEach((inp) => {
    inp.onchange = () => {
      const ch = inp.dataset.btLabel;
      state.btLabels[ch] = inp.value.trim();
      persistPrefs(state);
      showToast(`Saved local note for ${ch}`);
    };
  });

  const knob = document.querySelector("[data-knob]");
  if (knob) knob.onclick = () => app.navigate("keymap");

  updateOverviewAnimationFrame(state, 0);
}
