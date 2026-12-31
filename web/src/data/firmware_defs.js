// Firmware definitions mirrored from keyboards/hfdkb/si2911/:
// - bled/bled.h (BLED/SLED modes & hardware color presets)
// - common/ext_cfg.c (indicator color presets 0 = White, 1..7 = Red..Purple)
// - keymaps/vial/vial.json (20 customKeycodes QK_KB_0..19)
// - keymaps/vial/keymap.c (default 6-layer keymap + encoder map)
// - keymaps/vial/config.h (Vial dynamic EEPROM slot capacities)

import { KB_KEYS } from "./geometry.js";

export const HW_SPEC = Object.freeze({
  name: "YUNZII B98 PRO",
  mcu: "WB32FQ95",
  vidPid: "0xFFFE:0x00AA",
  ledDriver: "SNLED27351",
  extFlashName: "ZB25VQ80",
  extFlashJedec: "5E 32 14",
  extEepromKb: 64,
  extPerKeyKb: 256,
  extReservedKb: 700,
  maxBrightness: 180,
  vialSlots: Object.freeze({
    layers: 6,
    macros: 32,
    combos: 16,
    tapDance: 16,
    keyOverrides: 16,
    altRepeat: 16,
  }),
});

export const BLED_MODES = Object.freeze(["Flow", "Neon", "Breathing", "Solid"]);
export const SLED_MODES = Object.freeze(["Flow", "Cycle", "Neon", "Breathing", "Solid"]);

// Verified control usage from keyboards/hfdkb/si2911/bled/bled.c.
export const BLED_MODE_META = Object.freeze([
  { id: 0, name: "Flow", usesColor: false, usesSpeed: true, colorHint: "Full rainbow flow (color unused)" },
  { id: 1, name: "Neon", usesColor: false, usesSpeed: true, colorHint: "Automatic hue cycle (color unused)" },
  { id: 2, name: "Breathing", usesColor: true, usesSpeed: true, colorHint: "", speedHint: "" },
  { id: 3, name: "Solid", usesColor: true, usesSpeed: false, colorHint: "", speedHint: "Static color (speed unused)" },
]);

export const SLED_MODE_META = Object.freeze([
  { id: 0, name: "Flow", usesColor: false, usesSpeed: true, colorHint: "Full rainbow flow (color unused)" },
  { id: 1, name: "Cycle", usesColor: true, usesSpeed: true, colorHint: "", speedHint: "" },
  { id: 2, name: "Neon", usesColor: false, usesSpeed: true, colorHint: "Automatic hue cycle (color unused)" },
  { id: 3, name: "Breathing", usesColor: true, usesSpeed: true, colorHint: "", speedHint: "" },
  { id: 4, name: "Solid", usesColor: true, usesSpeed: false, colorHint: "", speedHint: "Static color (speed unused)" },
]);

// Matches bled_color_preset_t in bled/bled.h:
// 0 = COLOR_RAINBOW (SLED only), 1..8 = COLOR_RED..COLOR_WHITE (both BLED and SLED).
export const AUX_COLORS = Object.freeze([
  { id: 0, name: "Rainbow", hex: null },
  { id: 1, name: "Red", hex: "#E5484D" },
  { id: 2, name: "Orange", hex: "#F08C4B" },
  { id: 3, name: "Yellow", hex: "#F2CE5B" },
  { id: 4, name: "Green", hex: "#4CC38A" },
  { id: 5, name: "Cyan", hex: "#58C4DC" },
  { id: 6, name: "Blue", hex: "#5B8DEF" },
  { id: 7, name: "Purple", hex: "#9B7CE8" },
  { id: 8, name: "White", hex: "#F4F4F6" },
]);

// Matches ext_cfg_apply_ind_preset() in common/ext_cfg.c:
// 0 = White (0xC8, 0xC8, 0xC8), 1..7 = hsv_table[0..6] (Red..Purple) at V = 0xC8.
export const IND_PRESETS = Object.freeze([
  { id: 0, name: "White", r: 0xC8, g: 0xC8, b: 0xC8, hex: "#C8C8C8" },
  { id: 1, name: "Red", r: 0xC8, g: 0x00, b: 0x00, hex: "#C80000" },
  { id: 2, name: "Orange", r: 0xC8, g: 0x62, b: 0x00, hex: "#C86200" },
  { id: 3, name: "Yellow", r: 0xC8, g: 0xC8, b: 0x00, hex: "#C8C800" },
  { id: 4, name: "Green", r: 0x00, g: 0xC8, b: 0x00, hex: "#00C800" },
  { id: 5, name: "Cyan", r: 0x00, g: 0xC8, b: 0xC8, hex: "#00C8C8" },
  { id: 6, name: "Blue", r: 0x00, g: 0x00, b: 0xC8, hex: "#0000C8" },
  { id: 7, name: "Purple", r: 0x86, g: 0x00, b: 0xC8, hex: "#8600C8" },
]);

