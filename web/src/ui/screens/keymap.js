import {
  KEYCODE_CATALOG,
  KEYMAP_LAYER_NAMES,
  createDefaultKeymaps,
  keycodeDisplayLabel,
} from "../../data/firmware_defs.js";
import { KB_KEYS } from "../../data/geometry.js";
import {
  bindOfflineBanner,
  downloadJson,
  renderOfflineBanner,
  showToast,
  triggerJsonImport,
} from "../chrome.js";
import { renderKeyboardMarkup } from "../keyboard_view.js";

function getKmTargetInfo(state) {
  const layerObj = state.keymap[state.kmLayer];
  const tgt = state.kmSelectedTarget;
  if (tgt === "enc_ccw") return { type: "encoder", slot: "ccw", title: "Cat Knob · Rotate left (CCW)", meta: "Encoder 0 · CCW", code: layerObj.encoder.ccw };
  if (tgt === "enc_push") return { type: "encoder", slot: "push", title: "Cat Knob · Push [3,18]", meta: "Matrix [3,18]", code: layerObj.encoder.push };
  if (tgt === "enc_cw") return { type: "encoder", slot: "cw", title: "Cat Knob · Rotate right (CW)", meta: "Encoder 0 · CW", code: layerObj.encoder.cw };
  const k = KB_KEYS.find((x) => x.id === tgt) || KB_KEYS[0];
  return { type: "key", key: k, title: `Key ${k.label}`, meta: `Matrix [${k.row},${k.col}]`, code: layerObj.keys[k.id] || "KC_TRNS" };
}

