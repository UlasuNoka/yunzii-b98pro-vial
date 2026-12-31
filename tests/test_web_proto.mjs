import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { crc32, perkeyLayerCrc32 } from "../web/src/protocol/crc32.js";
import {
  IND_COLOR_CUSTOM,
  LED_FLAG_ALL,
  LED_FLAG_NONE,
  PK_ERASE_ALL_LAYERS,
  PK_OPAQUE,
  ProtoFbClient,
  ProtoFbError,
  STATUS,
} from "../web/src/protocol/proto_fb.js";
import {
  B98_VIALRGB_EFFECTS,
  VIALRGB_EFFECT_META,
  VIALRGB_EFFECT_OFF,
  VialRgbClient,
  getVialRgbEffectMeta,
} from "../web/src/protocol/vialrgb.js";
import { MockTransport } from "../web/src/transport/mock_transport.js";
import { KB_KEYS } from "../web/src/data/geometry.js";
import {
  AUX_COLORS,
  BLED_MODE_META,
  CUSTOM_KEYCODES,
  IND_PRESETS,
  SLED_MODE_META,
  createDefaultKeymaps,
} from "../web/src/data/firmware_defs.js";
import {
  BUILTIN_THEMES,
  SKIRT_FINISH_PRESETS,
  buildCustomThemePresets,
  buildThemeList,
  buildTwilightPreset,
  contrastRatio,
  escapeHtml,
  hexToQmkHs,
  qmkHsvToHex,
  resolveKeycapAppearance,
  sanitizeCustomTheme,
} from "../web/src/data/themes.js";
import { KEY_BY_ID } from "../web/src/data/geometry.js";
import {
  FX_KEY_COUNT,
  computeBledFrame,
  computeCompositeKeyFrame,
  computeMatrixKeyFrame,
  computeSledFrame,
} from "../web/src/ui/fx_preview.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("CRC32 matches standard IEEE 802.3 and firmware Per-Key test vector", () => {
  const check = new TextEncoder().encode("123456789");
  assert.equal(crc32(check), 0xCBF43926);

  // Matches tests/test_proto_fb.py layer4_rgb test vector: LED 0 red, LED 5 green, flags=2.
  const rgb = new Uint8Array(300);
  rgb.set([255, 0, 0], 0);
  rgb.set([0, 255, 0], 15);
  const full = new Uint8Array(301);
  full[0] = 2;
  full.set(rgb, 1);
  assert.equal(perkeyLayerCrc32(2, rgb), crc32(full));
});

test("KB_KEYS geometry matches keyboards/hfdkb/si2911/keyboard.json rgb_matrix.layout 1:1", () => {
  const kbJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, "keyboards/hfdkb/si2911/keyboard.json"), "utf8")
  );
  const rgbKeys = kbJson.rgb_matrix.layout.filter((entry) => Array.isArray(entry.matrix));
  assert.equal(KB_KEYS.length, 100);
  assert.equal(rgbKeys.length, 100);

  for (let i = 0; i < 100; i++) {
    assert.equal(KB_KEYS[i].idx, i);
    assert.equal(KB_KEYS[i].row, rgbKeys[i].matrix[0], `Row mismatch at LED ${i}`);
    assert.equal(KB_KEYS[i].col, rgbKeys[i].matrix[1], `Col mismatch at LED ${i}`);
    assert.equal(KB_KEYS[i].lx, rgbKeys[i].x, `LED X mismatch at LED ${i}`);
    assert.equal(KB_KEYS[i].ly, rgbKeys[i].y, `LED Y mismatch at LED ${i}`);
  }
});

