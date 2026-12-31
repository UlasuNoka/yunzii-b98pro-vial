// 7 YUNZII B98 PRO hardware colorways + 8th editable custom theme slot,
// plus color conversion and WCAG contrast helpers.

export const BUILTIN_THEMES = Object.freeze([
  {
    id: "pink",
    name: "Pink",
    mode: "light",
    vibe: "Blush / Sakura",
    kb: {
      case: "#F8D8EC", plate: "rgba(24,21,24,0.10)", alpha: "#F0EFF5", mod: "#EDDDE9",
      accent: "#F4BED6", detail: "#EFA7C3", arrow: "#EFA7C3", legend: "#372A2A",
      catBg: "#F8D8EC", catFill: "#F8D8EC", catStroke: "#372A2A", catTileStroke: "#372A2A",
    },
    chrome: {
      sidebar: "#f5f1f3", page: "#faf8f9", card: "#ffffff", raised: "#f1ebee", input: "#f6f2f4",
      ink1: "#21191c", ink2: "#5e5156", ink3: "#7c6e73",
      accent: "#c76891", accentInk: "#ffffff", btnBg: "#261c20", btnInk: "#ffffff",
    },
  },
  {
    id: "beige",
    name: "Beige",
    mode: "light",
    vibe: "Warm Sand / Ice Blue",
    kb: {
      case: "#DBD6D3", plate: "rgba(24,21,24,0.10)", alpha: "#ECE9E7", mod: "#D1CACA",
      accent: "#D0E1F1", detail: "#C29C8A", legend: "#2A1D17",
      catBg: "#DBD6D3", catFill: "#DBD6D3", catStroke: "#2A1D17", catTileStroke: "#2A1D17",
    },
    chrome: {
      sidebar: "#f2efe9", page: "#f7f4ee", card: "#fdfbf7", raised: "#ece6dc", input: "#f3eee6",
      ink1: "#1f1b16", ink2: "#5e554a", ink3: "#7b7266",
      accent: "#5b86ad", accentInk: "#ffffff", btnBg: "#26201a", btnInk: "#fdfbf7",
    },
  },
  {
    id: "blue",
    name: "Blue",
    mode: "light",
    vibe: "Frost / Nordic Sky",
    kb: {
      case: "#EAEEFA", plate: "rgba(24,21,24,0.10)", alpha: "#F3F2F5", mod: "#E2E6F1",
      accent: "#91B1CF", detail: "#86A7C8", arrow: "#86A7C8", legend: "#1D1919",
      catBg: "#EAEEFA", catFill: "#E2E6F1", catStroke: "#1D1919", catTileStroke: "#1D1919",
    },
    chrome: {
      sidebar: "#eff2f7", page: "#f5f7fa", card: "#ffffff", raised: "#e9eef5", input: "#f1f4f9",
      ink1: "#151c27", ink2: "#4b5565", ink3: "#6b7487",
      accent: "#4e7ca6", accentInk: "#ffffff", btnBg: "#182230", btnInk: "#ffffff",
    },
  },
  {
    id: "black",
    name: "Black",
    mode: "dark",
    vibe: "Obsidian / Champagne",
    kb: {
      case: "#232323", plate: "rgba(0,0,0,0.42)", alpha: "#30302F", mod: "#5D5C5D",
      accent: "#F8DDC4", detail: "#D3AE9D", legend: "#EAE6DF",
      catBg: "#232323", catFill: "#30302F", catStroke: "#F8DDC4", catTileStroke: "#F8DDC4",
    },
    chrome: {
      sidebar: "#0f0f10", page: "#141415", card: "#19191b", raised: "#232325", input: "#1e1e21",
      ink1: "#ededed", ink2: "#a1a1a6", ink3: "#85858b",
      accent: "#e5c2a0", accentInk: "#171513", btnBg: "#eae6df", btnInk: "#171513",
    },
  },
  {
    id: "matcha",
    name: "Matcha Green",
    mode: "light",
    vibe: "Sage Leaf / Soy Milk",
    kb: {
      case: "#96BB90", plate: "#F3EEE4", alpha: "#FCF5ED", mod: "#C4D6C4",
      accent: "#689C72", detail: "#CCB29B", legend: "#22190B",
      catBg: "#689C72", catFill: "#96BB90", catStroke: "#22190B", catTileStroke: "#FCF5ED",
    },
    chrome: {
      sidebar: "#f0f3ee", page: "#f6f8f4", card: "#fcfdf9", raised: "#e8eee6", input: "#eff3ed",
      ink1: "#1b211a", ink2: "#4f5c4e", ink3: "#6c7a6b",
      accent: "#4c8057", accentInk: "#ffffff", btnBg: "#1d261c", btnInk: "#fcfdf9",
    },
  },
  {
    id: "coffee",
    name: "Coffee Brown",
    mode: "dark",
    vibe: "Dark Roast / Iced Mint",
    kb: {
      case: "#3D312F", plate: "#EFECE6", alpha: "#FEFCF8", mod: "#493B38",
      accent: "#E7F8FF", detail: "#BC9B7C", legend: "#19130D",
      catBg: "#3D312F", catFill: "#3D312F", catStroke: "#FEFCF8", catTileStroke: "#FEFCF8",
    },
    chrome: {
      sidebar: "#12100f", page: "#161412", card: "#1c1917", raised: "#26221f", input: "#211d1b",
      ink1: "#efe9de", ink2: "#aba296", ink3: "#8a8176",
      accent: "#c9a581", accentInk: "#19130d", btnBg: "#efe9de", btnInk: "#19130d",
    },
  },
  {
    id: "lilac",
    name: "Lilac Purple",
    mode: "light",
    vibe: "Lavender / Wisteria",
    kb: {
      case: "#D5D2DD", plate: "rgba(24,21,24,0.10)", alpha: "#E2E2E2", mod: "#CECAD8",
      accent: "#E3D6DD", detail: "#B2ABBF", legend: "#070707",
      catBg: "#D5D2DD", catFill: "#D5D2DD", catStroke: "#070707", catTileStroke: "#070707", knobBg: "#B2ABBF",
    },
    chrome: {
      sidebar: "#f2f0f6", page: "#f7f6fa", card: "#ffffff", raised: "#ece9f3", input: "#f2f0f7",
      ink1: "#1b1823", ink2: "#554e66", ink3: "#756d88",
      accent: "#746299", accentInk: "#ffffff", btnBg: "#211c2d", btnInk: "#ffffff",
    },
  },
]);