export const DEVS_LABELS = Object.freeze({
  0: "USB",
  1: "BT1",
  2: "BT2",
  3: "BT3",
  4: "2.4G",
});

export const IND_MODE_NAMES = Object.freeze(["Always", "Fn only", "Off"]);
export const REACT_MODE_NAMES = Object.freeze(["Release", "Press", "Hold Glow"]);

export const KEYMAP_LAYER_NAMES = Object.freeze([
  "L0 · Win",
  "L1 · Win Fn",
  "L2 · Mac",
  "L3 · Mac Fn",
  "L4 · Extra",
  "L5 · Extra",
]);

// Exact 20 custom keycodes (QK_KB_0..19) matching keyboards/hfdkb/si2911/keymaps/vial/vial.json.
export const CUSTOM_KEYCODES = Object.freeze([
  { index: 0, code: "BT_HOST1", shortName: "BT_1", title: "Switch to Bluetooth host 1" },
  { index: 1, code: "BT_HOST2", shortName: "BT_2", title: "Switch to Bluetooth host 2" },
  { index: 2, code: "BT_HOST3", shortName: "BT_3", title: "Switch to Bluetooth host 3" },
  { index: 3, code: "BT_2_4G", shortName: "2_4G", title: "Switch to 2.4G wireless receiver" },
  { index: 4, code: "BT_USB", shortName: "USB", title: "Switch to USB wired mode" },
  { index: 5, code: "BT_VOL", shortName: "Batt.Check", title: "Query battery voltage on LEDs" },
  { index: 6, code: "BLED_MOD", shortName: "BLED_MOD", title: "Switch Type-C light mode" },
  { index: 7, code: "BLED_HUI", shortName: "BLED_HUI", title: "Cycle Type-C light color" },
  { index: 8, code: "BLED_VAI", shortName: "BLED_VAI", title: "Adjust Type-C light brightness" },
  { index: 9, code: "BLED_SPI", shortName: "BLED_SPI", title: "Adjust Type-C light speed" },
  { index: 10, code: "SLED_MOD", shortName: "SLED_MOD", title: "Switch Cat strip mode" },
  { index: 11, code: "SLED_HUI", shortName: "SLED_HUI", title: "Cycle Cat strip color" },
  { index: 12, code: "SLED_VAI", shortName: "SLED_VAI", title: "Adjust Cat strip brightness" },
  { index: 13, code: "SLED_SPI", shortName: "SLED_SPI", title: "Adjust Cat strip speed" },
  { index: 14, code: "RGB_TEST", shortName: "RGB_TEST", title: "RGB hardware test mode" },
  { index: 15, code: "WIN_TSK", shortName: "WIN_TSK", title: "Open Windows Task View (Win+Tab)" },
  { index: 16, code: "REACT_TOG", shortName: "REACT_TOG", title: "Cycle RGB react mode (Release / Press / Hold Glow)" },
  { index: 17, code: "IND_MOD", shortName: "IND_MOD", title: "Cycle Win/Num indicator mode (Always / Fn-only / Off)" },
  { index: 18, code: "IND_CLR", shortName: "IND_CLR", title: "Cycle Win/Num indicator color preset" },
  { index: 19, code: "PK_TOG", shortName: "PK_TOG", title: "Cycle active Per-Key RGB profile / Off" },
]);