test("CUSTOM_KEYCODES and default Layer 1 match vial.json and keymap.c", () => {
  const vialJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, "keyboards/hfdkb/si2911/keymaps/vial/vial.json"), "utf8")
  );
  assert.equal(CUSTOM_KEYCODES.length, vialJson.customKeycodes.length);
  for (let i = 0; i < CUSTOM_KEYCODES.length; i++) {
    assert.equal(CUSTOM_KEYCODES[i].shortName, vialJson.customKeycodes[i].shortName);
  }

  const layers = createDefaultKeymaps();
  assert.equal(layers.length, 6);
  // Verified real matrix positions from keymap.c: BT_VOL on B [4,5], SLED_SPI on Space [5,5].
  assert.equal(layers[1].keys.k_4_5, "BT_VOL");
  assert.equal(layers[1].keys.k_5_5, "SLED_SPI");
  assert.equal(layers[1].keys.k_1_4, "BT_2_4G");
  assert.equal(layers[0].encoder.push, "KC_MUTE");
  assert.equal(layers[0].encoder.ccw, "KC_VOLD");
  assert.equal(layers[0].encoder.cw, "KC_VOLU");
});

test("0xFB client round-trip: INFO, TELEMETRY (locks + rgb_flags), CFG, SET_RGB_FLAGS", async () => {
  const transport = new MockTransport({ seedDemoData: false });
  await transport.connect();
  const fb = new ProtoFbClient(transport);

  const info = await fb.getInfo();
  assert.equal(info.protoVer, 1);
  assert.equal(info.keyLedCount, 100);
  assert.equal(info.auxLedCount, 7);
  assert.equal(info.layerCount, 6);
  assert.equal(info.profileCount, 8);
  assert.equal(info.maxBrightness, 180);
  assert.equal(info.buildIdHex, "0x00EF0F99");
  assert.equal(info.flashSizeKb, 1024);
  assert.equal(info.validProfileMask, 0);

  const tel = await fb.getTelemetry();
  assert.equal(tel.pvol, 84);
  assert.equal(tel.chargeFlags.cable, true);
  assert.equal(tel.chargeFlags.charging, true);
  assert.equal(tel.locks.num, true);
  assert.equal(tel.locks.nkro, true);
  assert.equal(tel.locks.combos, true);
  assert.equal(tel.rgbFlags, LED_FLAG_ALL);
  assert.equal(tel.rgbEnabled, true);

  // CMD_SET_RGB_FLAGS (0x0A): safe matrix off + on without killing indicators.
  const eeBefore = transport.rgbEeWrites;
  const offRes = await fb.setRgbFlags(LED_FLAG_NONE, { persist: false });
  assert.equal(offRes.rgbFlags, LED_FLAG_NONE);
  assert.equal(offRes.rgbEnabled, false);
  assert.equal(transport.rgbEeWrites, eeBefore);
  assert.equal(transport.rgb.enabledCfg, true);

  const onRes = await fb.setRgbFlags(LED_FLAG_ALL, { persist: true });
  assert.equal(onRes.rgbFlags, LED_FLAG_ALL);
  assert.equal(onRes.rgbEnabled, true);
  assert.equal(transport.rgbEeWrites, eeBefore + 1);

  // CMD_SET_CFG validation and persistence.
  const cfgEeBefore = transport.eeWrites;
  const liveCfg = await fb.setCfg({
    bledVal: 120,
    bledSpeed: 96,
    sledColor: 0, // Rainbow valid for SLED
    sledVal: 150,
    indMode: 1,
    indColorIdx: IND_COLOR_CUSTOM,
    indR: 12,
    indG: 34,
    indB: 56,
    reactMode: 2,
    ledOffMin: 10,
    deepSleepMin: 0, // 0 = disabled
    perKeyOpaque: true,
  }, { persist: false });
  assert.equal(transport.eeWrites, cfgEeBefore);
  assert.equal(liveCfg.bledVal, 120);
  assert.equal(liveCfg.sledColor, 0);
  assert.equal(liveCfg.indMode, 1);
  assert.equal(liveCfg.indColorIdx, IND_COLOR_CUSTOM);
  assert.deepEqual([liveCfg.indR, liveCfg.indG, liveCfg.indB], [12, 34, 56]);
  assert.equal(liveCfg.deepSleepMin, 0);
  assert.equal(liveCfg.perKeyOpaque, true);

  // BLED color 0 (Rainbow) must be rejected by firmware validation.
  await assert.rejects(
    () => fb.setCfg({ bledColor: 0 }, { persist: false }),
    (err) => err instanceof ProtoFbError && err.status === STATUS.ERR_INVALID_ARG
  );

  // Preset 0 must resolve to White (0xC8, 0xC8, 0xC8).
  const presetCfg = await fb.setCfg({ indColorIdx: 0 }, { persist: true });
  assert.equal(transport.eeWrites, cfgEeBefore + 1);
  assert.equal(presetCfg.indColorIdx, 0);
  assert.deepEqual([presetCfg.indR, presetCfg.indG, presetCfg.indB], [0xC8, 0xC8, 0xC8]);
});

