import { keycodeDisplayLabel } from "../data/firmware_defs.js";
import { BOARD_HEIGHT_U, BOARD_WIDTH_U, KB_KEYS } from "../data/geometry.js";
import {
  contrastRatio,
  escapeHtml,
  hexToRgba,
  readableInk,
  resolveKeycapAppearance,
} from "../data/themes.js";
import {
  getActiveLayerObj,
  getActiveTheme,
} from "../state/store.js";
import { computeBledFrame, computeSledFrame } from "./fx_preview.js";
import { ICONS, catKnobSvg } from "./icons.js";

function buildKeyInnerMarkup({ style, displayLabel, art, noveltyDot, ledColor, reserveLedBar, dimPlate }) {
  const safeLabel = escapeHtml(displayLabel);
  const noveltyHtml = (!dimPlate && noveltyDot)
    ? `<span class="kb-novelty-dot" style="background:${noveltyDot};"></span>`
    : "";
  const faceHtml = (!dimPlate && art)
    ? `<img class="kb-cap-art" src="${art}" alt="${safeLabel}" draggable="false" />`
    : `<span class="kb-key-label">${safeLabel}</span>${noveltyHtml}`;
  const ledBar = (ledColor || reserveLedBar)
    ? `<span class="kb-key-led-bar" style="background:var(--cap-led);"></span>`
    : "";

  if (!dimPlate && style === "pudding") {
    return `<div class="kb-cap-top">${faceHtml}</div>${ledBar}`;
  }
  return `${faceHtml}${ledBar}`;
}

export function getKeyVisualStyle(key, layerObj, theme, dimPlate) {
  const painted = layerObj.keys[key.id] || null;
  if (dimPlate) {
    return {
      bg: painted ? "#26262a" : "#1f1f22",
      bgAlpha: painted ? "#26262a" : "#1f1f22",
      ink: painted ? "#f4f4f6" : "#8b8b93",
      style: "solid",
      skirtRgba: "rgba(31,31,34,1.00)",
      label: key.label,
      art: null,
      noveltyDot: null,
      led: painted,
    };
  }
  const cap = resolveKeycapAppearance(key, theme);
  return {
    bg: cap.bg,
    bgAlpha: hexToRgba(cap.bg, 0.72),
    ink: cap.fg,
    style: cap.style,
    skirtRgba: cap.skirtRgba,
    label: cap.label,
    art: cap.art,
    noveltyDot: cap.noveltyDot,
    led: painted,
  };
}

/**
 * Targeted single-key DOM update for lag-free drag painting in Per-Key RGB.
 * Mutates only LED custom properties and the LED bar so pudding skirts,
 * translucent housings, and artisan artwork inside .kb-cap-top stay intact.
 */
export function patchKeyElement(el, key, layerObj, theme, dimPlate) {
  if (!el) return;
  const vis = getKeyVisualStyle(key, layerObj, theme, dimPlate);
  const ledColor = vis.led;

  el.classList.toggle("has-led", Boolean(ledColor));
  if (ledColor) {
    el.style.setProperty("--cap-led", ledColor);
    el.style.setProperty("--cap-led-glow", hexToRgba(ledColor, dimPlate ? 0.28 : 0.42));
  } else {
    el.style.removeProperty("--cap-led");
    el.style.removeProperty("--cap-led-glow");
  }
  el.title = `[${key.row},${key.col}] ${vis.label}${ledColor ? " · " + ledColor : ""}`;

  let bar = el.querySelector(":scope > .kb-key-led-bar");
  if (ledColor) {
    if (!bar) {
      bar = document.createElement("span");
      bar.className = "kb-key-led-bar";
      bar.style.background = "var(--cap-led)";
      el.appendChild(bar);
    }
  } else if (bar) {
    bar.remove();
  }
}

/**
 * Targeted single-key DOM update for lag-free drag painting and inspector edits
 * in Keycap Theme Studio (preserves DOM node identity and pointer drag state).
 */