export const KEYCAP_STYLES = Object.freeze(["solid", "pudding", "translucent"]);

export const SKIRT_FINISH_PRESETS = Object.freeze([
  { id: "smoky", label: "Smoky PC", color: "#534D43", opacity: 0.78 },
  { id: "milky", label: "Milky frosted", color: "#EAE8E4", opacity: 0.88 },
  { id: "clear", label: "Crystal clear", color: "#DCE8F4", opacity: 0.30 },
  { id: "tinted", label: "Tinted solid", color: null, opacity: 0.96 },
]);

export const DEFAULT_CUSTOM_THEME = Object.freeze({
  format: "b98pro-custom-theme-v2",
  id: "custom",
  name: "Custom keycaps",
  mode: "light",
  vibe: "User editable",
  kb: Object.freeze({
    case: "#D8D2C9",
    plate: "#C7C0B6",
    alpha: "#F5F1EB",
    mod: "#B8AEA2",
    accent: "#D97757",
    detail: "#7A8B7B",
    legend: "#231F1D",
    catBg: "#D8D2C9",
    catFill: "#D8D2C9",
    catStroke: "#231F1D",
    catTileStroke: "#231F1D",
    knobBg: "#D8D2C9",
    keyStyle: "solid",
    skirt: "#EAE8E4",
    skirtOpacity: 0.85,
  }),
  keyOverrides: Object.freeze({}),
});

const HEX6_RE = /^#[0-9A-Fa-f]{6}$/;
const SAFE_DATA_IMG_RE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const MAX_ART_DATA_LEN = 65536;
const STYLE_SET = new Set(KEYCAP_STYLES);

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeHex(val, fallback = "#000000") {
  if (typeof val === "string") {
    const t = val.trim();
    if (HEX6_RE.test(t)) return t.toUpperCase();
  }
  return fallback;
}

export function clampOpacity(val, fallback = 0.82) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(0.2, Math.min(1, n)) * 100) / 100;
}

export function hexToRgb(hex) {
  const clean = (hex || "#000000").replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean.padEnd(6, "0");
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function hexToRgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, Number(alpha)));
  return `rgba(${r},${g},${b},${a.toFixed(2)})`;
}

export function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export function lerpHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k);
}

export function hexToHsv(hex) {
  let { r, g, b } = hexToRgb(hex);
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), v: Math.round(v * 100) };
}

export function hsvToHex(h, s, v) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  v = Math.max(0, Math.min(100, v)) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