test("0xFB Per-Key chunked write, live preview, CRC32 commit, read, and erase", async () => {
  const transport = new MockTransport({ seedDemoData: false });
  await transport.connect();
  const fb = new ProtoFbClient(transport);

  // Empty read returns null (ERR_EMPTY handled gracefully).
  assert.equal(await fb.perkeyReadLayer(2, 4), null);

  const rgb = new Uint8Array(300);
  rgb.set([255, 16, 32], 0);       // LED 0
  rgb.set([10, 200, 90], 99 * 3);  // LED 99

  const wres = await fb.perkeyWriteLayer(2, 4, PK_OPAQUE.OPAQUE, rgb, { livePreview: true });
  assert.equal(wres.previewActive, true);

  const hb = await fb.perkeyPreviewHeartbeat(2, 4, PK_OPAQUE.OPAQUE);
  assert.equal(hb.previewActive, true);

  // Bad CRC must fail without committing.
  const goodCrc = perkeyLayerCrc32(PK_OPAQUE.OPAQUE, rgb);
  await assert.rejects(
    () => fb.perkeyCommit(2, 4, { expectedCrc32: (goodCrc ^ 1) >>> 0 }),
    (err) => err instanceof ProtoFbError && err.status === STATUS.ERR_CRC_MISMATCH
  );

  const commit = await fb.perkeyCommit(2, 4, { layerFlags: PK_OPAQUE.OPAQUE, rgb300: rgb });
  assert.equal(commit.crc32, goodCrc);
  assert.equal(commit.validLayerMask, 1 << 4);
  assert.equal(transport.staging.previewActive, false);

  const linfo = await fb.perkeyGetLayerInfo(2, 4);
  assert.equal(linfo.valid, true);
  assert.equal(linfo.layerFlags, PK_OPAQUE.OPAQUE);
  assert.equal(linfo.crc32, goodCrc);

  const readBack = await fb.perkeyReadLayer(2, 4);
  assert.equal(readBack.layerFlags, PK_OPAQUE.OPAQUE);
  assert.deepEqual(Array.from(readBack.rgb), Array.from(rgb));

  // Erase entire profile 2 while active — PK_TOG must remain enabled.
  await fb.setCfg({ perKeyEnable: true, perKeyProfile: 2 }, { persist: false });
  const er = await fb.perkeyErase(2, PK_ERASE_ALL_LAYERS);
  assert.equal(er.validLayerMask, 0);
  assert.equal(await fb.perkeyReadLayer(2, 4), null);
  assert.equal((await fb.getCfg()).perKeyEnable, true);
});

