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

export const DEFAULT_CUSTOM_THEME = Object.freeze({
  id: "custom",
  name: "Custom keycaps",
  mode: "light",
  vibe: "User editable",
  kb: Object.freeze({
    case: "#D8D2C9", plate: "rgba(24,21,24,0.10)", alpha: "#F5F1EB", mod: "#B8AEA2",
    accent: "#D97757", detail: "#7A8B7B", legend: "#231F1D",
    catBg: "#D8D2C9", catFill: "#D8D2C9", catStroke: "#231F1D",
  }),
});

export function hexToRgb(hex) {
  const clean = (hex || "#000000").replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean.padEnd(6, "0");
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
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

export function buildThemeList(customTheme) {
  const ct = customTheme || DEFAULT_CUSTOM_THEME;
  const isDark = ct.mode === "dark";
  const customBuilt = {
    ...ct,
    chrome: isDark
      ? {
          sidebar: "#101012", page: "#141416", card: "#1a1a1d", raised: "#242428", input: "#1f1f23",
          ink1: "#ededed", ink2: "#a1a1a6", ink3: "#85858b",
          accent: ct.kb.accent, accentInk: readableInk(ct.kb.accent), btnBg: "#ededed", btnInk: "#161618",
        }
      : {
          sidebar: "#f3f2f0", page: "#f8f7f5", card: "#ffffff", raised: "#eeece9", input: "#f5f4f1",
          ink1: "#1c1b19", ink2: "#57534e", ink3: "#78716c",
          accent: ct.kb.accent, accentInk: readableInk(ct.kb.accent), btnBg: "#1f1d1b", btnInk: "#ffffff",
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
  root.style.setProperty("--kb-cat-bg", k.knobBg || k.catBg || k.case);
  root.style.setProperty("--kb-cat-stroke", k.catStroke || k.legend);
  root.style.setProperty("--kb-knob-stroke", k.catTileStroke || k.catStroke || k.legend);
  root.style.setProperty("--kb-sled-ink", contrastRatio(k.detail, k.legend) >= 3.5 ? k.legend : readableInk(k.detail));
}