export const KEYCODE_CATALOG = Object.freeze({
  Basic: [
    { code: "KC_ESC", label: "Esc" }, { code: "KC_TAB", label: "Tab" },
    { code: "KC_CAPS", label: "Caps" }, { code: "KC_LSFT", label: "LShift" },
    { code: "KC_LCTL", label: "LCtrl" }, { code: "KC_LWIN", label: "Win" },
    { code: "KC_LALT", label: "LAlt" }, { code: "KC_SPC", label: "Space" },
    { code: "KC_ENT", label: "Enter" }, { code: "KC_BSPC", label: "Bksp" },
    { code: "KC_DEL", label: "Del" }, { code: "KC_INS", label: "Ins" },
    { code: "KC_HOME", label: "Home" }, { code: "KC_END", label: "End" },
    { code: "KC_PGUP", label: "PgUp" }, { code: "KC_PGDN", label: "PgDn" },
    { code: "KC_UP", label: "↑" }, { code: "KC_LEFT", label: "←" },
    { code: "KC_DOWN", label: "↓" }, { code: "KC_RGHT", label: "→" },
    { code: "KC_PSCR", label: "PrtSc" }, { code: "KC_SCRL", label: "ScrLk" },
    { code: "KC_PAUS", label: "Pause" }, { code: "KC_NUM", label: "Num" },
  ],
  Layers: [
    { code: "MO(1)", label: "MO(1)" }, { code: "MO(2)", label: "MO(2)" },
    { code: "MO(3)", label: "MO(3)" }, { code: "MO(4)", label: "MO(4)" },
    { code: "MO(5)", label: "MO(5)" }, { code: "TG(1)", label: "TG(1)" },
    { code: "TG(4)", label: "TG(4)" }, { code: "TG(5)", label: "TG(5)" },
    { code: "TO(0)", label: "TO(0)" }, { code: "TO(2)", label: "TO(2)" },
    { code: "DF(0)", label: "DF(Win)" }, { code: "DF(2)", label: "DF(Mac)" },
    { code: "OSL(4)", label: "OSL(4)" }, { code: "LT(1,SPC)", label: "LT1·Spc" },
  ],
  Quantum: [
    { code: "KC_TRNS", label: "▽" }, { code: "KC_NO", label: "No" },
    { code: "CW_TOGG", label: "CapsW" }, { code: "NK_TOGG", label: "NKRO" },
    { code: "GU_TOGG", label: "WinLk" }, { code: "CM_TOGG", label: "Combo" },
    { code: "EE_CLR", label: "EE Clr" }, { code: "QK_BOOT", label: "Boot" },
    { code: "RM_TOGG", label: "RGB" }, { code: "RM_NEXT", label: "RGB+" },
    { code: "RM_HUEU", label: "Hue+" }, { code: "RM_VALU", label: "Bri+" },
    { code: "RM_VALD", label: "Bri−" }, { code: "RM_SPDU", label: "Spd+" },
    { code: "RM_SPDD", label: "Spd−" },
  ],
  Media: [
    { code: "KC_MUTE", label: "Mute" }, { code: "KC_VOLU", label: "Vol+" },
    { code: "KC_VOLD", label: "Vol−" }, { code: "KC_MPLY", label: "Play" },
    { code: "KC_MNXT", label: "Next" }, { code: "KC_MPRV", label: "Prev" },
    { code: "KC_MSTP", label: "Stop" }, { code: "KC_BRIU", label: "Scr+" },
    { code: "KC_BRID", label: "Scr−" }, { code: "KC_MYCM", label: "Files" },
    { code: "KC_MAIL", label: "Mail" }, { code: "KC_WHOM", label: "Home" },
  ],
  User: CUSTOM_KEYCODES.map((c) => ({ code: c.code, label: c.shortName })),
});

const LABEL_TO_KC = Object.freeze({
  Esc: "KC_ESC", "`": "KC_GRV", "-": "KC_MINS", "=": "KC_EQL", Bksp: "KC_BSPC",
  Ins: "KC_INS", Num: "KC_NUM", "/": "KC_SLSH", "*": "KC_PAST", Tab: "KC_TAB",
  "[": "KC_LBRC", "]": "KC_RBRC", "\\": "KC_BSLS", PgUp: "KC_PGUP", "+": "KC_PPLS",
  Caps: "KC_CAPS", ";": "KC_SCLN", "'": "KC_QUOT", Enter: "KC_ENT", PgDn: "KC_PGDN",
  Shift: "KC_LSFT", ",": "KC_COMM", ".": "KC_DOT", "↑": "KC_UP", Ent: "KC_PENT",
  Ctrl: "KC_LCTL", Win: "KC_LWIN", Alt: "KC_LALT", Space: "KC_SPC", Fn: "MO(1)",
  "←": "KC_LEFT", "↓": "KC_DOWN", "→": "KC_RGHT", Del: "KC_DEL", Home: "KC_HOME",
  End: "KC_END", Pause: "KC_PAUS",
});

