import { KB_KEYS, KEY_BY_ID } from "../../data/geometry.js";
import { hexToHsv, hsvToHex } from "../../data/themes.js";
import {
  countFilledKeys,
  getActiveLayerObj,
  getActiveTheme,
  isConnected,
} from "../../state/store.js";
import {
  bindOfflineBanner,
  downloadJson,
  renderOfflineBanner,
  showToast,
  triggerJsonImport,
} from "../chrome.js";
import { ICONS } from "../icons.js";
import { patchKeyElement, renderKeyboardMarkup } from "../keyboard_view.js";

const QUICK_SWATCHES = [
  "#FFFFFF", "#FFF4D6", "#F4BED6", "#D0E1F1", "#E7F8FF", "#96BB90", "#D3AE9D", "#B2ABBF",
  "#E5484D", "#F08C4B", "#F2CE5B", "#4CC38A", "#58C4DC", "#5B8DEF", "#9B7CE8", "#232323",
];

const ZONES = [
  { id: "all", label: "All" },
  { id: "alpha", label: "Alphas" },
  { id: "mod", label: "Modifiers" },
  { id: "f", label: "F-row" },
  { id: "num", label: "Numpad" },
  { id: "arrow", label: "Arrows" },
  { id: "wasd", label: "WASD" },
];