test("VialRGB client enumerates 18 B98 effects (Direct + 17), sets mode safely, and blocks VIALRGB_EFFECT_OFF", async () => {
  const transport = new MockTransport({ seedDemoData: false });
  await transport.connect();
  const vial = new VialRgbClient(transport);

  const info = await vial.getInfo();
  assert.equal(info.version, 1);
  assert.equal(info.maxBrightness, 180);

  const supported = await vial.getSupported();
  assert.equal(supported.length, B98_VIALRGB_EFFECTS.length);
  assert.equal(supported.length, 18);
  assert.equal(supported.some((e) => e.id === 1 && e.name === "Direct"), true);
  assert.equal(supported.some((e) => e.id === VIALRGB_EFFECT_OFF), false);

  // Must refuse VIALRGB_EFFECT_OFF (0) to protect si2911 indicator callbacks.
  await assert.rejects(
    () => vial.setMode({ mode: VIALRGB_EFFECT_OFF, speed: 128, hue: 0, sat: 255, val: 135 }),
    RangeError
  );

  await vial.setMode({ mode: 40, speed: 160, hue: 85, sat: 200, val: 150 });
  const cur = await vial.getMode();
  assert.deepEqual(cur, { mode: 40, speed: 160, hue: 85, sat: 200, val: 150 });

  const before = transport.rgbEeWrites;
  await vial.save();
  assert.equal(transport.rgbEeWrites, before + 1);
});

test("Effect, BLED, and SLED control gating metadata covers all compiled modes accurately", () => {
  for (const fx of B98_VIALRGB_EFFECTS) {
    assert.ok(fx.id in VIALRGB_EFFECT_META, `Missing metadata for VialRGB mode #${fx.id}`);
  }
  const direct = getVialRgbEffectMeta(1);
  assert.equal(direct.isDirect, true);
  assert.equal(direct.usesColor, false);
  assert.equal(direct.usesSpeed, false);

  const solid = getVialRgbEffectMeta(2);
  assert.equal(solid.usesColor, true);
  assert.equal(solid.usesSpeed, false);

  const heatmap = getVialRgbEffectMeta(29);
  assert.equal(heatmap.usesColor, false);
  assert.equal(heatmap.usesSpeed, false);

  for (const rainbowId of [13, 14, 15, 16, 17, 18, 19, 20, 22]) {
    const m = getVialRgbEffectMeta(rainbowId);
    assert.equal(m.usesColor, false, `Rainbow mode #${rainbowId} must gate color`);
    assert.equal(m.usesSpeed, true, `Rainbow mode #${rainbowId} must allow speed`);
  }
  for (const coloredId of [6, 21, 24, 31, 32, 40]) {
    const m = getVialRgbEffectMeta(coloredId);
    assert.equal(m.usesColor, true, `Mode #${coloredId} must allow color`);
    assert.equal(m.usesSpeed, true, `Mode #${coloredId} must allow speed`);
  }

  // BLED (bled.c): 0 Flow (!color, speed), 1 Neon (!color, speed), 2 Breathing (both), 3 Solid (color, !speed)
  assert.equal(BLED_MODE_META.length, 4);
  assert.deepEqual(BLED_MODE_META.map((m) => [m.usesColor, m.usesSpeed]), [
    [false, true],
    [false, true],
    [true, true],
    [true, false],
  ]);

  // SLED (bled.c): 0 Flow (!color), 1 Cycle (both), 2 Neon (!color), 3 Breathing (both), 4 Solid (!speed)
  assert.equal(SLED_MODE_META.length, 5);
  assert.deepEqual(SLED_MODE_META.map((m) => [m.usesColor, m.usesSpeed]), [
    [false, true],
    [true, true],
    [false, true],
    [true, true],
    [true, false],
  ]);
});

