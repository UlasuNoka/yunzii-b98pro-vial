import { KB_KEYS, KEY_BY_ID } from "../../data/geometry.js";
import {
  DEFAULT_CUSTOM_THEME,
  SKIRT_FINISH_PRESETS,
  applyThemeTokens,
  buildCustomThemePresets,
  clampOpacity,
  contrastRatio,
  escapeHtml,
  hexToHsv,
  hexToRgba,
  hsvToHex,
  lerpHex,
  readableInk,
  resolveKeycapAppearance,
  sanitizeCustomTheme,
} from "../../data/themes.js";
import {
  VALID_KEY_ID_SET,
  getActiveTheme,
} from "../../state/store.js";
import {
  downloadJson,
  showToast,
  triggerJsonImport,
} from "../chrome.js";
import { ICONS } from "../icons.js";
import { patchThemeKeyElement, renderKeyboardMarkup } from "../keyboard_view.js";

const STUDIO_SWATCHES = [
  "#E5E7E9", "#C5C8CC", "#A3A6AA", "#74706A", "#525458", "#3A3E45",
  "#25292E", "#F8DDC4", "#D3AE9D", "#F4BED6", "#96BB90", "#91B1CF",
];

const QUICK_ZONES = [
  { id: "alpha", label: "Alphas", match: (k) => k.zone === "alpha" || k.zone === "wasd" },
  { id: "mod", label: "Mods", match: (k) => k.zone === "mod" },
  { id: "f", label: "F-row", match: (k) => k.zone === "f" },
  { id: "num", label: "Numpad", match: (k) => k.zone === "num" },
  { id: "arrow", label: "Arrows", match: (k) => k.zone === "arrow" },
  { id: "all", label: "All 100", match: () => true },
];

const HOUSING_OPTIONS = [
  { id: "solid", label: "Solid" },
  { id: "pudding", label: "Pudding" },
  { id: "translucent", label: "Clear" },
];

const BRUSH_HOUSING_OPTIONS = [
  { id: "keep", label: "Keep / Auto" },
  ...HOUSING_OPTIONS,
];

function pruneOverride(ct, keyId) {
  const ov = ct.keyOverrides[keyId];
  if (ov && Object.keys(ov).length === 0) {
    delete ct.keyOverrides[keyId];
  }
}

function getOrCreateOverride(ct, keyId) {
  if (!ct.keyOverrides[keyId]) ct.keyOverrides[keyId] = {};
  return ct.keyOverrides[keyId];
}

function resolveBrushFg(state) {
  if (state.tsBrushFgMode === "dark") return "#1C1819";
  if (state.tsBrushFgMode === "light") return "#F3F4F6";
  if (state.tsBrushFgMode === "custom") return state.tsBrushFgCustom;
  return "auto";
}

function slugifyName(name) {
  return String(name || "custom")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "custom";
}

async function downscaleArtFileToDataUrl(file) {
  const allowed = new Set(["image/png", "image/jpeg", "image/webp"]);
  if (!allowed.has(file.type)) {
    throw new Error("Only PNG, JPEG, or WebP images are supported");
  }
  const bitmap = await (typeof createImageBitmap === "function"
    ? createImageBitmap(file)
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Could not decode image"));
          img.src = String(reader.result);
        };
        reader.onerror = () => reject(new Error("Could not read image file"));
        reader.readAsDataURL(file);
      }));

  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const w = bitmap.width;
  const h = bitmap.height;
  const side = Math.min(w, h);
  const sx = Math.floor((w - side) / 2);
  const sy = Math.floor((h - side) / 2);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 96, 96);
  if (typeof bitmap.close === "function") bitmap.close();

  let dataUrl = canvas.toDataURL("image/webp", 0.85);
  if (!dataUrl.startsWith("data:image/webp;base64,")) {
    dataUrl = canvas.toDataURL("image/png");
  }
  if (dataUrl.length > 65536) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.80);
  }
  if (!/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 65536) {
    throw new Error("Compressed artwork exceeds 64 KB limit");
  }
  return dataUrl;
}

