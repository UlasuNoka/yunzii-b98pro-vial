import {
  AUX_COLORS,
  IND_PRESETS,
  createDefaultKeymaps,
} from "../data/firmware_defs.js";
import { KB_KEYS, KEY_BY_ID, KEY_BY_IDX } from "../data/geometry.js";
import {
  BUILTIN_THEMES,
  DEFAULT_CUSTOM_THEME,
  buildThemeList,
  hexToRgb,
  qmkHsvToHex,
  rgbToHex,
  sanitizeCustomTheme,
} from "../data/themes.js";
import {
  IND_COLOR_CUSTOM,
  LED_FLAG_ALL,
  PK_KEY_LED_COUNT,
  PK_MAX_LAYERS,
  PK_MAX_PROFILES,
  PK_OPAQUE,
} from "../protocol/proto_fb.js";
import { B98_VIALRGB_EFFECTS } from "../protocol/vialrgb.js";

export const STORAGE_KEY = "b98pro_studio_v1";
export const VALID_KEY_ID_SET = new Set(KEY_BY_ID.keys());

export function opaqueFlagToMode(flag) {
  const v = flag & 0x03;
  if (v === PK_OPAQUE.TRANSPARENT) return "transparent";
  if (v === PK_OPAQUE.OPAQUE) return "opaque";
  return "inherit";
}

export function modeToOpaqueFlag(mode) {
  if (mode === "transparent") return PK_OPAQUE.TRANSPARENT;
  if (mode === "opaque") return PK_OPAQUE.OPAQUE;
  return PK_OPAQUE.INHERIT;
}

export function layerObjToRgb300(layerObj) {
  const buf = new Uint8Array(PK_KEY_LED_COUNT * 3);
  for (const [keyId, hex] of Object.entries(layerObj.keys || {})) {
    const k = KEY_BY_ID.get(keyId);
    if (!k) continue;
    const { r, g, b } = hexToRgb(hex);
    buf[k.idx * 3 + 0] = r;
    buf[k.idx * 3 + 1] = g;
    buf[k.idx * 3 + 2] = b;
  }
  return buf;
}

export function rgb300ToKeysMap(rgb300) {
  const keys = {};
  for (let i = 0; i < PK_KEY_LED_COUNT; i++) {
    const r = rgb300[i * 3 + 0];
    const g = rgb300[i * 3 + 1];
    const b = rgb300[i * 3 + 2];
    if (r === 0 && g === 0 && b === 0) continue;
    const k = KEY_BY_IDX.get(i);
    if (k) keys[k.id] = rgbToHex(r, g, b);
  }
  return keys;
}

export function createEmptyProfiles() {
  return Array.from({ length: PK_MAX_PROFILES }, () => ({
    layers: Array.from({ length: PK_MAX_LAYERS }, () => ({
      mode: "inherit",
      keys: {},
      loaded: false,
      flashValid: false,
      crc32: 0,
    })),
  }));
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore restricted storage environments.
  }
  return {};
}