export function renderPerKey(state) {
  const layerObj = getActiveLayerObj(state);
  const conn = isConnected(state);
  const hsv = hexToHsv(state.pkColor);
  const usbDisabledAttr = conn ? "" : `disabled title="Connect via USB cable or enable Demo mode"`;
  const globalOpaqueLabel = state.cfg.perKeyOpaque ? "Opaque (blank unpainted)" : "Transparent (show matrix)";

  const statusText = !conn
    ? "Offline draft"
    : state.pkDirty
      ? "Unsaved changes"
      : layerObj.flashValid
        ? "Synced · ZB25VQ80"
        : "Empty flash slot";

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Per-Key RGB</h1>
        <p class="page-desc">Paint all 100 matrix keys (300 B/slot) across 8 profiles x 6 layers in external flash — BLED/SLED follow ext_cfg</p>
      </div>
      <div class="row-8">
        <span class="quiet-tag ${conn && state.pkDirty ? "warn" : conn && layerObj.flashValid ? "ok" : ""} mono" id="pkStatusBadge">${statusText}</span>
        <button class="btn btn-sm" id="pkReadBtn" type="button" ${usbDisabledAttr}>Read flash</button>
        <button class="btn btn-sm" id="pkImportBtn" type="button">Import JSON</button>
        <button class="btn btn-sm" id="pkExportBtn" type="button">Export JSON</button>
      </div>
    </div>

    ${renderOfflineBanner(state)}

    <!-- Keyboard Editor Card -->
    <section class="card stack-12">
      <div class="pk-toolbar">
        <div class="tool-group">
          ${[
            { id: "brush", icon: "brush", label: "Brush" },
            { id: "eraser", icon: "eraser", label: "Eraser" },
            { id: "eyedropper", icon: "pipette", label: "Eyedropper" },
            { id: "fill", icon: "fill", label: "Fill zone" },
          ].map((tool) => `
            <button class="btn btn-sm ${state.pkTool === tool.id ? "is-active" : ""}" data-pk-tool="${tool.id}" type="button">
              ${ICONS[tool.icon]}<span>${tool.label}</span>
            </button>
          `).join("")}
        </div>

        <div class="tool-group">
          <span class="text-muted">Canvas contrast</span>
          <div class="seg">
            <button class="seg-btn ${state.pkViewMode === "keycaps" ? "active" : ""}" data-pk-view="keycaps" type="button">Keycaps + LED</button>
            <button class="seg-btn ${state.pkViewMode === "dim" ? "active" : ""}" data-pk-view="dim" type="button">Dimmed plate</button>
          </div>
        </div>
      </div>

      <div class="field-row" style="flex-wrap:wrap;gap:8px;">
        <div class="row-8" style="gap:6px;">
          <span class="text-muted">Quick zone:</span>
          ${ZONES.map((z) => `
            <button class="btn btn-sm ${state.pkSelectedZone === z.id ? "is-active" : ""}" data-pk-zone="${z.id}" type="button">${z.label}</button>
          `).join("")}
          <span class="quiet-tag mono" title="0xFB v1 stores 100 matrix keys (300 B/slot); configure BLED/SLED in Effects & LED">BLED/SLED: ext_cfg only</span>
        </div>
        <span class="mono text-muted" id="pkHoverReadout">${state.pkHoverInfo}</span>
      </div>

      ${renderKeyboardMarkup(state, { interactive: true, dimPlate: state.pkViewMode === "dim", showLed: true, mode: "perkey" })}

      <div class="field-row" style="flex-wrap:wrap;">
        <span class="text-muted">Click or drag across the 100 matrix keys to paint. Updates apply directly to individual key nodes for smooth live streaming.</span>
        <span class="mono text-muted" id="pkPaintedCount">${countFilledKeys(layerObj)} / 100 keys painted</span>
      </div>
    </section>

    <!-- Bottom Split: Profiles & Layers (Left) + Color HSV & Commit (Right) -->
    <section class="split-7-5">
      <div class="card stack-16">
        <div class="stack-8">
          <div class="field-row">
            <h2 class="card-title">Profiles (0–7)</h2>
            <span class="text-muted mono">48 slots · 256 KB ZB25VQ80</span>
          </div>
          <div class="profile-grid">
            ${state.profiles.map((pr, pIdx) => `
              <button class="profile-btn ${state.activeProfile === pIdx ? "active" : ""}" data-profile="${pIdx}" type="button">
                <span class="mono" style="font-size:12px;font-weight:500;">P${pIdx}</span>
                <span class="profile-pips" title="Layers 0–5 valid/painted status">
                  ${pr.layers.map((l) => `<span class="profile-pip ${(l.flashValid || Object.keys(l.keys).length > 0) ? "filled" : ""}"></span>`).join("")}
                </span>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="stack-12" style="padding-top:12px;border-top:1px solid var(--hairline);">
          <div class="field-row" style="flex-wrap:wrap;">
            <h3 class="card-title">Layer &amp; blend mode</h3>
            <div class="seg">
              ${[0, 1, 2, 3, 4, 5].map((l) => {
                const slot = state.profiles[state.activeProfile].layers[l];
                const hasData = slot.flashValid || Object.keys(slot.keys).length > 0;
                return `<button class="seg-btn ${state.activeLayer === l ? "active" : ""}" data-layer="${l}" type="button">L${l}${hasData ? "·" : ""}</button>`;
              }).join("")}
            </div>
          </div>

          <div class="stack-8">
            <span class="text-secondary">Layer blend mode (Profile ${state.activeProfile}, Layer ${state.activeLayer})</span>
            <div class="seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
              ${[
                { id: "inherit", label: "Inherit global" },
                { id: "transparent", label: "Transparent overlay" },
                { id: "opaque", label: "Opaque" },
              ].map((m) => `
                <button class="seg-btn ${layerObj.mode === m.id ? "active" : ""}" data-layer-mode="${m.id}" type="button">${m.label}</button>
              `).join("")}
            </div>
            <div class="text-muted" id="pkModeHint">
              ${layerObj.mode === "inherit"
                ? `Inherits global Default Blend (ext_cfg.per_key_opaque = ${globalOpaqueLabel}).`
                : layerObj.mode === "transparent"
                  ? "RGB(0,0,0) keys let the running QMK matrix animation show through."
                  : "RGB(0,0,0) keys stay dark, replacing the running QMK matrix animation on this layer."}
            </div>
          </div>

          <!-- Global ext_cfg.per_key_opaque Default Blend -->
          <div class="field-row" style="padding-top:10px;border-top:1px solid var(--hairline);flex-wrap:wrap;">
            <div>
              <div style="font-size:13px;font-weight:500;">Global default blend <span class="mono text-muted">ext_cfg.per_key_opaque</span></div>
              <div class="text-muted">Applies to all layers set to Inherit global</div>
            </div>
            <div class="seg">
              <button class="seg-btn ${!state.cfg.perKeyOpaque ? "active" : ""}" data-global-opaque="0" type="button" ${usbDisabledAttr}>Transparent</button>
              <button class="seg-btn ${state.cfg.perKeyOpaque ? "active" : ""}" data-global-opaque="1" type="button" ${usbDisabledAttr}>Opaque</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Color HSV/HEX + Commit Bar -->
      <div class="card stack-16">
        <div class="field-row">
          <h2 class="card-title">Color &amp; commit</h2>
          <div class="row-8">
            <span id="pkColorSwatch" class="swatch-btn" style="width:24px;height:24px;background:${state.pkColor};pointer-events:none;"></span>
            <input id="pkHexInput" class="input-text mono" style="width:96px;height:30px;font-size:12px;" value="${state.pkColor}" maxlength="7" aria-label="Hex color" />
          </div>
        </div>

        <div class="stack-8">
          <div class="field-row text-muted mono"><span>Hue</span><span id="pkHueVal">${hsv.h}°</span></div>
          <input id="pkHue" type="range" min="0" max="359" value="${hsv.h}" style="background:linear-gradient(90deg,#ff3b30,#ffcc00,#34c759,#00c7be,#007aff,#af52de,#ff2d55,#ff3b30);" />

          <div class="field-row text-muted mono"><span>Saturation</span><span id="pkSatVal">${hsv.s}%</span></div>
          <input id="pkSat" type="range" min="0" max="100" value="${hsv.s}" />

          <div class="field-row text-muted mono"><span>Value</span><span id="pkValVal">${hsv.v}%</span></div>
          <input id="pkVal" type="range" min="0" max="100" value="${hsv.v}" />
        </div>

        <div class="swatch-grid">
          ${QUICK_SWATCHES.map((hex) => `
            <button class="swatch-btn ${state.pkColor.toUpperCase() === hex ? "active" : ""}" data-pk-swatch="${hex}" style="background:${hex}" title="${hex}" type="button"></button>
          `).join("")}
        </div>

        <div class="stack-12" style="padding-top:12px;border-top:1px solid var(--hairline);">
          <div class="field-row">
            <div>
              <div style="font-size:13px;font-weight:500;">Live preview</div>
              <div class="text-muted">${conn ? "Stream painted keys to RAM (even on inactive layers; 15s keep-alive)" : "Connect via USB cable to stream live"}</div>
            </div>
            <button class="switch ${state.pkLivePreview && conn ? "on" : ""}" id="pkLiveSwitch" type="button" role="switch" aria-checked="${state.pkLivePreview && conn}" ${usbDisabledAttr}></button>
          </div>
          <div class="row-8">
            <button class="btn btn-primary" id="pkCommitBtn" style="flex:1;" type="button" ${usbDisabledAttr}>Commit to flash</button>
            <button class="btn btn-danger" id="pkEraseBtn" type="button">Erase layer</button>
          </div>
        </div>
      </div>
    </section>
  `;
}

export function bindPerKey(app) {
  const { state } = app;
  bindOfflineBanner(app);

  let isPointerPainting = false;
  const stopPainting = () => { isPointerPainting = false; };
  window.addEventListener("mouseup", stopPainting, { passive: true });
  app.registerPageCleanup(() => window.removeEventListener("mouseup", stopPainting));

  const hoverOut = document.getElementById("pkHoverReadout");
  const countEl = document.getElementById("pkPaintedCount");
  const statusEl = document.getElementById("pkStatusBadge");

  const updateMetaCounts = () => {
    const layerObj = getActiveLayerObj(state);
    if (countEl) countEl.textContent = `${countFilledKeys(layerObj)} / 100 keys painted`;
    if (statusEl && isConnected(state) && state.pkDirty) {
      statusEl.className = "quiet-tag warn mono";
      statusEl.textContent = "Unsaved changes";
    }
  };

  // Targeted single-key paint: mutates only the touched DOM node (zero full grid re-render).
  const paintSingleKeyInPlace = (keyEl) => {
    const keyId = keyEl.dataset.keyId;
    const key = KEY_BY_ID.get(keyId);
    if (!key) return;
    const layerObj = getActiveLayerObj(state);

    if (state.pkTool === "brush") {
      if (layerObj.keys[keyId] === state.pkColor) return;
      layerObj.keys[keyId] = state.pkColor;
      state.pkDirty = true;
      patchKeyElement(keyEl, key, layerObj, getActiveTheme(state), state.pkViewMode === "dim");
      updateMetaCounts();
      app.queuePerKeyLiveIndices([key.idx]);
    } else if (state.pkTool === "eraser") {
      if (!(keyId in layerObj.keys)) return;
      delete layerObj.keys[keyId];
      state.pkDirty = true;
      patchKeyElement(keyEl, key, layerObj, getActiveTheme(state), state.pkViewMode === "dim");
      updateMetaCounts();
      app.queuePerKeyLiveIndices([key.idx]);
    } else if (state.pkTool === "eyedropper") {
      const picked = layerObj.keys[keyId];
      if (picked) {
        state.pkColor = picked;
        state.pkTool = "brush";
        app.renderPage();
        showToast(`Picked ${picked}`);
      } else {
        showToast("Key has no LED color on this layer");
      }
    } else if (state.pkTool === "fill") {
      const zone = state.pkSelectedZone || key.zone || "all";
      const touched = [];
      for (const k of KB_KEYS) {
        if (zone === "all" || k.zone === zone) {
          layerObj.keys[k.id] = state.pkColor;
          touched.push(k.idx);
        }
      }
      state.pkDirty = true;
      app.renderPage();
      app.queuePerKeyLiveIndices(touched);
      showToast(`Filled ${zone === "all" ? "all 100 keys" : zone + " zone"} with ${state.pkColor}`);
    }
  };

  document.querySelectorAll("[data-pk-tool]").forEach((b) => {
    b.onclick = () => { state.pkTool = b.dataset.pkTool; app.renderPage(); };
  });
  document.querySelectorAll("[data-pk-view]").forEach((b) => {
    b.onclick = () => { state.pkViewMode = b.dataset.pkView; app.renderPage(); };
  });

  document.querySelectorAll("[data-pk-zone]").forEach((b) => {
    b.onclick = () => {
      const z = b.dataset.pkZone;
      if (state.pkTool === "fill" || state.pkSelectedZone === z) {
        const layerObj = getActiveLayerObj(state);
        const touched = [];
        for (const k of KB_KEYS) {
          if (z === "all" || k.zone === z) {
            if (state.pkTool === "eraser") delete layerObj.keys[k.id];
            else layerObj.keys[k.id] = state.pkColor;
            touched.push(k.idx);
          }
        }
        state.pkDirty = true;
        state.pkSelectedZone = z;
        app.renderPage();
        app.queuePerKeyLiveIndices(touched);
        showToast(`Applied ${state.pkTool === "eraser" ? "eraser" : state.pkColor} to ${b.textContent}`);
      } else {
        state.pkSelectedZone = z;
        app.renderPage();
      }
    };
  });

  document.querySelectorAll("#kbFrameEl .kb-key").forEach((el) => {
    const updateHover = () => {
      const id = el.dataset.keyId;
      const col = getActiveLayerObj(state).keys[id];
      state.pkHoverInfo = `${el.dataset.keyMeta}${col ? " · " + col : " · transparent"}`;
      if (hoverOut) hoverOut.textContent = state.pkHoverInfo;
    };
    el.onmouseenter = () => {
      if (isPointerPainting && (state.pkTool === "brush" || state.pkTool === "eraser")) {
        paintSingleKeyInPlace(el);
      }
      updateHover();
    };
    el.onmousedown = (e) => {
      e.preventDefault();
      isPointerPainting = true;
      paintSingleKeyInPlace(el);
      updateHover();
    };
  });

  document.querySelectorAll("#kbFrameEl [data-bled-idx], #kbFrameEl [data-sled-slot]").forEach((el) => {
    el.onmouseenter = () => {
      state.pkHoverInfo = "BLED/SLED follow ext_cfg (not per-key in 0xFB v1)";
      if (hoverOut) hoverOut.textContent = state.pkHoverInfo;
    };
    el.onclick = () => showToast("BLED/SLED use ext_cfg — configure in Effects & LED");
  });

  const knob = document.querySelector("#kbFrameEl [data-knob]");
  if (knob) {
    knob.onmouseenter = () => {
      state.pkHoverInfo = "[3,18] Encoder Push (non-LED rotary)";
      if (hoverOut) hoverOut.textContent = state.pkHoverInfo;
    };
    knob.onclick = () => showToast("Encoder [3,18] has no keycap LED (rotary switch)");
  }

  document.querySelectorAll("[data-profile]").forEach((b) => {
    b.onclick = () => app.selectPerKeySlot(Number(b.dataset.profile), state.activeLayer);
  });
  document.querySelectorAll("[data-layer]").forEach((b) => {
    b.onclick = () => app.selectPerKeySlot(state.activeProfile, Number(b.dataset.layer));
  });
  document.querySelectorAll("[data-layer-mode]").forEach((b) => {
    b.onclick = () => {
      getActiveLayerObj(state).mode = b.dataset.layerMode;
      state.pkDirty = true;
      app.renderPage();
      app.pushFullLayerPreviewIfActive();
    };
  });
  document.querySelectorAll("[data-global-opaque]").forEach((b) => {
    b.onclick = () => {
      const opaque = b.dataset.globalOpaque === "1";
      app.applyCfg({ perKeyOpaque: opaque }, {
        persist: true,
        toast: `Default blend: ${opaque ? "Opaque" : "Transparent"}`,
      });
    };
  });

  // Smooth oninput HSV & HEX inputs (zero full DOM rebuild while dragging)
  const syncPkColorDom = () => {
    const h = Number(document.getElementById("pkHue").value);
    const s = Number(document.getElementById("pkSat").value);
    const v = Number(document.getElementById("pkVal").value);
    state.pkColor = hsvToHex(h, s, v);
    document.getElementById("pkHueVal").textContent = `${h}°`;
    document.getElementById("pkSatVal").textContent = `${s}%`;
    document.getElementById("pkValVal").textContent = `${v}%`;
    document.getElementById("pkHexInput").value = state.pkColor;
    document.getElementById("pkColorSwatch").style.background = state.pkColor;
    document.querySelectorAll("[data-pk-swatch]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.pkSwatch.toUpperCase() === state.pkColor);
    });
  };
  ["pkHue", "pkSat", "pkVal"].forEach((id) => {
    document.getElementById(id).oninput = syncPkColorDom;
  });
  document.getElementById("pkHexInput").oninput = (e) => {
    const val = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      state.pkColor = val.toUpperCase();
      const hsv = hexToHsv(state.pkColor);
      document.getElementById("pkHue").value = hsv.h;
      document.getElementById("pkSat").value = hsv.s;
      document.getElementById("pkVal").value = hsv.v;
      document.getElementById("pkHueVal").textContent = `${hsv.h}°`;
      document.getElementById("pkSatVal").textContent = `${hsv.s}%`;
      document.getElementById("pkValVal").textContent = `${hsv.v}%`;
      document.getElementById("pkColorSwatch").style.background = state.pkColor;
      document.querySelectorAll("[data-pk-swatch]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.pkSwatch.toUpperCase() === state.pkColor);
      });
    }
  };
  document.querySelectorAll("[data-pk-swatch]").forEach((b) => {
    b.onclick = () => {
      state.pkColor = b.dataset.pkSwatch;
      if (state.pkTool === "eraser") state.pkTool = "brush";
      app.renderPage();
    };
  });

  document.getElementById("pkReadBtn").onclick = () => app.readActivePerKeyLayer({ force: true });
  document.getElementById("pkLiveSwitch").onclick = () => app.togglePerKeyLivePreview();
  document.getElementById("pkCommitBtn").onclick = () => app.commitActivePerKeyLayer();
  document.getElementById("pkEraseBtn").onclick = () => app.eraseActivePerKeyLayer();

  document.getElementById("pkExportBtn").onclick = () => {
    const layerObj = getActiveLayerObj(state);
    downloadJson({
      format: "b98pro-perkey-v1",
      profile: state.activeProfile,
      layer: state.activeLayer,
      data: { mode: layerObj.mode, keys: layerObj.keys },
    }, `b98pro-p${state.activeProfile}-l${state.activeLayer}.json`);
  };
  document.getElementById("pkImportBtn").onclick = () => {
    triggerJsonImport((json) => {
      if (json?.data?.keys && typeof json.data.keys === "object") {
        const cur = getActiveLayerObj(state);
        cur.mode = ["inherit", "transparent", "opaque"].includes(json.data.mode) ? json.data.mode : "inherit";
        cur.keys = { ...json.data.keys };
        state.pkDirty = true;
        app.renderAll();
        app.pushFullLayerPreviewIfActive();
        showToast("Imported Per-Key layer JSON");
      } else {
        showToast("Unrecognized Per-Key JSON format");
      }
    });
  };
}