const SHORT_LABELS = Object.freeze({
  KC_TRNS: "▽", KC_NO: "—", KC_ESC: "Esc", KC_GRV: "`", KC_MINS: "-", KC_EQL: "=",
  KC_BSPC: "Bksp", KC_INS: "Ins", KC_NUM: "Num", KC_PSLS: "/", KC_PAST: "*", KC_PMNS: "-",
  KC_TAB: "Tab", KC_LBRC: "[", KC_RBRC: "]", KC_BSLS: "\\", KC_PGUP: "PgUp", KC_PPLS: "+",
  KC_CAPS: "Caps", KC_SCLN: ";", KC_QUOT: "'", KC_ENT: "Enter", KC_PGDN: "PgDn",
  KC_LSFT: "Shift", KC_RSFT: "Shift", KC_COMM: ",", KC_DOT: ".", KC_SLSH: "/",
  KC_UP: "↑", KC_PENT: "Ent", KC_LCTL: "Ctrl", KC_LWIN: "Win", KC_LALT: "Alt",
  KC_LOPT: "Opt", KC_LCMD: "Cmd", KC_RCMD: "Cmd", KC_RALT: "Alt", KC_SPC: "Space",
  KC_LEFT: "←", KC_DOWN: "↓", KC_RGHT: "→", KC_DEL: "Del", KC_HOME: "Home",
  KC_END: "End", KC_PAUS: "Pause", KC_PSCR: "PrtSc", KC_SCRL: "ScrLk",
  KC_P0: "0", KC_P1: "1", KC_P2: "2", KC_P3: "3", KC_P4: "4",
  KC_P5: "5", KC_P6: "6", KC_P7: "7", KC_P8: "8", KC_P9: "9", KC_PDOT: ".",
  KC_MUTE: "Mute", KC_VOLU: "Vol+", KC_VOLD: "Vol−", KC_MPLY: "Play",
  KC_MNXT: "Next", KC_MPRV: "Prev", KC_BRIU: "Scr+", KC_BRID: "Scr−",
  KC_MYCM: "Files", KC_MAIL: "Mail", KC_WHOM: "Web",
  MAC_TSK: "Mission", MAC_SEH: "Spotl",
  BT_HOST1: "BT1", BT_HOST2: "BT2", BT_HOST3: "BT3", BT_2_4G: "2.4G", BT_USB: "USB",
  BT_VOL: "Batt%", BLED_MOD: "B·Mod", BLED_HUI: "B·Col", BLED_VAI: "B·Bri", BLED_SPI: "B·Spd",
  SLED_MOD: "S·Mod", SLED_HUI: "S·Col", SLED_VAI: "S·Bri", SLED_SPI: "S·Spd",
  RGB_TEST: "RGB Tst", WIN_TSK: "TaskV", REACT_TOG: "React", IND_MOD: "IndM", IND_CLR: "IndC",
  PK_TOG: "PK Tog",
  RM_TOGG: "RGB", RM_NEXT: "RGB+", RM_HUEU: "Hue+", RM_VALU: "Bri+", RM_VALD: "Bri−",
  RM_SPDU: "Spd+", RM_SPDD: "Spd−", GU_TOGG: "WinLk", NK_TOGG: "NKRO", EE_CLR: "EE Clr",
  CW_TOGG: "CapsW", CM_TOGG: "Combo", QK_BOOT: "Boot",
});

export function keycodeDisplayLabel(code) {
  if (!code) return "▽";
  if (SHORT_LABELS[code]) return SHORT_LABELS[code];
  if (code.startsWith("KC_")) return code.slice(3);
  return code;
}

/**
 * Create the 6-layer default keymap matching keyboards/hfdkb/si2911/keymaps/vial/keymap.c 1:1.
 */