export function createStore() {
  const saved = loadPrefs();
  const customTheme = sanitizeCustomTheme(
    saved.customTheme || DEFAULT_CUSTOM_THEME,
    VALID_KEY_ID_SET
  );

  const state = {
    page: saved.startPage || "overview",
    startPage: saved.startPage || "overview",
    themeId: saved.themeId || "pink",
    customTheme,

    // Connection state: "disconnected" | "webhid" | "mock"
    connMode: "disconnected",
    connLabel: "Disconnected",
    busy: false,

    // Live CMD_GET_INFO snapshot (null until connected)
    info: null,

    // Live CMD_GET_TELEMETRY snapshot (null until connected)
    telemetry: null,

    // Board config (synced from CMD_GET_CFG when connected)
    cfg: {
      bledMode: 0,
      bledColor: 5,
      bledVal: 180,
      bledSpeed: 128,
      sledMode: 0,
      sledColor: 0,
      sledVal: 180,
      sledSpeed: 128,
      indMode: 0,
      indColorIdx: 0,
      indR: 0xC8,
      indG: 0xC8,
      indB: 0xC8,
      reactMode: 2,
      ledOffMin: 5,
      deepSleepMin: 30,
      perKeyEnable: false,
      perKeyProfile: 0,
      perKeyOpaque: false,
    },
    lastNonZeroBledVal: 180,
    lastNonZeroSledVal: 180,

    // Main matrix RGB state (VialRGB 0x07..0x09 + 0x0A flags)
    matrix: {
      supportedEffects: [...B98_VIALRGB_EFFECTS],
      mode: 6, // Breathing (VialRGB ID)
      hue: 16,
      sat: 190,
      val: 135,
      speed: 128,
      flags: LED_FLAG_ALL,
      saveState: "idle", // idle | saving | saved | error
    },
    cfgSaveState: "idle", // idle | saving | saved | error

    // Local convenience notes for BT1..BT3 (browser localStorage only)
    btLabels: saved.btLabels || { BT1: "", BT2: "", BT3: "" },

    // Per-Key RGB workspace (8 profiles x 6 layers)
    activeProfile: 0,
    activeLayer: 0,
    pkTool: "brush", // brush | eraser | eyedropper | fill
    pkColor: "#F08C4B",
    pkViewMode: "keycaps", // keycaps | dim
    fxViewMode: "keycaps", // keycaps | dim
    pkSelectedZone: null,
    pkHoverInfo: "Hover a key to inspect matrix coordinates",
    pkLivePreview: false,
    pkDirty: false,
    pkSaveState: "idle", // idle | unsaved | saving | saved | empty | error
    profiles: createEmptyProfiles(),

    // Keycap Theme Studio editor UI state
    tsTool: "brush", // brush | select | pipette | eraser
    tsBrushColor: "#A3A6AA",
    tsBrushFgMode: "auto", // auto | dark | light | custom
    tsBrushFgCustom: "#F3F4F6",
    tsBrushStyle: "keep", // keep | solid | pudding | translucent
    tsSelectedKeyId: "k_0_16",
    tsHoverInfo: "Click or drag keys to paint · Click a key to inspect legend, skirt & artwork",
    tsGradTop: "#E5E7E9",
    tsGradBot: "#2F343A",
    tsPresetKey: "",

    // Phase 4 Mapping (Read-only / Local Draft)
    kmLayer: 0,
    kmSelectedTarget: "k_0_0",
    kmOrbitOpen: false,
    kmCategory: "Basic",
    kmSearch: "",
    kmAutoAdvance: true,
    keymap: createDefaultKeymaps(),
    actionsTab: "macros",

    // Command palette
    cmdOpen: false,
    cmdQuery: "",
    cmdSelectedIdx: 0,
  };

  return state;
}

export function isConnected(state) {
  return state.connMode === "webhid" || state.connMode === "mock";
}

export function getAllThemes(state) {
  return buildThemeList(state.customTheme);
}

export function getActiveTheme(state) {
  return getAllThemes(state).find((th) => th.id === state.themeId) || BUILTIN_THEMES[0];
}

export function getActiveLayerObj(state) {
  return state.profiles[state.activeProfile].layers[state.activeLayer];
}

export function countFilledKeys(layerObj) {
  return Object.keys(layerObj.keys || {}).length;
}

export function countValidFlashSlots(state) {
  if (state.info && Array.isArray(state.info.validLayerMasks)) {
    let total = 0;
    for (const mask of state.info.validLayerMasks) {
      for (let l = 0; l < PK_MAX_LAYERS; l++) {
        if (mask & (1 << l)) total++;
      }
    }
    return total;
  }
  return state.profiles.reduce(
    (acc, pr) => acc + pr.layers.filter((l) => Object.keys(l.keys).length > 0).length,
    0
  );
}

export function getIndColorHex(state) {
  const c = state.cfg;
  if (c.indColorIdx < IND_PRESETS.length) {
    return IND_PRESETS[c.indColorIdx].hex;
  }
  return rgbToHex(c.indR, c.indG, c.indB);
}

export function getMatrixColorHex(state) {
  return qmkHsvToHex(state.matrix.hue, state.matrix.sat, 255);
}

export function getLiveBledColors(state) {
  if (state.cfg.bledVal === 0) return ["#2a2a2d", "#2a2a2d"];
  const preset = AUX_COLORS.find((c) => c.id === state.cfg.bledColor);
  const hex = preset?.hex || "#58C4DC";
  return [hex, hex];
}

