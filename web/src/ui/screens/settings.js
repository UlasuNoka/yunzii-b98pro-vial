import { KB_KEYS } from "../../data/geometry.js";
import {
  DEFAULT_CUSTOM_THEME,
  applyThemeTokens,
  buildCustomThemePresets,
  contrastRatio,
  escapeHtml,
  readableInk,
  sanitizeCustomTheme,
} from "../../data/themes.js";
import {
  VALID_KEY_ID_SET,
  getActiveTheme,
  getAllThemes,
  persistPrefs,
} from "../../state/store.js";
import { WebHidTransport } from "../../transport/webhid_transport.js";
import {
  downloadJson,
  showToast,
  triggerJsonImport,
} from "../chrome.js";
import { catKnobSvg } from "../icons.js";

export function renderSettings(state) {
  const themes = getAllThemes(state);
  const ct = state.customTheme;
  const presets = buildCustomThemePresets(KB_KEYS);
  const overrideCount = Object.keys(ct.keyOverrides || {}).length;
  const colorFields = [
    { key: "case", label: "Case" },
    { key: "alpha", label: "Alphas" },
    { key: "mod", label: "Modifiers" },
    { key: "accent", label: "Accent" },
    { key: "detail", label: "SLED badge / detail" },
    { key: "legend", label: "Legends" },
  ];
  const webHidOk = WebHidTransport.isSupported();

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings</h1>
        <p class="page-desc">Studio keyboard colorways, custom keycap editor, transport backend, and JSON backup</p>
      </div>
      <span class="quiet-tag mono">localStorage synced</span>
    </div>

    <!-- 8-Theme Selector -->
    <section class="card stack-16">
      <div class="card-head" style="margin-bottom:0">
        <div>
          <h2 class="card-title">Keyboard themes</h2>
          <div class="card-sub">7 YUNZII B98 PRO colorways plus an editable custom slot stored locally</div>
        </div>
        <span class="quiet-tag mono">${themes.length} slots</span>
      </div>

      <div class="themes-grid">
        ${themes.map((th) => `
          <button class="theme-card ${state.themeId === th.id ? "active" : ""}" data-pick-theme="${th.id}" type="button">
            <div class="field-row">
              <div class="row-8" style="gap:8px;min-width:0;">
                <span style="width:26px;height:26px;border-radius:7px;background:${th.kb.catBg || th.kb.case};color:${th.kb.catTileStroke || th.kb.catStroke || th.kb.legend};border:1px solid rgba(0,0,0,0.12);display:grid;place-items:center;flex-shrink:0;">
                  ${catKnobSvg(16)}
                </span>
                <span style="font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(th.name)}</span>
              </div>
              <span class="mono text-muted" style="font-size:11px;">${th.mode}</span>
            </div>
            <div class="theme-strip">
              <span style="background:${th.kb.case}"></span>
              <span style="background:${th.kb.alpha}"></span>
              <span style="background:${th.kb.mod}"></span>
              <span style="background:${th.kb.accent}"></span>
              <span style="background:${th.kb.detail}"></span>
              <span style="background:${th.kb.legend}"></span>
            </div>
          </button>
        `).join("")}
      </div>
    </section>

    <!-- Custom Theme Editor (Slot #8) -->
    <section class="card stack-16">
      <div class="card-head" style="margin-bottom:0;flex-wrap:wrap;">
        <div>
          <div class="row-8">
            <h2 class="card-title">Custom theme editor (Slot 8)</h2>
            <span class="quiet-tag mono">${ct.kb.keyStyle} · ${overrideCount} key overrides</span>
          </div>
          <div class="card-sub">Quick base colors here, or open Keycap Theme Studio for per-keycap painting, pudding skirts, 6-row gradients &amp; artisan artwork</div>
        </div>
        <div class="row-8">
          <button class="btn btn-sm btn-primary" id="openThemeStudioBtn" type="button">Open Keycap Studio</button>
          <button class="btn btn-sm" id="customActivateBtn" type="button">${state.themeId === "custom" ? "Active theme" : "Use custom theme"}</button>
          <button class="btn btn-sm" id="customImportBtn" type="button">Import JSON</button>
          <button class="btn btn-sm" id="customExportBtn" type="button">Export JSON</button>
          <button class="btn btn-sm" id="customResetBtn" type="button">Reset</button>
        </div>
      </div>

      <div class="field-row" style="flex-wrap:wrap;gap:12px;">
        <div class="row-8">
          <label class="text-secondary" for="customNameInput">Theme name</label>
          <input id="customNameInput" class="input-text" style="width:200px;" value="${escapeHtml(ct.name)}" maxlength="40" />
        </div>
        <div class="row-8">
          <label class="text-secondary" for="settingsPresetSelect">Quick preset</label>
          <select id="settingsPresetSelect" class="select-box" style="height:34px;font-size:12.5px;">
            <option value="">Choose preset…</option>
            ${presets.map((p) => `<option value="${p.id}">${escapeHtml(p.label)}</option>`).join("")}
          </select>
        </div>
        <div class="row-8">
          <span class="text-secondary">Chrome surface</span>
          <div class="seg">
            <button class="seg-btn ${ct.mode === "light" ? "active" : ""}" data-custom-mode="light" type="button">Light</button>
            <button class="seg-btn ${ct.mode === "dark" ? "active" : ""}" data-custom-mode="dark" type="button">Dark</button>
          </div>
        </div>
      </div>

      <div class="custom-color-grid">
        ${colorFields.map((f) => `
          <label class="color-field">
            <input type="color" data-custom-color="${f.key}" value="${ct.kb[f.key]}" />
            <div style="min-width:0;">
              <div style="font-size:12px;font-weight:500;">${f.label}</div>
              <div class="mono text-muted" style="font-size:11px;">${ct.kb[f.key]}</div>
            </div>
          </label>
        `).join("")}
      </div>
    </section>

    <!-- Preferences & Backup -->
    <section class="split-2">
      <div class="card stack-16">
        <h2 class="card-title">Studio preferences &amp; transport</h2>

        <div class="field-row" style="flex-wrap:wrap;">
          <div>
            <div style="font-size:13px;font-weight:500;">Start page</div>
            <div class="text-muted">First screen opened when Studio launches</div>
          </div>
          <div class="seg">
            <button class="seg-btn ${state.startPage === "overview" ? "active" : ""}" data-start-page="overview" type="button">Overview</button>
            <button class="seg-btn ${state.startPage === "perkey" ? "active" : ""}" data-start-page="perkey" type="button">Per-Key RGB</button>
            <button class="seg-btn ${state.startPage === "effects" ? "active" : ""}" data-start-page="effects" type="button">Effects &amp; LED</button>
          </div>
        </div>

        <div class="field-row" style="padding-top:12px;border-top:1px solid var(--hairline);">
          <div>
            <div style="font-size:13px;font-weight:500;">HID transport backend</div>
            <div class="text-muted">WebHID in Chromium/Edge; ready for Rust hidapi in Tauri (Phase 4)</div>
          </div>
          <span class="quiet-tag ${webHidOk ? "ok" : "warn"} mono">${webHidOk ? "WebHID ready" : "No WebHID"}</span>
        </div>

        <div class="field-row" style="padding-top:12px;border-top:1px solid var(--hairline);">
          <div>
            <div style="font-size:13px;font-weight:500;">Language</div>
            <div class="text-muted">Cyrillic font stack ready (i, ї, є, ґ)</div>
          </div>
          <span class="quiet-tag ok">English</span>
        </div>
      </div>

      <div class="card stack-12" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div class="stack-8">
          <h2 class="card-title">Configuration backup</h2>
          <p class="text-secondary" style="margin:0;">Export all 8 Per-Key profiles, local keymap draft, matrix RGB state, BLED/SLED, indicator rules, sleep timers, and custom theme as a single portable JSON file.</p>
        </div>
        <div class="row-8">
          <button class="btn btn-primary" id="settingsExportAllBtn" type="button">Export full backup</button>
          <button class="btn" id="settingsImportAllBtn" type="button">Import backup</button>
        </div>
      </div>
    </section>
  `;
}

export function bindSettings(app) {
  const { state } = app;
  const presets = buildCustomThemePresets(KB_KEYS);

  document.querySelectorAll("[data-pick-theme]").forEach((b) => {
    b.onclick = () => app.setTheme(b.dataset.pickTheme, true);
  });

  document.getElementById("openThemeStudioBtn").onclick = () => app.navigate("theme_studio");
  document.getElementById("customActivateBtn").onclick = () => app.setTheme("custom", true);
  document.getElementById("customNameInput").onchange = (e) => {
    state.customTheme.name = e.target.value.trim().slice(0, 40) || DEFAULT_CUSTOM_THEME.name;
    app.persistPrefsNow();
    app.renderAll();
  };
  document.getElementById("settingsPresetSelect").onchange = (e) => {
    const preset = presets.find((p) => p.id === e.target.value);
    if (!preset) return;
    state.customTheme = preset.build();
    state.tsPresetKey = preset.id;
    state.themeId = "custom";
    app.persistPrefsNow();
    applyThemeTokens(getActiveTheme(state));
    app.renderAll();
    showToast(`Loaded preset: ${state.customTheme.name}`);
  };
  document.querySelectorAll("[data-custom-mode]").forEach((b) => {
    b.onclick = () => {
      state.customTheme.mode = b.dataset.customMode;
      state.themeId = "custom";
      app.persistPrefsNow();
      applyThemeTokens(getActiveTheme(state));
      app.renderAll();
    };
  });
  document.querySelectorAll("[data-custom-color]").forEach((inp) => {
    inp.oninput = () => {
      const key = inp.dataset.customColor;
      const kb = state.customTheme.kb;
      const prevCase = kb.case;
      const hex = inp.value.toUpperCase();
      kb[key] = hex;
      if (key === "case" && (!kb.knobBg || kb.knobBg === prevCase)) {
        kb.knobBg = hex;
        kb.catBg = hex;
        kb.catFill = hex;
      }
      if (key === "case" || key === "legend") {
        const knob = kb.knobBg || kb.case;
        kb.catStroke = contrastRatio(knob, kb.legend) >= 4.5 ? kb.legend : readableInk(knob);
        kb.catTileStroke = kb.catStroke;
      }
      state.themeId = "custom";
      app.persistPrefsDebounced();
      applyThemeTokens(getActiveTheme(state));
      app.renderChromeOnly();
      inp.nextElementSibling.lastElementChild.textContent = hex;
    };
    inp.onchange = () => {
      app.persistPrefsNow();
      app.renderPage();
    };
  });

  document.getElementById("customExportBtn").onclick = () => {
    const payload = sanitizeCustomTheme(state.customTheme, VALID_KEY_ID_SET);
    downloadJson(payload, "b98pro-custom-theme.json");
  };
  document.getElementById("customImportBtn").onclick = () => {
    triggerJsonImport((json) => {
      const src = (json && typeof json === "object") ? (json.theme || json) : null;
      if (src && (src.kb || src.chassis || src.defaults || src.keyOverrides)) {
        state.customTheme = sanitizeCustomTheme(json, VALID_KEY_ID_SET);
        state.tsPresetKey = "";
        state.themeId = "custom";
        app.persistPrefsNow();
        applyThemeTokens(getActiveTheme(state));
        app.renderAll();
        showToast(`Imported theme: ${state.customTheme.name}`);
      } else {
        showToast("Invalid theme JSON");
      }
    });
  };
  document.getElementById("customResetBtn").onclick = () => {
    state.customTheme = sanitizeCustomTheme(DEFAULT_CUSTOM_THEME, VALID_KEY_ID_SET);
    state.tsPresetKey = "";
    persistPrefs(state);
    applyThemeTokens(getActiveTheme(state));
    app.renderAll();
    showToast("Custom theme reset");
  };

  document.querySelectorAll("[data-start-page]").forEach((b) => {
    b.onclick = () => {
      state.startPage = b.dataset.startPage;
      app.persistPrefsNow();
      app.renderPage();
      showToast(`Start page set to ${b.textContent}`);
    };
  });

  document.getElementById("settingsExportAllBtn").onclick = () => app.exportFullBackup();
  document.getElementById("settingsImportAllBtn").onclick = () => app.importFullBackup();
}