function renderInspectorInner(state) {
  const ct = state.customTheme;
  const key = KEY_BY_ID.get(state.tsSelectedKeyId) || KB_KEYS[0];
  const ov = ct.keyOverrides[key.id] || {};
  const cap = resolveKeycapAppearance(key, getActiveTheme(state));
  const artMode = ov.art ? "image" : ov.noveltyDot ? "dot" : "text";
  const effectivePudding = cap.style === "pudding";
  const skirtIsCustom = ov.skirt !== undefined || ov.skirtOpacity !== undefined;
  const selSkirtColor = ov.skirt || ct.kb.skirt;
  const selSkirtPct = Math.round((ov.skirtOpacity !== undefined ? ov.skirtOpacity : ct.kb.skirtOpacity) * 100);
  const globalStyleLabel = HOUSING_OPTIONS.find((h) => h.id === ct.kb.keyStyle)?.label || "Solid";

  return `
    <div class="field-row" style="flex-wrap:wrap;gap:8px;">
      <div>
        <h3 class="card-title">Selected keycap</h3>
        <div class="card-sub mono">[${key.row},${key.col}] ${escapeHtml(key.label)} · ${cap.bg} · ${cap.style}</div>
      </div>
      <button class="btn btn-sm" id="tsResetSelKeyBtn" type="button" ${cap.hasOverride ? "" : "disabled"}>Reset key</button>
    </div>

    <div class="field-row" style="flex-wrap:wrap;gap:10px;">
      <label class="text-secondary" for="tsSelLegendInput">Visual legend</label>
      <input
        id="tsSelLegendInput"
        class="input-text mono"
        style="width:168px;height:32px;"
        maxlength="12"
        placeholder="${escapeHtml(key.label)}"
        value="${escapeHtml(ov.label || "")}"
      />
    </div>

    <div class="stack-8">
      <div class="field-row">
        <span class="text-secondary">Per-key housing</span>
        <span class="text-muted mono">${ov.style ? `override: ${ov.style}` : `auto (${ct.kb.keyStyle})`}</span>
      </div>
      <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(4,1fr);">
        <button class="seg-btn ${!ov.style ? "active" : ""}" data-sel-style="auto" type="button">Auto (${globalStyleLabel})</button>
        ${HOUSING_OPTIONS.map((opt) => `
          <button class="seg-btn ${ov.style === opt.id ? "active" : ""}" data-sel-style="${opt.id}" type="button">${opt.label}</button>
        `).join("")}
      </div>
    </div>

    ${effectivePudding ? `
      <div class="stack-8" style="padding-top:10px;border-top:1px solid var(--hairline);">
        <div class="field-row" style="flex-wrap:wrap;">
          <span class="text-secondary">Per-key pudding skirt</span>
          <div class="seg">
            <button class="seg-btn ${!skirtIsCustom ? "active" : ""}" data-sel-skirt-mode="auto" type="button">Auto (global)</button>
            <button class="seg-btn ${skirtIsCustom ? "active" : ""}" data-sel-skirt-mode="custom" type="button">Custom</button>
          </div>
        </div>
        ${skirtIsCustom ? `
          <div class="row-12" style="align-items:center;">
            <label class="color-chip" style="min-width:128px;">
              <input id="tsSelSkirtColor" type="color" value="${selSkirtColor}" />
              <span class="mono" id="tsSelSkirtHex" style="font-size:11.5px;">${selSkirtColor}</span>
            </label>
            <div style="flex:1;min-width:120px;" class="stack-8">
              <div class="field-row text-muted mono"><span>Opacity</span><span id="tsSelSkirtOpVal">${selSkirtPct}%</span></div>
              <input id="tsSelSkirtOpacity" type="range" min="20" max="100" step="1" value="${selSkirtPct}" />
            </div>
          </div>
          <div class="row-8" style="gap:6px;">
            ${SKIRT_FINISH_PRESETS.map((p) => `
              <button class="btn btn-sm" data-sel-skirt-preset="${p.id}" type="button">${p.label}</button>
            `).join("")}
          </div>
        ` : `
          <div class="text-muted mono">Inherits global skirt ${ct.kb.skirt} @ ${Math.round(ct.kb.skirtOpacity * 100)}%</div>
        `}
      </div>
    ` : ""}

    <div class="stack-8" style="padding-top:10px;border-top:1px solid var(--hairline);">
      <div class="field-row">
        <span class="text-secondary">Cap artwork</span>
        <span class="text-muted">Visual only · Keymap always shows real keycodes</span>
      </div>
      <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
        <button class="seg-btn ${artMode === "text" ? "active" : ""}" data-sel-art="text" type="button">Text only</button>
        <button class="seg-btn ${artMode === "dot" ? "active" : ""}" data-sel-art="dot" type="button">Color dot</button>
        <button class="seg-btn ${artMode === "image" ? "active" : ""}" data-sel-art="image" type="button">Image</button>
      </div>
      ${artMode === "dot" ? `
        <div class="field-row">
          <span class="text-muted">Novelty emblem color</span>
          <label class="color-chip">
            <input id="tsSelDotColor" type="color" value="${ov.noveltyDot || "#3B82F6"}" />
            <span class="mono" id="tsSelDotHex" style="font-size:11.5px;">${ov.noveltyDot || "#3B82F6"}</span>
          </label>
        </div>
      ` : artMode === "image" ? `
        <div class="field-row" style="flex-wrap:wrap;">
          <div class="row-8">
            ${ov.art ? `<img src="${ov.art}" alt="Cap preview" style="width:34px;height:34px;border-radius:6px;object-fit:cover;border:1px solid var(--hairline-strong);" />` : ""}
            <span class="text-muted">${ov.art ? "96x96 raster artwork attached" : "Upload PNG, JPEG, or WebP (auto-cropped to 96x96)"}</span>
          </div>
          <div class="row-8">
            <button class="btn btn-sm" id="tsUploadArtBtn" type="button">${ov.art ? "Replace image" : "Upload image"}</button>
            ${ov.art ? `<button class="btn btn-sm btn-danger" id="tsClearArtBtn" type="button">Remove</button>` : ""}
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

export function renderThemeStudio(state) {
  const ct = state.customTheme;
  const presets = buildCustomThemePresets(KB_KEYS);
  const overrideCount = Object.keys(ct.keyOverrides || {}).length;
  const hsv = hexToHsv(state.tsBrushColor);
  const skirtPct = Math.round((ct.kb.skirtOpacity ?? 0.85) * 100);
  const skirtRgba = hexToRgba(ct.kb.skirt, ct.kb.skirtOpacity);
  const alphaInk = contrastRatio(ct.kb.alpha, ct.kb.legend) >= 4.5 ? ct.kb.legend : readableInk(ct.kb.alpha);
  const isBuiltinPreview = state.themeId !== "custom";

  const chassisChips = [
    { key: "case", label: "Case frame", val: ct.kb.case },
    { key: "plate", label: "Switch plate", val: ct.kb.plate },
    { key: "detail", label: "SLED badge", val: ct.kb.detail },
    { key: "knobBg", label: "Cat Knob fill", val: ct.kb.knobBg || ct.kb.case },
    { key: "catStroke", label: "Cat Knob line", val: ct.kb.catStroke },
  ];

  const baseDefaultChips = [
    { key: "alpha", label: "Default alphas", val: ct.kb.alpha },
    { key: "mod", label: "Default mods", val: ct.kb.mod },
    { key: "accent", label: "Default accents", val: ct.kb.accent },
    { key: "legend", label: "Default legends", val: ct.kb.legend },
  ];

  return `
    <div class="page-header">
      <div class="row-12">
        <button class="btn btn-sm" id="tsBackBtn" type="button">← Settings</button>
        <div>
          <h1 class="page-title">Keycap Theme Studio</h1>
          <p class="page-desc">Slot 8 visual editor — per-keycap colors, pudding skirts &amp; artwork (local only)</p>
        </div>
      </div>
      <div class="row-8">
        <select id="tsPresetSelect" class="select-box" style="height:30px;font-size:12px;" aria-label="Load starting preset">
          <option value="">Load starting preset…</option>
          ${presets.map((p) => `<option value="${p.id}" ${state.tsPresetKey === p.id ? "selected" : ""}>${escapeHtml(p.label)}</option>`).join("")}
        </select>
        <button class="btn btn-sm" id="tsImportBtn" type="button">Import JSON</button>
        <button class="btn btn-sm" id="tsCopyBtn" type="button">Copy JSON</button>
        <button class="btn btn-sm btn-primary" id="tsExportBtn" type="button">Export JSON</button>
      </div>
    </div>

    ${isBuiltinPreview ? `
      <div class="inline-notice warn" role="status">
        <span>Previewing built-in colorway <strong>${escapeHtml(getActiveTheme(state).name)}</strong> — any edit automatically switches back to Custom (Slot 8).</span>
        <button class="btn btn-sm btn-primary" id="tsResumeCustomBtn" type="button">Switch to Slot 8</button>
      </div>
    ` : ""}

    <!-- Interactive Keyboard Canvas -->
    <section class="card stack-12">
      <div class="pk-toolbar">
        <div class="tool-group">
          ${[
            { id: "brush", icon: "brush", label: "Paint cap" },
            { id: "select", icon: "overview", label: "Select key" },
            { id: "pipette", icon: "pipette", label: "Eyedropper" },
            { id: "eraser", icon: "eraser", label: "Reset key" },
          ].map((tool) => `
            <button class="btn btn-sm ${state.tsTool === tool.id ? "is-active" : ""}" data-ts-tool="${tool.id}" type="button">
              ${ICONS[tool.icon]}<span>${tool.label}</span>
            </button>
          `).join("")}
        </div>

        <div class="tool-group">
          <span class="text-muted">Brush housing</span>
          <div class="seg">
            ${BRUSH_HOUSING_OPTIONS.map((opt) => `
              <button class="seg-btn ${state.tsBrushStyle === opt.id ? "active" : ""}" data-ts-brush-style="${opt.id}" type="button">${opt.label}</button>
            `).join("")}
          </div>
          <button class="btn btn-sm" id="tsApplyHousingAllBtn" type="button" title="Set global housing and clear per-key housing overrides">Apply housing to all</button>
        </div>
      </div>

      <div class="field-row" style="flex-wrap:wrap;gap:8px;">
        <div class="row-8" style="gap:5px;">
          <span class="text-muted">Fill row:</span>
          ${[0, 1, 2, 3, 4, 5].map((r) => `
            <button class="btn btn-sm mono" data-ts-fill-row="${r}" type="button">R${r}</button>
          `).join("")}
          <span class="text-muted" style="margin-left:4px;">Zone:</span>
          ${QUICK_ZONES.map((z) => `
            <button class="btn btn-sm" data-ts-fill-zone="${z.id}" type="button">${z.label}</button>
          `).join("")}
        </div>
        <span class="mono text-muted" id="tsOverrideCount">${overrideCount} / 100 overrides · ${ct.kb.keyStyle}</span>
      </div>

      ${renderKeyboardMarkup(state, { interactive: true, dimPlate: false, showLed: false, mode: "theme" })}

      <div class="field-row" style="flex-wrap:wrap;">
        <span class="mono text-muted" id="tsHoverReadout">${escapeHtml(state.tsHoverInfo)}</span>
        <span class="text-muted">Per-Key RGB glows through translucent pudding skirts on Overview &amp; Per-Key RGB.</span>
      </div>
    </section>

    <!-- Bottom 7 / 5 Split -->
    <section class="split-7-5" style="align-items:start;">
      <!-- Left Column: Brush + 6-Row Gradient + Selected Key Inspector -->
      <div class="stack-12">
        <div class="card stack-12">
          <div class="field-row">
            <h2 class="card-title">Keycap brush &amp; legend</h2>
            <div class="row-8">
              <span id="tsBrushSwatch" class="swatch-btn" style="width:24px;height:24px;background:${state.tsBrushColor};pointer-events:none;"></span>
              <input id="tsBrushHexInput" class="input-text mono" style="width:94px;height:30px;font-size:12px;" value="${state.tsBrushColor}" maxlength="7" aria-label="Brush hex color" />
            </div>
          </div>

          <div class="stack-8">
            <div class="field-row text-muted mono"><span>Hue</span><span id="tsHueVal">${hsv.h}°</span></div>
            <input id="tsHue" type="range" min="0" max="359" value="${hsv.h}" style="background:linear-gradient(90deg,#ff3b30,#ffcc00,#34c759,#00c7be,#007aff,#af52de,#ff2d55,#ff3b30);" />

            <div class="field-row text-muted mono"><span>Saturation</span><span id="tsSatVal">${hsv.s}%</span></div>
            <input id="tsSat" type="range" min="0" max="100" value="${hsv.s}" />

            <div class="field-row text-muted mono"><span>Value</span><span id="tsValVal">${hsv.v}%</span></div>
            <input id="tsVal" type="range" min="0" max="100" value="${hsv.v}" />
          </div>

          <div class="swatch-strip">
            ${STUDIO_SWATCHES.map((hex) => `
              <button class="swatch-btn ${state.tsBrushColor.toUpperCase() === hex ? "active" : ""}" data-ts-swatch="${hex}" style="background:${hex}" title="${hex}" type="button"></button>
            `).join("")}
          </div>

          <div class="field-row" style="flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--hairline);">
            <span class="text-secondary">Legend ink</span>
            <div class="row-8">
              <div class="seg">
                ${[
                  { id: "auto", label: "Auto WCAG" },
                  { id: "dark", label: "Dark" },
                  { id: "light", label: "White" },
                  { id: "custom", label: "Custom" },
                ].map((m) => `
                  <button class="seg-btn ${state.tsBrushFgMode === m.id ? "active" : ""}" data-ts-fg-mode="${m.id}" type="button">${m.label}</button>
                `).join("")}
              </div>
              <input id="tsBrushFgCustom" type="color" value="${state.tsBrushFgCustom}" ${state.tsBrushFgMode === "custom" ? "" : "hidden"} style="width:28px;height:28px;border:1px solid var(--hairline-strong);border-radius:6px;padding:0;background:transparent;cursor:pointer;" />
            </div>
          </div>
        </div>

        <div class="card stack-12">
          <div class="field-row">
            <h2 class="card-title">6-row gradient generator</h2>
            <span class="text-muted mono">R0 → R5 linear blend</span>
          </div>
          <div class="row-12" style="align-items:center;">
            <label class="color-chip">
              <input id="tsGradTop" type="color" value="${state.tsGradTop}" />
              <div>
                <div style="font-size:11.5px;font-weight:500;">Top (R0)</div>
                <div class="mono text-muted" id="tsGradTopHex" style="font-size:10.5px;">${state.tsGradTop}</div>
              </div>
            </label>
            <div id="tsGradBar" class="grad-preview-bar" style="background:linear-gradient(90deg, ${state.tsGradTop}, ${state.tsGradBot});"></div>
            <label class="color-chip">
              <input id="tsGradBot" type="color" value="${state.tsGradBot}" />
              <div>
                <div style="font-size:11.5px;font-weight:500;">Bottom (R5)</div>
                <div class="mono text-muted" id="tsGradBotHex" style="font-size:10.5px;">${state.tsGradBot}</div>
              </div>
            </label>
            <button class="btn btn-sm btn-primary" id="tsApplyGradBtn" type="button">Apply 6-row gradient</button>
          </div>
        </div>

        <div class="card stack-12" id="tsInspectorCard">
          ${renderInspectorInner(state)}
        </div>
      </div>

      <!-- Right Column: Chassis + Global Pudding Skirt + Base Defaults -->
      <div class="stack-12">
        <div class="card stack-12">
          <div class="field-row" style="flex-wrap:wrap;">
            <h2 class="card-title">Chassis &amp; hardware</h2>
            <div class="seg">
              <button class="seg-btn ${ct.mode === "light" ? "active" : ""}" data-ts-mode="light" type="button">Light UI</button>
              <button class="seg-btn ${ct.mode === "dark" ? "active" : ""}" data-ts-mode="dark" type="button">Dark UI</button>
            </div>
          </div>

          <div class="field-row" style="gap:10px;">
            <label class="text-secondary" for="tsThemeName">Theme name</label>
            <input id="tsThemeName" class="input-text" style="flex:1;max-width:260px;height:32px;" maxlength="40" value="${escapeHtml(ct.name)}" />
          </div>

          <div class="custom-color-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            ${chassisChips.map((c) => `
              <label class="color-field">
                <input type="color" data-ts-kb="${c.key}" value="${c.val}" />
                <div style="min-width:0;">
                  <div style="font-size:12px;font-weight:500;">${c.label}</div>
                  <div class="mono text-muted" style="font-size:11px;">${c.val}</div>
                </div>
              </label>
            `).join("")}
          </div>
        </div>

        <div class="card stack-12">
          <div class="field-row">
            <div>
              <h2 class="card-title">Global pudding skirt</h2>
              <div class="card-sub">Translucent polycarbonate base color &amp; opacity for all pudding keycaps</div>
            </div>
            <span class="quiet-tag mono" id="tsGlobalSkirtTag">${ct.kb.skirt} · ${skirtPct}%</span>
          </div>

          <div class="skirt-preview-row" id="tsSkirtPreviewStage" style="background:${ct.kb.plate};">
            <div class="skirt-mini-cap" id="tsSkirtMiniCap" style="--mini-skirt:${skirtRgba};--mini-top:${ct.kb.alpha};--mini-ink:${alphaInk};">
              <span class="skirt-mini-top">A</span>
            </div>
            <div class="stack-8" style="flex:1;min-width:0;">
              <div class="row-8">
                <label class="color-chip">
                  <input id="tsGlobalSkirtColor" type="color" value="${ct.kb.skirt}" />
                  <span class="mono" id="tsGlobalSkirtHex" style="font-size:11.5px;">${ct.kb.skirt}</span>
                </label>
                <div style="flex:1;min-width:110px;" class="stack-8">
                  <div class="field-row text-muted mono"><span>Opacity</span><span id="tsGlobalSkirtOpVal">${skirtPct}%</span></div>
                  <input id="tsGlobalSkirtOpacity" type="range" min="20" max="100" step="1" value="${skirtPct}" />
                </div>
              </div>
            </div>
          </div>

          <div class="row-8" style="gap:6px;">
            ${SKIRT_FINISH_PRESETS.map((p) => `
              <button class="btn btn-sm" data-ts-skirt-preset="${p.id}" type="button">${p.label}</button>
            `).join("")}
          </div>
          ${ct.kb.keyStyle !== "pudding" ? `
            <div class="text-muted">Tip: pick <strong>Pudding</strong> in Brush housing and click <strong>Apply housing to all</strong> to preview skirts across the full board.</div>
          ` : ""}
        </div>

        <div class="card stack-12">
          <div class="field-row">
            <div>
              <h2 class="card-title">Base defaults</h2>
              <div class="card-sub">Fallback colors for keys without per-key overrides</div>
            </div>
            <button class="btn btn-sm btn-danger" id="tsClearOverridesBtn" type="button" ${overrideCount > 0 ? "" : "disabled"}>Clear overrides (${overrideCount})</button>
          </div>

          <div class="custom-color-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            ${baseDefaultChips.map((c) => `
              <label class="color-field">
                <input type="color" data-ts-base="${c.key}" value="${c.val}" />
                <div style="min-width:0;">
                  <div style="font-size:12px;font-weight:500;">${c.label}</div>
                  <div class="mono text-muted" style="font-size:11px;">${c.val}</div>
                </div>
              </label>
            `).join("")}
          </div>

          <div class="field-row" style="padding-top:10px;border-top:1px solid var(--hairline);">
            <span class="text-muted">Restore factory Slot 8 defaults</span>
            <button class="btn btn-sm" id="tsResetThemeBtn" type="button">Reset Slot 8</button>
          </div>
        </div>
      </div>
    </section>
  `;
}

export function bindThemeStudio(app) {
  const { state } = app;
  const presets = buildCustomThemePresets(KB_KEYS);

  let isDragging = false;
  let dirtyAfterDrag = false;
  let artInput = document.getElementById("tsArtUploadInput");
  if (!artInput) {
    artInput = document.createElement("input");
    artInput.id = "tsArtUploadInput";
    artInput.type = "file";
    artInput.accept = "image/png,image/jpeg,image/webp";
    artInput.style.display = "none";
    document.body.appendChild(artInput);
  }

  const ensureCustomActive = () => {
    if (state.themeId !== "custom") {
      state.themeId = "custom";
      applyThemeTokens(getActiveTheme(state));
      app.renderChromeOnly();
      const notice = document.querySelector(".inline-notice.warn");
      if (notice) notice.remove();
    }
  };

  const updateOverrideReadout = () => {
    const cnt = Object.keys(state.customTheme.keyOverrides || {}).length;
    const el = document.getElementById("tsOverrideCount");
    if (el) el.textContent = `${cnt} / 100 overrides · ${state.customTheme.kb.keyStyle}`;
    const clrBtn = document.getElementById("tsClearOverridesBtn");
    if (clrBtn) {
      clrBtn.disabled = cnt === 0;
      clrBtn.textContent = `Clear overrides (${cnt})`;
    }
  };

  const patchAllBoardKeys = () => {
    const th = getActiveTheme(state);
    document.querySelectorAll("#kbFrameEl .kb-key").forEach((el) => {
      const k = KEY_BY_ID.get(el.dataset.keyId);
      if (k) patchThemeKeyElement(el, k, th, state.tsSelectedKeyId === k.id);
    });
    updateOverrideReadout();
  };

  const patchSelectedKeyOnBoard = (keyId = state.tsSelectedKeyId) => {
    const el = document.querySelector(`#kbFrameEl .kb-key[data-key-id="${keyId}"]`);
    const k = KEY_BY_ID.get(keyId);
    if (el && k) {
      patchThemeKeyElement(el, k, getActiveTheme(state), state.tsSelectedKeyId === keyId);
    }
    updateOverrideReadout();
  };

  const selectKeyId = (nextId, { refreshInspector = true } = {}) => {
    if (!KEY_BY_ID.has(nextId)) return;
    const prevId = state.tsSelectedKeyId;
    if (prevId !== nextId) {
      const prevEl = document.querySelector(`#kbFrameEl .kb-key[data-key-id="${prevId}"]`);
      if (prevEl) prevEl.classList.remove("is-selected");
      state.tsSelectedKeyId = nextId;
      const nextEl = document.querySelector(`#kbFrameEl .kb-key[data-key-id="${nextId}"]`);
      if (nextEl) nextEl.classList.add("is-selected");
    }
    if (refreshInspector) {
      refreshInspectorCard();
    }
  };

  const syncBrushControlsDom = () => {
    const hsv = hexToHsv(state.tsBrushColor);
    const hEl = document.getElementById("tsHue");
    const sEl = document.getElementById("tsSat");
    const vEl = document.getElementById("tsVal");
    if (hEl) hEl.value = hsv.h;
    if (sEl) sEl.value = hsv.s;
    if (vEl) vEl.value = hsv.v;
    const hv = document.getElementById("tsHueVal");
    const sv = document.getElementById("tsSatVal");
    const vv = document.getElementById("tsValVal");
    if (hv) hv.textContent = `${hsv.h}°`;
    if (sv) sv.textContent = `${hsv.s}%`;
    if (vv) vv.textContent = `${hsv.v}%`;
    const hexIn = document.getElementById("tsBrushHexInput");
    if (hexIn) hexIn.value = state.tsBrushColor;
    const sw = document.getElementById("tsBrushSwatch");
    if (sw) sw.style.background = state.tsBrushColor;
    document.querySelectorAll("[data-ts-swatch]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tsSwatch.toUpperCase() === state.tsBrushColor.toUpperCase());
    });
  };

  const applyBrushToKey = (keyId) => {
    const ct = state.customTheme;
    const ov = getOrCreateOverride(ct, keyId);
    ov.bg = state.tsBrushColor;
    ov.fg = resolveBrushFg(state);
    if (state.tsBrushStyle !== "keep") {
      if (state.tsBrushStyle === ct.kb.keyStyle) {
        delete ov.style;
      } else {
        ov.style = state.tsBrushStyle;
      }
    }
    pruneOverride(ct, keyId);
  };

  const handleKeyPointerAction = (el, { isDragMove = false } = {}) => {
    const keyId = el.dataset.keyId;
    const key = KEY_BY_ID.get(keyId);
    if (!key) return;

    if (state.tsTool === "select") {
      if (!isDragMove) selectKeyId(keyId, { refreshInspector: true });
      return;
    }

    if (state.tsTool === "pipette") {
      if (isDragMove) return;
      const cap = resolveKeycapAppearance(key, getActiveTheme(state));
      state.tsBrushColor = cap.bg;
      state.tsTool = "brush";
      selectKeyId(keyId, { refreshInspector: true });
      syncBrushControlsDom();
      document.querySelectorAll("[data-ts-tool]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tsTool === state.tsTool);
      });
      showToast(`Picked ${cap.bg}`);
      return;
    }

    ensureCustomActive();
    if (!isDragMove) {
      selectKeyId(keyId, { refreshInspector: false });
    }

    if (state.tsTool === "brush") {
      applyBrushToKey(keyId);
      patchThemeKeyElement(el, key, getActiveTheme(state), state.tsSelectedKeyId === keyId);
      updateOverrideReadout();
      dirtyAfterDrag = true;
      app.persistPrefsDebounced();
    } else if (state.tsTool === "eraser") {
      if (keyId in state.customTheme.keyOverrides) {
        delete state.customTheme.keyOverrides[keyId];
        patchThemeKeyElement(el, key, getActiveTheme(state), state.tsSelectedKeyId === keyId);
        updateOverrideReadout();
        dirtyAfterDrag = true;
        app.persistPrefsDebounced();
      }
    }
  };

  const stopDragging = () => {
    if (!isDragging) return;
    isDragging = false;
    if (dirtyAfterDrag || state.tsTool === "brush" || state.tsTool === "eraser") {
      dirtyAfterDrag = false;
      refreshInspectorCard();
    }
  };
  window.addEventListener("mouseup", stopDragging, { passive: true });
  app.registerPageCleanup(() => window.removeEventListener("mouseup", stopDragging));

  // Inspector sub-binding (refreshed in-place without rebuilding keyboard canvas)
  function bindInspectorControls() {
    const ct = state.customTheme;
    const keyId = state.tsSelectedKeyId;
    const key = KEY_BY_ID.get(keyId);
    if (!key) return;

    const resetBtn = document.getElementById("tsResetSelKeyBtn");
    if (resetBtn) {
      resetBtn.onclick = () => {
        ensureCustomActive();
        delete ct.keyOverrides[keyId];
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
        refreshInspectorCard();
      };
    }

    const legendInp = document.getElementById("tsSelLegendInput");
    if (legendInp) {
      legendInp.oninput = () => {
        ensureCustomActive();
        const val = legendInp.value.trim().slice(0, 12);
        if (val) {
          getOrCreateOverride(ct, keyId).label = val;
        } else if (ct.keyOverrides[keyId]) {
          delete ct.keyOverrides[keyId].label;
          pruneOverride(ct, keyId);
        }
        patchSelectedKeyOnBoard(keyId);
        const rst = document.getElementById("tsResetSelKeyBtn");
        if (rst) rst.disabled = !ct.keyOverrides[keyId];
        app.persistPrefsDebounced();
      };
    }

    document.querySelectorAll("[data-sel-style]").forEach((btn) => {
      btn.onclick = () => {
        ensureCustomActive();
        const chosen = btn.dataset.selStyle;
        if (chosen === "auto" || chosen === ct.kb.keyStyle) {
          if (ct.keyOverrides[keyId]) {
            delete ct.keyOverrides[keyId].style;
            pruneOverride(ct, keyId);
          }
        } else {
          getOrCreateOverride(ct, keyId).style = chosen;
        }
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
        refreshInspectorCard();
      };
    });

    document.querySelectorAll("[data-sel-skirt-mode]").forEach((btn) => {
      btn.onclick = () => {
        ensureCustomActive();
        const mode = btn.dataset.selSkirtMode;
        if (mode === "auto") {
          if (ct.keyOverrides[keyId]) {
            delete ct.keyOverrides[keyId].skirt;
            delete ct.keyOverrides[keyId].skirtOpacity;
            pruneOverride(ct, keyId);
          }
        } else {
          const ov = getOrCreateOverride(ct, keyId);
          ov.skirt = ov.skirt || ct.kb.skirt;
          ov.skirtOpacity = ov.skirtOpacity !== undefined ? ov.skirtOpacity : ct.kb.skirtOpacity;
        }
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
        refreshInspectorCard();
      };
    });

    const selSkirtColor = document.getElementById("tsSelSkirtColor");
    if (selSkirtColor) {
      selSkirtColor.oninput = () => {
        ensureCustomActive();
        const hex = selSkirtColor.value.toUpperCase();
        const ov = getOrCreateOverride(ct, keyId);
        ov.skirt = hex;
        if (ov.skirtOpacity === undefined) ov.skirtOpacity = ct.kb.skirtOpacity;
        const hexEl = document.getElementById("tsSelSkirtHex");
        if (hexEl) hexEl.textContent = hex;
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
      };
    }

    const selSkirtOp = document.getElementById("tsSelSkirtOpacity");
    if (selSkirtOp) {
      selSkirtOp.oninput = () => {
        ensureCustomActive();
        const op = clampOpacity(Number(selSkirtOp.value) / 100, ct.kb.skirtOpacity);
        const ov = getOrCreateOverride(ct, keyId);
        ov.skirt = ov.skirt || ct.kb.skirt;
        ov.skirtOpacity = op;
        const valEl = document.getElementById("tsSelSkirtOpVal");
        if (valEl) valEl.textContent = `${Math.round(op * 100)}%`;
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
      };
    }

    document.querySelectorAll("[data-sel-skirt-preset]").forEach((btn) => {
      btn.onclick = () => {
        ensureCustomActive();
        const preset = SKIRT_FINISH_PRESETS.find((p) => p.id === btn.dataset.selSkirtPreset);
        if (!preset) return;
        const ov = getOrCreateOverride(ct, keyId);
        ov.skirt = preset.color || ov.skirt || ct.kb.skirt;
        ov.skirtOpacity = preset.opacity;
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
        refreshInspectorCard();
      };
    });

    document.querySelectorAll("[data-sel-art]").forEach((btn) => {
      btn.onclick = () => {
        ensureCustomActive();
        const mode = btn.dataset.selArt;
        if (mode === "text") {
          if (ct.keyOverrides[keyId]) {
            delete ct.keyOverrides[keyId].noveltyDot;
            delete ct.keyOverrides[keyId].art;
            pruneOverride(ct, keyId);
          }
          patchSelectedKeyOnBoard(keyId);
          app.persistPrefsDebounced();
          refreshInspectorCard();
        } else if (mode === "dot") {
          const ov = getOrCreateOverride(ct, keyId);
          delete ov.art;
          ov.noveltyDot = ov.noveltyDot || "#3B82F6";
          patchSelectedKeyOnBoard(keyId);
          app.persistPrefsDebounced();
          refreshInspectorCard();
        } else if (mode === "image") {
          // Open upload if no image yet; if image already exists, render image controls.
          const ov = ct.keyOverrides[keyId];
          if (ov?.art) {
            refreshInspectorCard();
          } else {
            triggerArtUpload(keyId);
          }
        }
      };
    });

    const dotInp = document.getElementById("tsSelDotColor");
    if (dotInp) {
      dotInp.oninput = () => {
        ensureCustomActive();
        const hex = dotInp.value.toUpperCase();
        const ov = getOrCreateOverride(ct, keyId);
        delete ov.art;
        ov.noveltyDot = hex;
        const hexEl = document.getElementById("tsSelDotHex");
        if (hexEl) hexEl.textContent = hex;
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
      };
    }

    const uploadBtn = document.getElementById("tsUploadArtBtn");
    if (uploadBtn) uploadBtn.onclick = () => triggerArtUpload(keyId);

    const clearArtBtn = document.getElementById("tsClearArtBtn");
    if (clearArtBtn) {
      clearArtBtn.onclick = () => {
        ensureCustomActive();
        if (ct.keyOverrides[keyId]) {
          delete ct.keyOverrides[keyId].art;
          pruneOverride(ct, keyId);
        }
        patchSelectedKeyOnBoard(keyId);
        app.persistPrefsDebounced();
        refreshInspectorCard();
      };
    }
  }

  function triggerArtUpload(targetKeyId) {
    artInput.value = "";
    artInput.onchange = async () => {
      const file = artInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await downscaleArtFileToDataUrl(file);
        ensureCustomActive();
        const ov = getOrCreateOverride(state.customTheme, targetKeyId);
        delete ov.noveltyDot;
        ov.art = dataUrl;
        patchSelectedKeyOnBoard(targetKeyId);
        app.persistPrefsNow();
        refreshInspectorCard();
        showToast("Attached 96x96 cap artwork");
      } catch (err) {
        showToast(err.message || "Failed to load cap image");
      }
    };
    artInput.click();
  }

  function refreshInspectorCard() {
    const card = document.getElementById("tsInspectorCard");
    if (!card) return;
    card.innerHTML = renderInspectorInner(state);
    bindInspectorControls();
  }

  bindInspectorControls();

  // Header controls
  document.getElementById("tsBackBtn").onclick = () => app.navigate("settings");

  const resumeBtn = document.getElementById("tsResumeCustomBtn");
  if (resumeBtn) resumeBtn.onclick = () => app.setTheme("custom", true);

  document.getElementById("tsPresetSelect").onchange = (e) => {
    const pid = e.target.value;
    if (!pid) return;
    const preset = presets.find((p) => p.id === pid);
    if (!preset) return;
    state.customTheme = preset.build();
    state.tsPresetKey = pid;
    state.themeId = "custom";
    applyThemeTokens(getActiveTheme(state));
    app.persistPrefsNow();
    app.renderAll();
    showToast(`Loaded preset: ${state.customTheme.name}`);
  };

  document.getElementById("tsImportBtn").onclick = () => {
    triggerJsonImport((json) => {
      const src = (json && typeof json === "object") ? (json.theme || json) : null;
      if (!src || (!src.kb && !src.chassis && !src.defaults && !src.keyOverrides)) {
        showToast("Invalid theme JSON");
        return;
      }
      state.customTheme = sanitizeCustomTheme(json, VALID_KEY_ID_SET);
      state.tsPresetKey = "";
      state.themeId = "custom";
      applyThemeTokens(getActiveTheme(state));
      app.persistPrefsNow();
      app.renderAll();
      showToast(`Imported theme: ${state.customTheme.name}`);
    });
  };

  document.getElementById("tsCopyBtn").onclick = async () => {
    const payload = sanitizeCustomTheme(state.customTheme, VALID_KEY_ID_SET);
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      showToast("Copied theme JSON to clipboard");
    } catch {
      showToast("Clipboard unavailable — use Export JSON");
    }
  };

  document.getElementById("tsExportBtn").onclick = () => {
    const payload = sanitizeCustomTheme(state.customTheme, VALID_KEY_ID_SET);
    downloadJson(payload, `b98pro-theme-${slugifyName(payload.name)}.json`);
  };

  // Tool & brush housing controls
  document.querySelectorAll("[data-ts-tool]").forEach((btn) => {
    btn.onclick = () => {
      state.tsTool = btn.dataset.tsTool;
      document.querySelectorAll("[data-ts-tool]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tsTool === state.tsTool);
      });
    };
  });

  document.querySelectorAll("[data-ts-brush-style]").forEach((btn) => {
    btn.onclick = () => {
      state.tsBrushStyle = btn.dataset.tsBrushStyle;
      document.querySelectorAll("[data-ts-brush-style]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tsBrushStyle === state.tsBrushStyle);
      });
    };
  });

  document.getElementById("tsApplyHousingAllBtn").onclick = () => {
    ensureCustomActive();
    const ct = state.customTheme;
    const targetStyle = state.tsBrushStyle === "keep" ? ct.kb.keyStyle : state.tsBrushStyle;
    ct.kb.keyStyle = targetStyle;
    for (const kId of Object.keys(ct.keyOverrides)) {
      if (ct.keyOverrides[kId]?.style) {
        delete ct.keyOverrides[kId].style;
        pruneOverride(ct, kId);
      }
    }
    app.persistPrefsNow();
    app.renderPage();
    showToast(`Applied ${targetStyle} housing to all 100 keys`);
  };

  // Row & Zone quick fills
  document.querySelectorAll("[data-ts-fill-row]").forEach((btn) => {
    btn.onclick = () => {
      ensureCustomActive();
      const row = Number(btn.dataset.tsFillRow);
      for (const k of KB_KEYS) {
        if (k.row !== row) continue;
        if (state.tsTool === "eraser") delete state.customTheme.keyOverrides[k.id];
        else applyBrushToKey(k.id);
      }
      patchAllBoardKeys();
      refreshInspectorCard();
      app.persistPrefsNow();
      showToast(`${state.tsTool === "eraser" ? "Reset" : "Filled"} Row R${row}`);
    };
  });

  document.querySelectorAll("[data-ts-fill-zone]").forEach((btn) => {
    btn.onclick = () => {
      ensureCustomActive();
      const zone = QUICK_ZONES.find((z) => z.id === btn.dataset.tsFillZone);
      if (!zone) return;
      for (const k of KB_KEYS) {
        if (!zone.match(k)) continue;
        if (state.tsTool === "eraser") delete state.customTheme.keyOverrides[k.id];
        else applyBrushToKey(k.id);
      }
      patchAllBoardKeys();
      refreshInspectorCard();
      app.persistPrefsNow();
      showToast(`${state.tsTool === "eraser" ? "Reset" : "Filled"} ${zone.label}`);
    };
  });

  // Board pointer interactions (lag-free single-key patching)
  const hoverOut = document.getElementById("tsHoverReadout");
  document.querySelectorAll("#kbFrameEl .kb-key").forEach((el) => {
    const updateHover = () => {
      const k = KEY_BY_ID.get(el.dataset.keyId);
      if (!k) return;
      const cap = resolveKeycapAppearance(k, getActiveTheme(state));
      state.tsHoverInfo = `[${k.row},${k.col}] ${cap.label} · ${cap.bg} · ${cap.style}${cap.hasCustomSkirt ? " · custom skirt" : ""}`;
      if (hoverOut) hoverOut.textContent = state.tsHoverInfo;
    };
    el.onmousedown = (e) => {
      e.preventDefault();
      isDragging = true;
      handleKeyPointerAction(el, { isDragMove: false });
      updateHover();
    };
    el.onmouseenter = () => {
      if (isDragging && (state.tsTool === "brush" || state.tsTool === "eraser")) {
        handleKeyPointerAction(el, { isDragMove: true });
      }
      updateHover();
    };
  });

  // Brush HSV / HEX / Swatches / Legend ink
  const onHsvSlider = () => {
    const h = Number(document.getElementById("tsHue").value);
    const s = Number(document.getElementById("tsSat").value);
    const v = Number(document.getElementById("tsVal").value);
    state.tsBrushColor = hsvToHex(h, s, v);
    if (state.tsTool === "eraser" || state.tsTool === "select") {
      state.tsTool = "brush";
      document.querySelectorAll("[data-ts-tool]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tsTool === "brush");
      });
    }
    syncBrushControlsDom();
  };
  ["tsHue", "tsSat", "tsVal"].forEach((id) => {
    document.getElementById(id).oninput = onHsvSlider;
  });

  document.getElementById("tsBrushHexInput").oninput = (e) => {
    const val = e.target.value.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      state.tsBrushColor = val.toUpperCase();
      syncBrushControlsDom();
    }
  };

  document.querySelectorAll("[data-ts-swatch]").forEach((btn) => {
    btn.onclick = () => {
      state.tsBrushColor = btn.dataset.tsSwatch.toUpperCase();
      if (state.tsTool === "eraser" || state.tsTool === "select") {
        state.tsTool = "brush";
        document.querySelectorAll("[data-ts-tool]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.tsTool === "brush");
        });
      }
      syncBrushControlsDom();
    };
  });

  document.querySelectorAll("[data-ts-fg-mode]").forEach((btn) => {
    btn.onclick = () => {
      state.tsBrushFgMode = btn.dataset.tsFgMode;
      document.querySelectorAll("[data-ts-fg-mode]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tsFgMode === state.tsBrushFgMode);
      });
      const customInp = document.getElementById("tsBrushFgCustom");
      if (customInp) customInp.hidden = state.tsBrushFgMode !== "custom";
    };
  });

  document.getElementById("tsBrushFgCustom").oninput = (e) => {
    state.tsBrushFgCustom = e.target.value.toUpperCase();
  };

  // 6-Row gradient generator
  const syncGradBar = () => {
    const bar = document.getElementById("tsGradBar");
    if (bar) bar.style.background = `linear-gradient(90deg, ${state.tsGradTop}, ${state.tsGradBot})`;
    const tHex = document.getElementById("tsGradTopHex");
    if (tHex) tHex.textContent = state.tsGradTop;
    const bHex = document.getElementById("tsGradBotHex");
    if (bHex) bHex.textContent = state.tsGradBot;
  };
  document.getElementById("tsGradTop").oninput = (e) => {
    state.tsGradTop = e.target.value.toUpperCase();
    syncGradBar();
  };
  document.getElementById("tsGradBot").oninput = (e) => {
    state.tsGradBot = e.target.value.toUpperCase();
    syncGradBar();
  };
  document.getElementById("tsApplyGradBtn").onclick = () => {
    ensureCustomActive();
    const ct = state.customTheme;
    const fg = resolveBrushFg(state);
    for (const k of KB_KEYS) {
      const ov = getOrCreateOverride(ct, k.id);
      ov.bg = lerpHex(state.tsGradTop, state.tsGradBot, k.row / 5);
      ov.fg = fg;
      if (state.tsBrushStyle !== "keep") {
        if (state.tsBrushStyle === ct.kb.keyStyle) delete ov.style;
        else ov.style = state.tsBrushStyle;
      }
      pruneOverride(ct, k.id);
    }
    patchAllBoardKeys();
    refreshInspectorCard();
    app.persistPrefsNow();
    showToast("Applied 6-row gradient to all 100 keys");
  };

  // Chassis & hardware appearance
  document.querySelectorAll("[data-ts-mode]").forEach((btn) => {
    btn.onclick = () => {
      state.customTheme.mode = btn.dataset.tsMode;
      state.themeId = "custom";
      applyThemeTokens(getActiveTheme(state));
      app.persistPrefsNow();
      app.renderAll();
    };
  });

  document.getElementById("tsThemeName").oninput = (e) => {
    ensureCustomActive();
    state.customTheme.name = e.target.value.trim().slice(0, 40) || DEFAULT_CUSTOM_THEME.name;
    const sbName = document.getElementById("sidebarThemeName");
    if (sbName) {
      sbName.textContent = state.customTheme.name;
      sbName.title = state.customTheme.name;
    }
    app.persistPrefsDebounced();
  };

  const syncGlobalSkirtPreview = () => {
    const kb = state.customTheme.kb;
    const pct = Math.round(kb.skirtOpacity * 100);
    const rgba = hexToRgba(kb.skirt, kb.skirtOpacity);
    const ink = contrastRatio(kb.alpha, kb.legend) >= 4.5 ? kb.legend : readableInk(kb.alpha);
    const tag = document.getElementById("tsGlobalSkirtTag");
    if (tag) tag.textContent = `${kb.skirt} · ${pct}%`;
    const hexEl = document.getElementById("tsGlobalSkirtHex");
    if (hexEl) hexEl.textContent = kb.skirt;
    const opEl = document.getElementById("tsGlobalSkirtOpVal");
    if (opEl) opEl.textContent = `${pct}%`;
    const stage = document.getElementById("tsSkirtPreviewStage");
    if (stage) stage.style.background = kb.plate;
    const cap = document.getElementById("tsSkirtMiniCap");
    if (cap) {
      cap.style.setProperty("--mini-skirt", rgba);
      cap.style.setProperty("--mini-top", kb.alpha);
      cap.style.setProperty("--mini-ink", ink);
    }
  };

  document.querySelectorAll("[data-ts-kb]").forEach((inp) => {
    inp.oninput = () => {
      ensureCustomActive();
      const key = inp.dataset.tsKb;
      const hex = inp.value.toUpperCase();
      const kb = state.customTheme.kb;
      kb[key] = hex;
      if (key === "knobBg") {
        kb.catBg = hex;
        kb.catFill = hex;
      } else if (key === "catStroke") {
        kb.catTileStroke = hex;
      }
      applyThemeTokens(getActiveTheme(state));
      const plateWell = document.querySelector("#kbFrameEl .kb-plate-well");
      if (plateWell && key === "plate") {
        plateWell.style.setProperty("--kb-plate-bg", hex);
      }
      if (key === "case") {
        const caseInk = contrastRatio(kb.case, kb.legend) >= 4.5 ? kb.legend : readableInk(kb.case);
        const bled = document.querySelector("#kbFrameEl .kb-bled-housing");
        if (bled) bled.style.color = caseInk;
      }
      inp.nextElementSibling.lastElementChild.textContent = hex;
      syncGlobalSkirtPreview();
      app.renderChromeOnly();
      app.persistPrefsDebounced();
    };
  });

  // Global pudding skirt controls
  const applyGlobalSkirtLive = () => {
    applyThemeTokens(getActiveTheme(state));
    syncGlobalSkirtPreview();
    patchAllBoardKeys();
    const selOv = state.customTheme.keyOverrides[state.tsSelectedKeyId];
    if (!selOv || (selOv.skirt === undefined && selOv.skirtOpacity === undefined)) {
      refreshInspectorCard();
    }
    app.persistPrefsDebounced();
  };

  document.getElementById("tsGlobalSkirtColor").oninput = (e) => {
    ensureCustomActive();
    state.customTheme.kb.skirt = e.target.value.toUpperCase();
    applyGlobalSkirtLive();
  };

  document.getElementById("tsGlobalSkirtOpacity").oninput = (e) => {
    ensureCustomActive();
    state.customTheme.kb.skirtOpacity = clampOpacity(Number(e.target.value) / 100, 0.85);
    applyGlobalSkirtLive();
  };

  document.querySelectorAll("[data-ts-skirt-preset]").forEach((btn) => {
    btn.onclick = () => {
      ensureCustomActive();
      const preset = SKIRT_FINISH_PRESETS.find((p) => p.id === btn.dataset.tsSkirtPreset);
      if (!preset) return;
      if (preset.color) state.customTheme.kb.skirt = preset.color;
      state.customTheme.kb.skirtOpacity = preset.opacity;
      const colIn = document.getElementById("tsGlobalSkirtColor");
      if (colIn) colIn.value = state.customTheme.kb.skirt;
      const opIn = document.getElementById("tsGlobalSkirtOpacity");
      if (opIn) opIn.value = Math.round(state.customTheme.kb.skirtOpacity * 100);
      applyGlobalSkirtLive();
      showToast(`Global skirt: ${preset.label}`);
    };
  });

  // Base defaults
  document.querySelectorAll("[data-ts-base]").forEach((inp) => {
    inp.oninput = () => {
      ensureCustomActive();
      const key = inp.dataset.tsBase;
      const hex = inp.value.toUpperCase();
      state.customTheme.kb[key] = hex;
      applyThemeTokens(getActiveTheme(state));
      inp.nextElementSibling.lastElementChild.textContent = hex;
      syncGlobalSkirtPreview();
      patchAllBoardKeys();
      app.renderChromeOnly();
      app.persistPrefsDebounced();
    };
  });

  document.getElementById("tsClearOverridesBtn").onclick = () => {
    const cnt = Object.keys(state.customTheme.keyOverrides || {}).length;
    if (!cnt) return;
    if (!window.confirm(`Clear all ${cnt} per-keycap overrides and revert every key to Base defaults?`)) {
      return;
    }
    ensureCustomActive();
    state.customTheme.keyOverrides = {};
    patchAllBoardKeys();
    refreshInspectorCard();
    app.persistPrefsNow();
    showToast("Cleared all per-keycap overrides");
  };

  document.getElementById("tsResetThemeBtn").onclick = () => {
    if (!window.confirm("Reset Slot 8 custom theme to factory defaults?")) return;
    state.customTheme = sanitizeCustomTheme(DEFAULT_CUSTOM_THEME, VALID_KEY_ID_SET);
    state.tsPresetKey = "";
    state.themeId = "custom";
    applyThemeTokens(getActiveTheme(state));
    app.persistPrefsNow();
    app.renderAll();
    showToast("Slot 8 custom theme reset");
  };
}