export function getLiveSledColors(state) {
  if (state.cfg.sledVal === 0) return Array(5).fill("#2a2a2d");
  if (state.cfg.sledColor === 0) {
    return ["#E5484D", "#F2CE5B", "#4CC38A", "#58C4DC", "#9B7CE8"];
  }
  const preset = AUX_COLORS.find((c) => c.id === state.cfg.sledColor);
  return Array(5).fill(preset?.hex || "#58C4DC");
}

export function persistPrefs(state) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        themeId: state.themeId,
        startPage: state.startPage,
        customTheme: state.customTheme,
        btLabels: state.btLabels,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function buildBackupPayload(state) {
  return {
    format: "b98pro-studio-backup-v2",
    device: "YUNZII B98 PRO",
    protocol: "0xFB v1",
    build_id: state.info?.buildIdHex || "0x00EF0F99",
    exported_at: new Date().toISOString(),
    cfg: { ...state.cfg },
    matrix: {
      mode: state.matrix.mode,
      hue: state.matrix.hue,
      sat: state.matrix.sat,
      val: state.matrix.val,
      speed: state.matrix.speed,
      flags: state.matrix.flags,
    },
    profiles: state.profiles.map((pr) => ({
      layers: pr.layers.map((l) => ({ mode: l.mode, keys: { ...l.keys } })),
    })),
    keymap: state.keymap,
    customTheme: state.customTheme,
    btLabels: state.btLabels,
  };
}

export function restoreBackupPayload(state, json) {
  if (!json || (json.format !== "b98pro-studio-backup-v2" && json.format !== "b98pro-studio-backup-v1")) {
    return false;
  }
  if (json.format === "b98pro-studio-backup-v2") {
    if (json.cfg && typeof json.cfg === "object") {
      Object.assign(state.cfg, json.cfg);
    }
    if (json.matrix && typeof json.matrix === "object") {
      Object.assign(state.matrix, json.matrix);
    }
    if (Array.isArray(json.profiles) && json.profiles.length === PK_MAX_PROFILES) {
      state.profiles = json.profiles.map((pr) => ({
        layers: Array.from({ length: PK_MAX_LAYERS }, (_, l) => ({
          mode: pr.layers?.[l]?.mode || "inherit",
          keys: { ...(pr.layers?.[l]?.keys || {}) },
          loaded: true,
          flashValid: false,
          crc32: 0,
        })),
      }));
    }
    if (Array.isArray(json.keymap) && json.keymap.length === PK_MAX_LAYERS) {
      state.keymap = json.keymap;
    }
    if (json.customTheme && typeof json.customTheme === "object") {
      state.customTheme = sanitizeCustomTheme(json.customTheme, VALID_KEY_ID_SET);
    }
    if (json.btLabels && typeof json.btLabels === "object") {
      state.btLabels = { ...state.btLabels, ...json.btLabels };
    }
    state.pkDirty = true;
    persistPrefs(state);
    return true;
  }
  // v1 compatibility fallback
  if (json.state?.profiles && Array.isArray(json.state.profiles)) {
    state.profiles = json.state.profiles.map((pr) => ({
      layers: Array.from({ length: PK_MAX_LAYERS }, (_, l) => ({
        mode: pr.layers?.[l]?.mode || "inherit",
        keys: { ...(pr.layers?.[l]?.keys || {}) },
        loaded: true,
        flashValid: false,
        crc32: 0,
      })),
    }));
    if (json.state.customTheme && typeof json.state.customTheme === "object") {
      state.customTheme = sanitizeCustomTheme(json.state.customTheme, VALID_KEY_ID_SET);
    }
    if (json.state.btLabels) {
      state.btLabels = { ...state.btLabels, ...json.state.btLabels };
    }
    state.pkDirty = true;
    persistPrefs(state);
    return true;
  }
  return false;
}

export function formatUptime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function syncValidMasksToProfiles(state, validLayerMasks) {
  if (!Array.isArray(validLayerMasks)) return;
  for (let p = 0; p < PK_MAX_PROFILES; p++) {
    const mask = validLayerMasks[p] || 0;
    for (let l = 0; l < PK_MAX_LAYERS; l++) {
      state.profiles[p].layers[l].flashValid = (mask & (1 << l)) !== 0;
    }
  }
}

export { IND_COLOR_CUSTOM, KB_KEYS };