export function patchThemeKeyElement(el, key, theme, isSelected = false) {
  if (!el) return;
  const cap = resolveKeycapAppearance(key, theme);

  el.classList.remove("style-solid", "style-pudding", "style-translucent");
  el.classList.add(`style-${cap.style}`);
  el.classList.toggle("is-selected", Boolean(isSelected));
  el.dataset.keyStyle = cap.style;
  el.dataset.keyMeta = `[${key.row},${key.col}] ${cap.label}`;

  el.style.setProperty("--cap-bg", cap.bg);
  el.style.setProperty("--cap-bg-alpha", hexToRgba(cap.bg, 0.72));
  el.style.setProperty("--cap-fg", cap.fg);
  el.style.setProperty("--cap-skirt-rgba", cap.skirtRgba);
  el.title = `[${key.row},${key.col}] ${cap.label} · ${cap.bg} (${cap.style})`;

  el.innerHTML = buildKeyInnerMarkup({
    style: cap.style,
    displayLabel: cap.label,
    art: cap.art,
    noveltyDot: cap.noveltyDot,
    ledColor: null,
    reserveLedBar: false,
    dimPlate: false,
  });
}

function resolveKeymapLabel(state, layerIdx, key) {
  const layer = state.keymap?.[layerIdx];
  if (!layer) return key.label;
  const code = layer.keys[key.id];
  if (!code || code === "KC_TRNS") {
    if (layerIdx === 0) return key.label;
    return "▽";
  }
  return keycodeDisplayLabel(code);
}