test("fx_preview computes exact 100-key QMK matrix frames, layered composites, and frosted BLED/SLED bars", () => {
  assert.equal(FX_KEY_COUNT, 100);

  const mkState = (mode, overrides = {}) => ({
    info: { maxBrightness: 180 },
    cfg: {
      bledMode: 0,
      bledColor: 5,
      bledVal: 180,
      bledSpeed: 128,
      sledMode: 0,
      sledColor: 0,
      sledVal: 180,
      sledSpeed: 128,
      perKeyOpaque: false,
    },
    matrix: {
      mode,
      hue: 16,
      sat: 190,
      val: 135,
      speed: 128,
      flags: LED_FLAG_ALL,
      ...overrides,
    },
  });

  // Direct (#1) and Matrix Off must produce an all-zero 300-byte buffer.
  const directBuf = computeMatrixKeyFrame(mkState(1), 500);
  assert.equal(directBuf.length, FX_KEY_COUNT * 3);
  assert.equal(directBuf.every((b) => b === 0), true);

  const offBuf = computeMatrixKeyFrame(mkState(6, { flags: LED_FLAG_NONE }), 500);
  assert.equal(offBuf.every((b) => b === 0), true);

  // Every other compiled effect must produce vivid RGB across the 100 physical LEDs.
  for (const fx of B98_VIALRGB_EFFECTS) {
    if (fx.id === 1) continue;
    const buf = computeMatrixKeyFrame(mkState(fx.id), 650);
    assert.equal(buf.length, FX_KEY_COUNT * 3);
    const maxChannel = buf.reduce((m, b) => (b > m ? b : m), 0);
    assert.ok(maxChannel > 40, `Expected visible RGB output for mode #${fx.id} (${fx.name}), got max=${maxChannel}`);
  }

  // Dual Beacon (#21) keeps uniform full brightness across all 100 keys (pure hue plane, no dark V modulation).
  const beaconBuf = computeMatrixKeyFrame(mkState(21, { hue: 0, sat: 255, val: 180 }), 400);
  for (let i = 0; i < FX_KEY_COUNT; i++) {
    const peak = Math.max(beaconBuf[i * 3], beaconBuf[i * 3 + 1], beaconBuf[i * 3 + 2]);
    assert.ok(peak >= 240, `Dual Beacon LED ${i} should maintain full V, got peak=${peak}`);
  }

  // Solid Color (#2) at 75% brightness stays perceptually bright (V > 210 on dominant channel).
  const solidBuf = computeMatrixKeyFrame(mkState(2, { hue: 0, sat: 255, val: 135 }), 0);
  assert.ok(solidBuf[0] >= 210, `Expected bright perceptual red >= 210, got ${solidBuf[0]}`);
  assert.equal(solidBuf[1], 0);
  assert.equal(solidBuf[2], 0);

  // Composite sandwich: Transparent keeps matrix background, Opaque blanks unpainted keys.
  const st = mkState(2, { hue: 170, sat: 255, val: 180 }); // blue background
  const layerTrans = { mode: "transparent", flashValid: true, keys: { k_0_0: "#FF0000" } };
  const compTrans = computeCompositeKeyFrame(st, 0, { showMatrix: true, showPerKey: true, layerObj: layerTrans });
  assert.deepEqual(Array.from(compTrans.slice(0, 3)), [255, 0, 0]);
  assert.ok(compTrans[5] > 200, "Transparent overlay must preserve blue matrix background on unpainted key 1");

  const layerOpaque = { mode: "opaque", flashValid: true, keys: { k_0_0: "#00FF00" } };
  const compOpaque = computeCompositeKeyFrame(st, 0, { showMatrix: true, showPerKey: true, layerObj: layerOpaque });
  assert.deepEqual(Array.from(compOpaque.slice(0, 3)), [0, 255, 0]);
  assert.deepEqual(Array.from(compOpaque.slice(3, 6)), [0, 0, 0]);

  // Inherit follows global ext_cfg.perKeyOpaque.
  st.cfg.perKeyOpaque = true;
  const layerInherit = { mode: "inherit", flashValid: true, keys: { k_0_0: "#FFFFFF" } };
  const compInherit = computeCompositeKeyFrame(st, 0, { showMatrix: true, showPerKey: true, layerObj: layerInherit });
  assert.deepEqual(Array.from(compInherit.slice(3, 6)), [0, 0, 0]);

  // Frosted BLED (4 modes) & SLED (5 modes) bars produce valid CSS linear gradients.
  for (let bm = 0; bm < 4; bm++) {
    st.cfg.bledMode = bm;
    const bf = computeBledFrame(st, 350);
    assert.equal(bf.colors.length, 2);
    assert.equal(bf.lit, true);
    assert.ok(bf.gradient.startsWith("linear-gradient(90deg,"));
  }
  for (let sm = 0; sm < 5; sm++) {
    st.cfg.sledMode = sm;
    const sf = computeSledFrame(st, 350);
    assert.equal(sf.colors.length, 5);
    assert.equal(sf.lit, true);
    assert.ok(sf.gradient.startsWith("linear-gradient(90deg,"));
  }
  st.cfg.bledVal = 0;
  st.cfg.sledVal = 0;
  assert.equal(computeBledFrame(st, 0).lit, false);
  assert.equal(computeSledFrame(st, 0).lit, false);
});