export function renderKeymap(state) {
  const info = getKmTargetInfo(state);
  const categories = Object.keys(KEYCODE_CATALOG);
  const q = state.kmSearch.trim().toLowerCase();
  const pool = q
    ? Object.values(KEYCODE_CATALOG).flat().filter((x) => x.code.toLowerCase().includes(q) || x.label.toLowerCase().includes(q))
    : (KEYCODE_CATALOG[state.kmCategory] || []);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Keymap</h1>
        <p class="page-desc">Default 6-layer firmware layout &amp; local draft planner — live device keymap writes arrive in Phase 4 (VIA/Vial protocol)</p>
      </div>
      <div class="row-8">
        <span class="quiet-tag mono">Phase 4 · Local draft only</span>
        <button class="btn btn-sm" id="kmResetBtn" type="button">Reset defaults</button>
        <button class="btn btn-sm" id="kmImportBtn" type="button">Import JSON</button>
        <button class="btn btn-sm" id="kmExportBtn" type="button">Export JSON</button>
      </div>
    </div>

    ${renderOfflineBanner(state)}

    <section class="card stack-12">
      <div class="field-row" style="flex-wrap:wrap;gap:10px;">
        <div class="row-8" style="gap:8px;">
          <span class="text-secondary">Layer</span>
          <div class="seg">
            ${KEYMAP_LAYER_NAMES.map((name, idx) => `
              <button class="seg-btn ${state.kmLayer === idx ? "active" : ""}" data-km-layer="${idx}" type="button">${name}</button>
            `).join("")}
          </div>
        </div>
        <div class="row-8">
          <span class="text-muted">Click Cat Knob for <span class="mono">CCW / Push / CW</span> · Live remapping remains compatible with <span class="mono">vial.rocks</span></span>
        </div>
      </div>

      ${renderKeyboardMarkup(state, { interactive: true, dimPlate: false, showLed: false, mode: "keymap" })}

      <div class="km-inspector">
        <div class="row-12" style="gap:10px;">
          <span class="quiet-tag mono">${info.meta}</span>
          <span style="font-size:13px;font-weight:500;">${info.title}</span>
          <span class="text-muted">-&gt;</span>
          <span class="keycap" style="height:24px;padding:0 8px;font-size:12px;">${info.code}</span>
          <span class="text-muted">(${keycodeDisplayLabel(info.code)})</span>
        </div>
        <div class="row-8">
          <button class="btn btn-sm" id="kmSetTrnsBtn" type="button" title="Assign KC_TRNS (pass-through)">Transparent</button>
          <button class="btn btn-sm" id="kmSetNoBtn" type="button" title="Assign KC_NO (disable)">Clear</button>
          <label class="row-8" style="gap:6px;margin-left:6px;cursor:pointer;">
            <span class="text-muted">Auto-advance</span>
            <button class="switch ${state.kmAutoAdvance ? "on" : ""}" id="kmAutoAdvSwitch" type="button" role="switch" aria-checked="${state.kmAutoAdvance}"></button>
          </label>
        </div>
      </div>
    </section>

    <section class="card stack-12">
      <div class="field-row" style="flex-wrap:wrap;gap:10px;">
        <div class="seg">
          ${categories.map((cat) => `
            <button class="seg-btn ${!q && state.kmCategory === cat ? "active" : ""}" data-km-cat="${cat}" type="button">${cat}</button>
          `).join("")}
        </div>
        <input id="kmSearchInput" class="input-text" style="width:230px;height:32px;" type="text" value="${state.kmSearch.replace(/"/g, "&quot;")}" placeholder="Filter keycodes (e.g. BT, IND, PK)..." />
      </div>

      <div class="kc-grid">
        ${pool.length ? pool.map((item) => `
          <button class="kc-btn ${info.code === item.code ? "is-assigned" : ""}" data-assign-kc="${item.code}" type="button" title="${item.code}">
            <span class="kc-label">${item.label}</span>
            <span class="kc-code">${item.code}</span>
          </button>
        `).join("") : `<div class="text-muted" style="grid-column:1/-1;padding:12px 0;">No keycodes matching "${state.kmSearch}"</div>`}
      </div>
    </section>
  `;
}

export function bindKeymap(app) {
  const { state } = app;
  bindOfflineBanner(app);

  const assignKeycode = (code) => {
    const layerObj = state.keymap[state.kmLayer];
    const info = getKmTargetInfo(state);
    if (info.type === "encoder") {
      layerObj.encoder[info.slot] = code;
    } else {
      layerObj.keys[info.key.id] = code;
      if (state.kmAutoAdvance) {
        const nextIdx = (info.key.idx + 1) % KB_KEYS.length;
        state.kmSelectedTarget = KB_KEYS[nextIdx].id;
      }
    }
    app.renderPage();
  };

  document.querySelectorAll("[data-km-layer]").forEach((b) => {
    b.onclick = () => {
      state.kmLayer = Number(b.dataset.kmLayer);
      app.renderAll();
    };
  });

  document.querySelectorAll("#kbFrameEl .kb-key").forEach((el) => {
    el.onclick = () => {
      state.kmSelectedTarget = el.dataset.keyId;
      state.kmOrbitOpen = false;
      app.renderPage();
    };
  });

  const knob = document.querySelector("#kbFrameEl [data-knob]");
  if (knob) {
    knob.onclick = (e) => {
      e.stopPropagation();
      state.kmOrbitOpen = !state.kmOrbitOpen;
      if (state.kmOrbitOpen && !String(state.kmSelectedTarget).startsWith("enc_")) {
        state.kmSelectedTarget = "enc_push";
      }
      app.renderPage();
    };
  }

  document.querySelectorAll("[data-enc-action]").forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      state.kmSelectedTarget = b.dataset.encAction;
      app.renderPage();
    };
  });

  document.querySelectorAll("[data-km-cat]").forEach((b) => {
    b.onclick = () => {
      state.kmCategory = b.dataset.kmCat;
      state.kmSearch = "";
      app.renderPage();
    };
  });

  const searchEl = document.getElementById("kmSearchInput");
  if (searchEl) {
    searchEl.oninput = (e) => {
      state.kmSearch = e.target.value;
      const pos = searchEl.selectionStart;
      app.renderPage();
      const refreshed = document.getElementById("kmSearchInput");
      if (refreshed) { refreshed.focus(); refreshed.setSelectionRange(pos, pos); }
    };
  }

  document.querySelectorAll("[data-assign-kc]").forEach((b) => {
    b.onclick = () => assignKeycode(b.dataset.assignKc);
  });

  document.getElementById("kmSetTrnsBtn").onclick = () => assignKeycode("KC_TRNS");
  document.getElementById("kmSetNoBtn").onclick = () => assignKeycode("KC_NO");
  document.getElementById("kmAutoAdvSwitch").onclick = () => {
    state.kmAutoAdvance = !state.kmAutoAdvance;
    app.renderPage();
  };
  document.getElementById("kmResetBtn").onclick = () => {
    state.keymap = createDefaultKeymaps();
    app.renderPage();
    showToast("Reset local keymap draft to firmware defaults");
  };
  document.getElementById("kmExportBtn").onclick = () => {
    downloadJson({ format: "b98pro-keymap-v1", layers: state.keymap }, "b98pro-keymap-draft.json");
  };
  document.getElementById("kmImportBtn").onclick = () => {
    triggerJsonImport((json) => {
      if (Array.isArray(json?.layers) && json.layers.length === 6) {
        state.keymap = json.layers;
        app.renderPage();
        showToast("Imported 6-layer keymap draft");
      } else {
        showToast("Unrecognized keymap JSON");
      }
    });
  };
}