export function renderKeyboardMarkup(
  state,
  {
    interactive = false,
    dimPlate = false,
    showLed = true,
    mode = "overview",
    labelSource = null,
    keymapLayer = null,
  } = {}
) {
  const layerObj = getActiveLayerObj(state);
  const isKeymap = mode === "keymap";
  const isThemeStudio = mode === "theme";
  const isEffects = mode === "effects";
  const isOverview = mode === "overview";
  const isLiveAnimated = isOverview || isEffects;

  // Layered responsibility: Keymap, Per-Key, Effects & Overview show active keymap bindings;
  // Theme Studio shows physical printed cap legends and custom artwork.
  const effectiveLabelSource = labelSource || (isThemeStudio ? "physical" : "keymap");
  const effectiveKmLayer = keymapLayer !== null
    ? keymapLayer
    : isKeymap
      ? state.kmLayer
      : mode === "perkey"
        ? state.activeLayer
        : (state.telemetry?.activeLayer ?? 0);
  const kmLayerObj = state.keymap[Math.max(0, Math.min(state.keymap.length - 1, effectiveKmLayer))] || state.keymap[0];

  const toPctX = (u) => ((u / BOARD_WIDTH_U) * 100).toFixed(4) + "%";
  const toPctY = (r) => ((r / BOARD_HEIGHT_U) * 100).toFixed(4) + "%";
  const pad = 0.09;
  const th = getActiveTheme(state);
  const caseInk = dimPlate
    ? "#a1a1a6"
    : (contrastRatio(th.kb.case, th.kb.legend) >= 4.5 ? th.kb.legend : readableInk(th.kb.case));
  const plateBg = dimPlate ? "#101012" : (th.kb.plate || "rgba(24,20,24,0.16)");

  const keysHtml = KB_KEYS.map((k) => {
    const vis = getKeyVisualStyle(k, layerObj, th, dimPlate);
    const ledColor = (!isKeymap && !isThemeStudio && !isEffects && showLed) ? vis.led : null;
    const selectedZone = !isKeymap && !isThemeStudio && !isEffects && interactive && state.pkSelectedZone && k.zone === state.pkSelectedZone;
    const tsSelected = isThemeStudio && state.tsSelectedKeyId === k.id;
    const kmCode = kmLayerObj.keys[k.id] || "KC_TRNS";
    const kmSelected = isKeymap && state.kmSelectedTarget === k.id;
    const kmTrns = (isKeymap || (effectiveLabelSource === "keymap" && effectiveKmLayer > 0)) && kmCode === "KC_TRNS";

    const displayLabel = effectiveLabelSource === "keymap"
      ? (isKeymap ? keycodeDisplayLabel(kmCode) : resolveKeymapLabel(state, effectiveKmLayer, k))
      : vis.label;

    // Suppress artisan/novelty artwork whenever keymap bindings or dimmed plate take precedence.
    const effectiveArt = (effectiveLabelSource === "keymap" || dimPlate) ? null : vis.art;
    const effectiveDot = (effectiveLabelSource === "keymap" || dimPlate) ? null : vis.noveltyDot;
    const effectiveStyle = dimPlate ? "solid" : vis.style;

    const left = toPctX(k.x + pad / 2);
    const top = toPctY(k.y + pad / 2);
    const width = toPctX(k.w - pad);
    const height = toPctY(k.h - pad);

    const ledVars = ledColor
      ? `--cap-led:${ledColor};--cap-led-glow:${hexToRgba(ledColor, dimPlate ? 0.28 : 0.42)};`
      : "";
    const styleVars = [
      `left:${left}`,
      `top:${top}`,
      `width:${width}`,
      `height:${height}`,
      `--cap-bg:${vis.bg}`,
      `--cap-bg-alpha:${vis.bgAlpha}`,
      `--cap-fg:${vis.ink}`,
      `--cap-skirt-rgba:${vis.skirtRgba}`,
    ].join(";") + ";" + ledVars;

    const titleText = isKeymap
      ? `[${k.row},${k.col}] ${k.label} -> ${kmCode}`
      : isThemeStudio
        ? `[${k.row},${k.col}] ${vis.label} · ${vis.bg} (${vis.style})`
        : isEffects
          ? `[${k.row},${k.col}] ${displayLabel} · LED(${k.lx},${k.ly})`
          : `[${k.row},${k.col}] ${displayLabel}${ledColor ? " · " + ledColor : ""}`;

    const innerHtml = buildKeyInnerMarkup({
      style: effectiveStyle,
      displayLabel,
      art: effectiveArt,
      noveltyDot: effectiveDot,
      ledColor,
      reserveLedBar: isLiveAnimated,
      dimPlate,
    });

    return `
      <div
        class="kb-key style-${effectiveStyle} ${ledColor ? "has-led" : ""} ${selectedZone || tsSelected ? "is-selected" : ""} ${kmSelected ? "is-km-selected" : ""} ${kmTrns ? "is-km-trns" : ""}"
        data-key-id="${k.id}"
        data-key-idx="${k.idx}"
        data-key-style="${effectiveStyle}"
        data-key-meta="${escapeHtml(`[${k.row},${k.col}] ${displayLabel}`)}"
        style="${styleVars}"
        title="${escapeHtml(titleText)}"
      >
        ${innerHtml}
      </div>
    `;
  }).join("");

  const encSelected = isKeymap && String(state.kmSelectedTarget).startsWith("enc_");
  const enc = kmLayerObj.encoder;
  const orbitPopover = (isKeymap && state.kmOrbitOpen) ? `
    <div class="knob-orbit-pop" id="knobOrbitPop" role="dialog" aria-label="Encoder action selector">
      <button class="knob-bubble is-side ${state.kmSelectedTarget === "enc_ccw" ? "active" : ""}" data-enc-action="enc_ccw" type="button" title="Rotate counter-clockwise (CCW)">
        <span class="knob-bubble-top">${ICONS.ccw}<span>CCW</span></span>
        <span class="knob-bubble-code">${escapeHtml(keycodeDisplayLabel(enc.ccw))}</span>
      </button>
      <button class="knob-bubble is-center ${state.kmSelectedTarget === "enc_push" ? "active" : ""}" data-enc-action="enc_push" type="button" title="Encoder push [3,18]">
        <span class="knob-bubble-top">${ICONS.push}<span>Push</span></span>
        <span class="knob-bubble-code">${escapeHtml(keycodeDisplayLabel(enc.push))}</span>
      </button>
      <button class="knob-bubble is-side ${state.kmSelectedTarget === "enc_cw" ? "active" : ""}" data-enc-action="enc_cw" type="button" title="Rotate clockwise (CW)">
        <span class="knob-bubble-top">${ICONS.cw}<span>CW</span></span>
        <span class="knob-bubble-code">${escapeHtml(keycodeDisplayLabel(enc.cw))}</span>
      </button>
    </div>
  ` : "";

  const knobHtml = `
    <div
      class="knob-orbit-anchor"
      style="left:${toPctX(19.52)};top:${toPctY(0.02)};width:${toPctX(0.96)};height:${toPctY(0.96)};"
    >
      ${orbitPopover}
      <div
        class="kb-knob ${encSelected ? "is-km-selected" : ""}"
        data-knob="1"
        data-key-meta="[3,18] Encoder Push (Cat Knob v2)"
        style="left:0;top:0;width:100%;height:100%;"
        title="${isKeymap ? "Click to choose CCW / Push / CW encoder action" : "Matrix [3,18] Encoder Push · Cat Knob v2"}"
      >${catKnobSvg(24)}</div>
    </div>
  `;

  const sledFrame = computeSledFrame(state, 0);
  const auxHint = mode === "perkey" ? " (ext_cfg · not per-key in 0xFB v1)" : " (ext_cfg)";
  const sledStyle = `background:${sledFrame.gradient};box-shadow:${sledFrame.lit ? `0 0 8px ${sledFrame.glow}, inset 0 1px 1px rgba(255,255,255,0.34)` : "inset 0 1px 2px rgba(0,0,0,0.45)"};`;
  const sledHtml = `
    <div
      class="kb-sled-slot"
      data-sled-slot="1"
      data-key-meta="SLED · Cat badge (${th.kb.detail}, 5 LED frosted)${auxHint}"
      style="left:${toPctX(15.29)};top:${toPctY(4.56)};width:${toPctX(0.92)};height:${toPctY(0.88)};"
      title="SLED · 5-LED Frosted Cat Strip${auxHint}"
    >
      <span class="kb-sled-cat">${catKnobSvg(16)}</span>
      <span class="kb-sled-bar" data-sled-bar="1" style="${sledStyle}"></span>
    </div>
  `;

  const bledFrame = computeBledFrame(state, 0);
  const bledStyle = `background:${bledFrame.gradient};box-shadow:${bledFrame.lit ? `0 0 8px ${bledFrame.glow}, inset 0 1px 1px rgba(255,255,255,0.34)` : "inset 0 1px 2px rgba(0,0,0,0.45)"};`;
  const capsLit = Boolean(state.telemetry?.locks?.caps);
  const bledRow = `
    <div class="kb-bled-row">
      <div class="kb-bled-housing" style="color:${caseInk};" title="BLED Type-C 2-LED frosted strip${auxHint}">
        <span class="mono">BLED · Type-C${mode === "perkey" ? " · ext_cfg" : ""}</span>
        <span class="kb-bled-bar" data-bled-bar="1" style="${bledStyle}" title="BLED frosted diffuser (2 LED)${auxHint}"></span>
      </div>
      <span class="mono" style="font-size:clamp(9px,1cqi,11px);color:${caseInk};opacity:${isKeymap && state.kmOrbitOpen ? 0 : 0.78};transition:opacity 120ms var(--ease);white-space:nowrap;">
        YUNZII B98 PRO · 6x19 · 100 keys + [3,18]
      </span>
    </div>
  `;

  return `
    <div class="kb-stage">
      <div class="kb-frame ${dimPlate ? "dim-plate" : ""}" id="kbFrameEl">
        ${bledRow}
        <div class="kb-plate-well" style="--kb-plate-bg:${plateBg};">
          <span class="kb-caps-dot ${capsLit ? "is-lit" : ""}" title="Caps Lock LED (pin B10)"></span>
          <div class="kb-plate">
            ${keysHtml}
            ${knobHtml}
            ${sledHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}