test("Palettes and themes invariants hold", () => {
  assert.equal(BUILTIN_THEMES.length, 7);
  assert.equal(AUX_COLORS.length, 9);
  assert.equal(IND_PRESETS.length, 8);
  assert.equal(IND_PRESETS[0].name, "White");
  assert.equal(SKIRT_FINISH_PRESETS.length, 4);
  const hs = hexToQmkHs("#FF0000");
  assert.equal(hs.hue, 0);
  assert.equal(hs.sat, 255);
  assert.equal(qmkHsvToHex(0, 255, 255), "#FF0000");
  assert.equal(escapeHtml(`<img src="x" onerror='1'>&`), "&lt;img src=&quot;x&quot; onerror=&#39;1&#39;&gt;&amp;");
});

test("sanitizeCustomTheme upgrades v1/v2 payloads and strips XSS, SVG art, bad colors, and invalid key IDs", () => {
  const validIds = new Set(KEY_BY_ID.keys());
  const safeArt = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

  // External prototype v2 shape (chassis + defaults) mixed with hostile inputs.
  const sanitized = sanitizeCustomTheme({
    format: "b98pro-custom-theme-v2",
    name: "  <script>alert(1)</script>  ",
    mode: "dark",
    chassis: {
      case: "#232323",
      plate: "javascript:alert(1)",
      knobBg: "#111111",
      knobStroke: "#F8DDC4",
      sledBadge: "#D3AE9D",
      skirt: "#534D43",
      skirtOpacity: 0.05, // clamped to 0.2
    },
    defaults: {
      alpha: "#a3a6aa",
      mod: "#525458",
      accent: "#3A3E45",
      legend: "#F3F4F6",
      style: "pudding",
    },
    keyOverrides: {
      __proto__: { bg: "#FF0000" },
      k_99_99: { bg: "#FF0000" },
      k_0_0: {
        bg: "red;background:url(evil)",
        fg: "auto",
        style: "pudding",
        skirt: "#abcdef",
        skirtOpacity: 1.5, // clamped to 1.0
        label: "  EscCapLongName12345 ",
        art: "data:image/svg+xml;base64,PHN2Zy8+", // MUST be stripped
        noveltyDot: "#3B82F6",
      },
      k_0_16: {
        bg: "#ECEEF0",
        art: safeArt,
        noveltyDot: "#FF0000", // cleared when valid raster art is present
      },
    },
  }, validIds);

  assert.equal(sanitized.format, "b98pro-custom-theme-v2");
  assert.equal(sanitized.mode, "dark");
  assert.equal(sanitized.kb.case, "#232323");
  assert.equal(sanitized.kb.plate, "#161618"); // bad plate fell back to dark default
  assert.equal(sanitized.kb.alpha, "#A3A6AA");
  assert.equal(sanitized.kb.keyStyle, "pudding");
  assert.equal(sanitized.kb.skirt, "#534D43");
  assert.equal(sanitized.kb.skirtOpacity, 0.2);

  assert.equal(Object.hasOwn(sanitized.keyOverrides, "k_99_99"), false);
  assert.equal(sanitized.keyOverrides.k_0_0.bg, undefined);
  assert.equal(sanitized.keyOverrides.k_0_0.skirt, "#ABCDEF");
  assert.equal(sanitized.keyOverrides.k_0_0.skirtOpacity, 1);
  assert.equal(sanitized.keyOverrides.k_0_0.label, "EscCapLongNa");
  assert.equal(sanitized.keyOverrides.k_0_0.art, undefined);
  assert.equal(sanitized.keyOverrides.k_0_0.noveltyDot, "#3B82F6");

  assert.equal(sanitized.keyOverrides.k_0_16.art, safeArt);
  assert.equal(sanitized.keyOverrides.k_0_16.noveltyDot, undefined);

  // Studio v1 wrapper compatibility ({ format: "b98pro-theme-v1", theme: { kb: ... } })
  const v1 = sanitizeCustomTheme({
    format: "b98pro-theme-v1",
    theme: {
      name: "My V1 Set",
      mode: "light",
      kb: { case: "#FFFFFF", alpha: "#EEEEEE", mod: "#DDDDDD", accent: "#CCCCCC", detail: "#BBBBBB", legend: "#111111" },
    },
  }, validIds);
  assert.equal(v1.name, "My V1 Set");
  assert.equal(v1.kb.keyStyle, "solid");
  assert.deepEqual(v1.keyOverrides, {});
});