export function createDefaultKeymaps() {
  const emptyKeys = () => {
    const map = {};
    for (const k of KB_KEYS) map[k.id] = "KC_TRNS";
    return map;
  };

  // Layer 0: WIN_BASE
  const l0 = {};
  for (const k of KB_KEYS) {
    if (k.id === "k_1_16") l0[k.id] = "KC_PSLS";
    else if (k.id === "k_1_17") l0[k.id] = "KC_PAST";
    else if (k.id === "k_1_18") l0[k.id] = "KC_PMNS";
    else if (k.id === "k_4_13") l0[k.id] = "KC_RSFT";
    else if (k.id === "k_5_11") l0[k.id] = "KC_RALT";
    else if (k.zone === "num" && /^\d$/.test(k.label)) l0[k.id] = `KC_P${k.label}`;
    else if (k.id === "k_5_17") l0[k.id] = "KC_PDOT";
    else if (/^[A-Z0-9]$/.test(k.label) || /^F\d+$/.test(k.label)) l0[k.id] = `KC_${k.label}`;
    else l0[k.id] = LABEL_TO_KC[k.label] || "KC_NO";
  }

  // Layer 1: WIN_FN (verified 1:1 against keymap.c lines 49-55)
  const l1 = emptyKeys();
  Object.assign(l1, {
    k_0_0: "EE_CLR",
    k_0_2: "KC_BRID", k_0_3: "KC_BRIU", k_0_4: "WIN_TSK", k_0_5: "KC_MYCM",
    k_0_6: "KC_MAIL", k_0_7: "KC_WHOM", k_0_8: "KC_MPRV", k_0_9: "KC_MPLY",
    k_0_10: "KC_MNXT", k_0_11: "KC_MUTE", k_0_12: "KC_VOLD", k_0_13: "KC_VOLU",
    k_0_15: "KC_PSCR", k_0_16: "KC_SCRL",
    k_1_1: "BT_HOST1", k_1_2: "BT_HOST2", k_1_3: "BT_HOST3", k_1_4: "BT_2_4G",
    k_1_13: "RM_TOGG",
    k_2_0: "RGB_TEST", k_2_10: "NK_TOGG", k_2_13: "RM_NEXT",
    k_3_13: "RM_HUEU",
    k_4_0: "BLED_MOD", k_4_1: "BLED_HUI", k_4_5: "BT_VOL",
    k_4_10: "SLED_HUI", k_4_13: "SLED_MOD", k_4_14: "RM_VALU",
    k_5_0: "BLED_SPI", k_5_1: "GU_TOGG", k_5_2: "BLED_VAI",
    k_5_5: "SLED_SPI", k_5_11: "SLED_VAI",
    k_5_13: "RM_SPDD", k_5_14: "RM_VALD", k_5_15: "RM_SPDU",
  });

  // Layer 2: MAC_BASE (keymap.c lines 57-63)
  const l2 = { ...l0 };
  Object.assign(l2, {
    k_0_2: "KC_BRID", k_0_3: "KC_BRIU", k_0_4: "MAC_TSK", k_0_5: "MAC_SEH",
    k_0_8: "KC_MPRV", k_0_9: "KC_MPLY", k_0_10: "KC_MNXT",
    k_0_11: "KC_MUTE", k_0_12: "KC_VOLD", k_0_13: "KC_VOLU",
    k_5_1: "KC_LOPT", k_5_2: "KC_LCMD", k_5_11: "KC_RCMD", k_5_12: "MO(3)",
  });

  // Layer 3: MAC_FN (keymap.c lines 65-71)
  const l3 = { ...l1 };
  Object.assign(l3, {
    k_0_2: "KC_F1", k_0_3: "KC_F2", k_0_4: "KC_F3", k_0_5: "KC_F4",
    k_0_6: "KC_F5", k_0_7: "KC_F6", k_0_8: "KC_F7", k_0_9: "KC_F8",
    k_0_10: "KC_F9", k_0_11: "KC_F10", k_0_12: "KC_F11", k_0_13: "KC_F12",
    k_5_1: "KC_TRNS",
  });

  return [
    { keys: l0, encoder: { ccw: "KC_VOLD", push: "KC_MUTE", cw: "KC_VOLU" } },
    { keys: l1, encoder: { ccw: "KC_TRNS", push: "KC_TRNS", cw: "KC_TRNS" } },
    { keys: l2, encoder: { ccw: "KC_VOLD", push: "KC_MUTE", cw: "KC_VOLU" } },
    { keys: l3, encoder: { ccw: "KC_TRNS", push: "KC_TRNS", cw: "KC_TRNS" } },
    { keys: emptyKeys(), encoder: { ccw: "KC_TRNS", push: "KC_TRNS", cw: "KC_TRNS" } },
    { keys: emptyKeys(), encoder: { ccw: "KC_TRNS", push: "KC_TRNS", cw: "KC_TRNS" } },
  ];
}