// QMK HSV uses 0..255 for H, S, V.
export function qmkHsvToHex(h255, s255, v255 = 255) {
  return hsvToHex((h255 / 255) * 360, (s255 / 255) * 100, (v255 / 255) * 100);
}

export function hexToQmkHs(hex) {
  const { h, s } = hexToHsv(hex);
  return {
    hue: Math.round((h / 360) * 255) & 0xFF,
    sat: Math.round((s / 100) * 255) & 0xFF,
  };
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(hexA, hexB) {
  const l1 = luminance(hexA);
  const l2 = luminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function readableInk(bgHex) {
  return luminance(bgHex) > 0.42 ? "#1C1819" : "#F5F5F7";
}

/**
 * Strictly validate and normalize any custom theme payload (Studio v1, Studio v2, or
 * external b98pro-custom-theme-v2 JSON with chassis/defaults). Strips unsafe URLs,
 * SVG data URIs, non-hex color strings, and invalid/prototype-polluting key IDs.
 */
export function sanitizeCustomTheme(raw, validKeyIds = null) {
  const src = (raw && typeof raw === "object") ? (raw.theme && typeof raw.theme === "object" ? raw.theme : raw) : {};
  const kbIn = (src.kb && typeof src.kb === "object") ? src.kb : {};
  const chIn = (src.chassis && typeof src.chassis === "object") ? src.chassis : {};
  const defIn = (src.defaults && typeof src.defaults === "object") ? src.defaults : {};
  const d = DEFAULT_CUSTOM_THEME.kb;

  const mode = src.mode === "dark" ? "dark" : "light";
  const nameRaw = typeof src.name === "string" ? src.name.trim().slice(0, 40) : "";
  const name = nameRaw || DEFAULT_CUSTOM_THEME.name;

  const caseCol = normalizeHex(kbIn.case ?? chIn.case, d.case);
  const plateFallback = mode === "dark" ? "#161618" : "#C7C0B6";
  const plateCol = normalizeHex(kbIn.plate ?? chIn.plate, plateFallback);
  const alphaCol = normalizeHex(kbIn.alpha ?? defIn.alpha, d.alpha);
  const modCol = normalizeHex(kbIn.mod ?? defIn.mod, d.mod);
  const accentCol = normalizeHex(kbIn.accent ?? defIn.accent, d.accent);
  const detailCol = normalizeHex(kbIn.detail ?? chIn.sledBadge, d.detail);
  const legendCol = normalizeHex(kbIn.legend ?? defIn.legend, d.legend);
  const knobBg = normalizeHex(kbIn.knobBg ?? kbIn.catBg ?? chIn.knobBg, caseCol);
  const defaultStroke = contrastRatio(knobBg, legendCol) >= 4.5 ? legendCol : readableInk(knobBg);
  const catStroke = normalizeHex(kbIn.catStroke ?? chIn.knobStroke, defaultStroke);
  const catTileStroke = normalizeHex(kbIn.catTileStroke ?? chIn.knobStroke, catStroke);
  const keyStyleCandidate = kbIn.keyStyle ?? defIn.style;
  const keyStyle = STYLE_SET.has(keyStyleCandidate) ? keyStyleCandidate : "solid";
  const skirtCol = normalizeHex(kbIn.skirt ?? chIn.skirt ?? defIn.skirt, mode === "dark" ? "#534D43" : "#EAE8E4");
  const skirtOpacity = clampOpacity(kbIn.skirtOpacity ?? chIn.skirtOpacity ?? defIn.skirtOpacity, 0.85);

  const keyOverrides = Object.create(null);
  const ovIn = (src.keyOverrides && typeof src.keyOverrides === "object") ? src.keyOverrides : {};
  for (const [kId, entry] of Object.entries(ovIn)) {
    if (!/^k_\d+_\d+$/.test(kId)) continue;
    if (validKeyIds && !validKeyIds.has(kId)) continue;
    if (!entry || typeof entry !== "object") continue;

    const clean = {};
    if (typeof entry.bg === "string" && HEX6_RE.test(entry.bg.trim())) {
      clean.bg = entry.bg.trim().toUpperCase();
    }
    if (entry.fg === "auto") {
      clean.fg = "auto";
    } else if (typeof entry.fg === "string" && HEX6_RE.test(entry.fg.trim())) {
      clean.fg = entry.fg.trim().toUpperCase();
    }
    if (STYLE_SET.has(entry.style)) {
      clean.style = entry.style;
    }
    if (typeof entry.skirt === "string" && HEX6_RE.test(entry.skirt.trim())) {
      clean.skirt = entry.skirt.trim().toUpperCase();
    }
    if (entry.skirtOpacity !== undefined && entry.skirtOpacity !== null) {
      const op = Number(entry.skirtOpacity);
      if (Number.isFinite(op)) clean.skirtOpacity = clampOpacity(op, skirtOpacity);
    }
    if (typeof entry.label === "string") {
      const lbl = entry.label.trim().slice(0, 12);
      if (lbl) clean.label = lbl;
    }
    if (typeof entry.noveltyDot === "string" && HEX6_RE.test(entry.noveltyDot.trim())) {
      clean.noveltyDot = entry.noveltyDot.trim().toUpperCase();
    }
    if (
      typeof entry.art === "string"
      && entry.art.length <= MAX_ART_DATA_LEN
      && SAFE_DATA_IMG_RE.test(entry.art)
    ) {
      clean.art = entry.art;
      delete clean.noveltyDot;
    }
    if (Object.keys(clean).length > 0) {
      keyOverrides[kId] = clean;
    }
  }

  return {
    format: "b98pro-custom-theme-v2",
    id: "custom",
    name,
    mode,
    vibe: typeof src.vibe === "string" && src.vibe.trim() ? src.vibe.trim().slice(0, 40) : "User editable",
    kb: {
      case: caseCol,
      plate: plateCol,
      alpha: alphaCol,
      mod: modCol,
      accent: accentCol,
      detail: detailCol,
      legend: legendCol,
      catBg: knobBg,
      catFill: knobBg,
      catStroke,
      catTileStroke,
      knobBg,
      keyStyle,
      skirt: skirtCol,
      skirtOpacity,
    },
    keyOverrides: { ...keyOverrides },
  };
}

/**
 * Build the Black Gold x YUNZII Twilight Pudding preset (all 100 keys inherit pudding housing
 * with a 6-row monochrome gradient and smoky translucent PC skirt).
 */
export function buildTwilightPreset(keys) {
  const rowColors = [
    "#E5E7E9", // R0: F-row — Cloud White
    "#C5C8CC", // R1: Num row — Silver Mist
    "#A3A6AA", // R2: QWERTY — Cool Ash
    "#74706A", // R3: ASDF — Warm Smoke Gray
    "#525458", // R4: ZXCV — Deep Slate
    "#3A3E45", // R5: Bottom — Midnight Slate
  ];

  const keyOverrides = {};
  for (const k of keys) {
    keyOverrides[k.id] = { bg: rowColors[k.row] || "#A3A6AA", fg: "auto" };
  }

  if (keyOverrides.k_4_0) keyOverrides.k_4_0.bg = "#36383C";
  if (keyOverrides.k_5_0) keyOverrides.k_5_0.bg = "#25292E";
  if (keyOverrides.k_5_1) keyOverrides.k_5_1.bg = "#25292E";
  if (keyOverrides.k_5_2) keyOverrides.k_5_2.bg = "#25292E";
  if (keyOverrides.k_5_5) keyOverrides.k_5_5.bg = "#3E4249";
  if (keyOverrides.k_4_18) keyOverrides.k_4_18 = { bg: "#2B3238", fg: "#F3F4F6", label: "Enter" };
  if (keyOverrides.k_2_18) keyOverrides.k_2_18 = { bg: "#685F55", fg: "#F3F4F6", label: "+" };

  if (keyOverrides.k_0_15) keyOverrides.k_0_15.label = "PrtSc";
  if (keyOverrides.k_1_14) keyOverrides.k_1_14.label = "Home";
  if (keyOverrides.k_2_14) keyOverrides.k_2_14.label = "End";
  if (keyOverrides.k_3_0) keyOverrides.k_3_0.label = "CapsLk";

  if (keyOverrides.k_0_16) keyOverrides.k_0_16 = { bg: "#ECEEF0", fg: "#2C5E9E", label: "Art 1", noveltyDot: "#3B82F6" };
  if (keyOverrides.k_0_17) keyOverrides.k_0_17 = { bg: "#ECEEF0", fg: "#B45309", label: "Art 2", noveltyDot: "#E59A3C" };
  if (keyOverrides.k_3_14) keyOverrides.k_3_14 = { bg: "#3B3735", fg: "#F8DDC4", label: "Art 3", noveltyDot: "#EC6E9F" };

  return sanitizeCustomTheme({
    format: "b98pro-custom-theme-v2",
    id: "custom",
    name: "Black Gold x YUNZII Twilight",
    mode: "dark",
    vibe: "Twilight Pudding PC",
    kb: {
      case: "#232323",
      plate: "#161618",
      alpha: "#A3A6AA",
      mod: "#525458",
      accent: "#3A3E45",
      detail: "#D3AE9D",
      legend: "#F3F4F6",
      knobBg: "#232323",
      catStroke: "#F8DDC4",
      catTileStroke: "#F8DDC4",
      keyStyle: "pudding",
      skirt: "#534D43",
      skirtOpacity: 0.78,
    },
    keyOverrides,
  });
}

export function buildPresetFromBuiltin(builtinId) {
  const b = BUILTIN_THEMES.find((t) => t.id === builtinId) || BUILTIN_THEMES[0];
  const plateHex = HEX6_RE.test(b.kb.plate) ? b.kb.plate : (b.mode === "dark" ? "#161618" : "#D4CDD2");
  return sanitizeCustomTheme({
    format: "b98pro-custom-theme-v2",
    id: "custom",
    name: `${b.name} (Custom)`,
    mode: b.mode,
    vibe: b.vibe,
    kb: {
      ...b.kb,
      plate: plateHex,
      keyStyle: "solid",
      skirt: b.mode === "dark" ? "#534D43" : "#EAE8E4",
      skirtOpacity: b.mode === "dark" ? 0.78 : 0.86,
    },
    keyOverrides: {},
  });
}

export function buildCustomThemePresets(keys) {
  return [
    { id: "twilight", label: "Black Gold x YUNZII Twilight (Pudding)", build: () => buildTwilightPreset(keys) },
    { id: "black", label: "Stock Black & Gold (Solid)", build: () => buildPresetFromBuiltin("black") },
    { id: "pink", label: "Stock Pink (Light)", build: () => buildPresetFromBuiltin("pink") },
    { id: "beige", label: "Stock Beige", build: () => buildPresetFromBuiltin("beige") },
    { id: "blue", label: "Stock Blue", build: () => buildPresetFromBuiltin("blue") },
    { id: "matcha", label: "Stock Matcha Green", build: () => buildPresetFromBuiltin("matcha") },
    { id: "coffee", label: "Stock Coffee Brown", build: () => buildPresetFromBuiltin("coffee") },
    { id: "lilac", label: "Stock Lilac Purple", build: () => buildPresetFromBuiltin("lilac") },
  ];
}

/**
 * Resolve final physical keycap appearance for a given key & active theme with 3-level fallback:
 * per-key override -> theme kb defaults -> safe contrast fallback.
 */
export function resolveKeycapAppearance(key, theme) {
  const kb = theme.kb;
  const ov = (theme.keyOverrides && theme.keyOverrides[key.id]) || null;

  const fallbackBg =
    key.role === "accent" ? kb.accent :
    key.role === "detail" ? (kb.arrow || kb.accent) :
    key.role === "mod" ? kb.mod : kb.alpha;

  const bg = ov?.bg || fallbackBg;
  const style = ov?.style || kb.keyStyle || "solid";
  const skirt = ov?.skirt || kb.skirt || (theme.mode === "dark" ? "#534D43" : "#EAE8E4");
  const skirtOpacity = ov?.skirtOpacity !== undefined ? ov.skirtOpacity : (kb.skirtOpacity ?? 0.85);

  let fg;
  if (ov?.fg && ov.fg !== "auto") {
    fg = ov.fg;
  } else if (ov?.fg === "auto" || ov?.bg) {
    fg = readableInk(bg);
  } else {
    fg = contrastRatio(bg, kb.legend) >= 4.5 ? kb.legend : readableInk(bg);
  }

  const label = (ov?.label && ov.label.length > 0) ? ov.label : key.label;
  return {
    bg,
    fg,
    style,
    skirt,
    skirtOpacity,
    skirtRgba: hexToRgba(skirt, skirtOpacity),
    label,
    art: ov?.art || null,
    noveltyDot: ov?.noveltyDot || null,
    hasOverride: Boolean(ov),
    hasCustomStyle: Boolean(ov?.style),
    hasCustomSkirt: Boolean(ov?.skirt || ov?.skirtOpacity !== undefined),
  };
}

function pickSafeChromeAccent(kb, isDark) {
  const cardBg = isDark ? "#1a1a1d" : "#ffffff";
  const candidates = [kb.accent, kb.detail, kb.catStroke];
  for (const c of candidates) {
    if (c && HEX6_RE.test(c) && contrastRatio(c, cardBg) >= 3.0) {
      return c;
    }
  }
  return isDark ? "#E5C2A0" : "#6D5D7E";
}

export function buildThemeList(customTheme) {
  const ct = sanitizeCustomTheme(customTheme || DEFAULT_CUSTOM_THEME);
  const isDark = ct.mode === "dark";
  const chromeAccent = pickSafeChromeAccent(ct.kb, isDark);
  const customBuilt = {
    ...ct,
    chrome: isDark
      ? {
          sidebar: "#101012", page: "#141416", card: "#1a1a1d", raised: "#242428", input: "#1f1f23",
          ink1: "#ededed", ink2: "#a1a1a6", ink3: "#85858b",
          accent: chromeAccent, accentInk: readableInk(chromeAccent), btnBg: "#ededed", btnInk: "#161618",
        }
      : {
          sidebar: "#f3f2f0", page: "#f8f7f5", card: "#ffffff", raised: "#eeece9", input: "#f5f4f1",
          ink1: "#1c1b19", ink2: "#57534e", ink3: "#78716c",
          accent: chromeAccent, accentInk: readableInk(chromeAccent), btnBg: "#1f1d1b", btnInk: "#ffffff",
        },
  };
  return [...BUILTIN_THEMES, customBuilt];
}

export function applyThemeTokens(theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.mode = theme.mode;
  const c = theme.chrome;
  const k = theme.kb;
  const dark = theme.mode === "dark";

  root.style.setProperty("--bg-sidebar", c.sidebar);
  root.style.setProperty("--bg-page", c.page);
  root.style.setProperty("--bg-card", c.card);
  root.style.setProperty("--bg-raised", c.raised);
  root.style.setProperty("--bg-input", c.input);
  root.style.setProperty("--ink-1", c.ink1);
  root.style.setProperty("--ink-2", c.ink2);
  root.style.setProperty("--ink-3", c.ink3);

  const { r, g, b } = hexToRgb(c.ink1);
  root.style.setProperty("--hairline", `rgba(${r},${g},${b},0.08)`);
  root.style.setProperty("--hairline-strong", `rgba(${r},${g},${b},0.16)`);

  const ar = hexToRgb(c.accent);
  root.style.setProperty("--accent", c.accent);
  root.style.setProperty("--accent-soft", `rgba(${ar.r},${ar.g},${ar.b},${dark ? 0.18 : 0.13})`);
  root.style.setProperty("--accent-ink", c.accentInk);
  root.style.setProperty("--btn-primary-bg", c.btnBg);
  root.style.setProperty("--btn-primary-ink", c.btnInk);
  root.style.setProperty("--btn-primary-highlight", dark ? "inset 0 1px 0 rgba(255,255,255,0.2)" : "inset 0 1px 0 rgba(255,255,255,0.12)");

  root.style.setProperty("--ok", dark ? "#4cc38a" : "#16a34a");
  root.style.setProperty("--ok-soft", dark ? "rgba(76,195,138,0.14)" : "rgba(22,163,74,0.11)");
  root.style.setProperty("--warn", dark ? "#e9a23b" : "#b45309");
  root.style.setProperty("--warn-soft", dark ? "rgba(233,162,59,0.15)" : "rgba(180,83,9,0.11)");
  root.style.setProperty("--err", dark ? "#e5484d" : "#dc2626");
  root.style.setProperty("--err-soft", dark ? "rgba(229,72,77,0.15)" : "rgba(220,38,38,0.11)");
  root.style.setProperty("--shadow-card", dark ? "none" : "0 1px 2px rgba(0,0,0,0.04)");

  root.style.setProperty("--kb-case", k.case);
  root.style.setProperty("--kb-alpha", k.alpha);
  root.style.setProperty("--kb-mod", k.mod);
  root.style.setProperty("--kb-accent", k.accent);
  root.style.setProperty("--kb-detail", k.detail);
  root.style.setProperty("--kb-legend", k.legend);
  root.style.setProperty("--kb-skirt", hexToRgba(k.skirt || (dark ? "#534D43" : "#EAE8E4"), k.skirtOpacity ?? 0.85));
  root.style.setProperty("--kb-cat-bg", k.knobBg || k.catBg || k.case);
  root.style.setProperty("--kb-cat-stroke", k.catStroke || k.legend);
  root.style.setProperty("--kb-knob-stroke", k.catTileStroke || k.catStroke || k.legend);
  root.style.setProperty("--kb-sled-ink", contrastRatio(k.detail, k.legend) >= 3.5 ? k.legend : readableInk(k.detail));
}