test("buildTwilightPreset, resolveKeycapAppearance, and safe chrome accent contrast hold", () => {
  const presets = buildCustomThemePresets(KB_KEYS);
  assert.equal(presets.length, 8);

  const twilight = buildTwilightPreset(KB_KEYS);
  assert.equal(twilight.kb.keyStyle, "pudding");
  assert.equal(twilight.kb.skirt, "#534D43");
  assert.equal(twilight.kb.skirtOpacity, 0.78);
  assert.equal(Object.keys(twilight.keyOverrides).length, 100);

  // All 100 keys inherit global pudding housing (zero duplicated per-key style bloat).
  for (const k of KB_KEYS) {
    assert.equal(twilight.keyOverrides[k.id].style, undefined);
  }
  assert.equal(twilight.keyOverrides.k_0_16.noveltyDot, "#3B82F6");
  assert.equal(twilight.keyOverrides.k_0_17.noveltyDot, "#E59A3C");
  assert.equal(twilight.keyOverrides.k_3_14.noveltyDot, "#EC6E9F");

  // Dark chrome accent must NOT use raw dark keycap accent #3A3E45 on dark card #1a1a1d.
  const list = buildThemeList(twilight);
  assert.equal(list.length, 8);
  const customBuilt = list[7];
  assert.ok(
    contrastRatio(customBuilt.chrome.accent, customBuilt.chrome.card) >= 3.0,
    `Expected readable chrome accent contrast >= 3.0, got ${customBuilt.chrome.accent} on ${customBuilt.chrome.card}`
  );
  assert.equal(customBuilt.chrome.accent, "#D3AE9D");

  // 3-level resolution: global pudding skirt vs per-key skirt override.
  const escKey = KEY_BY_ID.get("k_0_0");
  const baseCap = resolveKeycapAppearance(escKey, customBuilt);
  assert.equal(baseCap.style, "pudding");
  assert.equal(baseCap.skirt, "#534D43");
  assert.equal(baseCap.skirtOpacity, 0.78);
  assert.equal(baseCap.skirtRgba, "rgba(83,77,67,0.78)");
  assert.equal(baseCap.hasCustomSkirt, false);

  twilight.keyOverrides.k_0_0.skirt = "#DCE8F4";
  twilight.keyOverrides.k_0_0.skirtOpacity = 0.3;
  const customSkirtCap = resolveKeycapAppearance(escKey, buildThemeList(twilight)[7]);
  assert.equal(customSkirtCap.skirt, "#DCE8F4");
  assert.equal(customSkirtCap.skirtOpacity, 0.3);
  assert.equal(customSkirtCap.skirtRgba, "rgba(220,232,244,0.30)");
  assert.equal(customSkirtCap.hasCustomSkirt, true);
});
