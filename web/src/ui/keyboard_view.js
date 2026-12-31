import { keycodeDisplayLabel } from "../data/firmware_defs.js";
import { BOARD_HEIGHT_U, BOARD_WIDTH_U, KB_KEYS } from "../data/geometry.js";
import { contrastRatio, readableInk } from "../data/themes.js";
import {
  getActiveLayerObj,
  getActiveTheme,
  getLiveBledColors,
  getLiveSledColors,
} from "../state/store.js";
import { ICONS, catKnobSvg } from "./icons.js";

export function getKeyVisualStyle(key, layerObj, theme, dimPlate) {
  const painted = layerObj.keys[key.id] || null;
  const baseColor =
    key.role === "accent" ? theme.kb.accent :
    key.role === "detail" ? (theme.kb.arrow || theme.kb.accent) :
    key.role === "mod"    ? theme.kb.mod : theme.kb.alpha;

  if (dimPlate) {
    return {
      bg: painted ? "#26262a" : "#1f1f22",
      ink: painted ? "#f4f4f6" : "#8b8b93",
      led: painted,
    };
  }
  const ink = contrastRatio(baseColor, theme.kb.legend) >= 4.5
    ? theme.kb.legend
    : readableInk(baseColor);
  return { bg: baseColor, ink, led: painted };
}

/**
 * Targeted single-key DOM update for lag-free drag painting in Per-Key RGB
 * (avoids rebuilding the 100-key DOM grid during mousemove).
 */
export function patchKeyElement(el, key, layerObj, theme, dimPlate) {
  if (!el) return;
  const vis = getKeyVisualStyle(key, layerObj, theme, dimPlate);
  const ledColor = vis.led;

  el.classList.toggle("has-led", Boolean(ledColor));
  el.style.color = vis.ink;
  el.style.background = (dimPlate && ledColor)
    ? `linear-gradient(180deg, #27272b 35%, ${ledColor}44 100%)`
    : vis.bg;
  el.title = `[${key.row},${key.col}] ${key.label}${ledColor ? " · " + ledColor : ""}`;

  let bar = el.querySelector(".kb-key-led-bar");
  if (ledColor) {
    if (!bar) {
      bar = document.createElement("span");
      bar.className = "kb-key-led-bar";
      el.appendChild(bar);
    }
    bar.style.background = ledColor;
  } else if (bar) {
    bar.remove();
  }
}

export function renderKeyboardMarkup(state, { interactive = false, dimPlate = false, showLed = true, mode = "overview" }) {
  const layerObj = getActiveLayerObj(state);
  const kmLayerObj = state.keymap[state.kmLayer];
  const isKeymap = mode === "keymap";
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
    const ledColor = (!isKeymap && showLed) ? vis.led : null;
    const selectedZone = !isKeymap && interactive && state.pkSelectedZone && k.zone === state.pkSelectedZone;
    const kmCode = isKeymap ? (kmLayerObj.keys[k.id] || "KC_TRNS") : null;
    const kmSelected = isKeymap && state.kmSelectedTarget === k.id;
    const kmTrns = isKeymap && kmCode === "KC_TRNS";
    const displayLabel = isKeymap ? keycodeDisplayLabel(kmCode) : k.label;
    const left = toPctX(k.x + pad / 2);
    const top = toPctY(k.y + pad / 2);
    const width = toPctX(k.w - pad);
    const height = toPctY(k.h - pad);

    const ledBar = ledColor
      ? `<span class="kb-key-led-bar" style="background:${ledColor};"></span>`
      : "";
    const styleBg = (dimPlate && ledColor)
      ? `background: linear-gradient(180deg, #27272b 35%, ${ledColor}44 100%);`
      : `background: ${vis.bg};`;

    const titleText = isKeymap
      ? `[${k.row},${k.col}] ${k.label} -> ${kmCode}`
      : `[${k.row},${k.col}] ${k.label}${ledColor ? " · " + ledColor : ""}`;

    return `
      <div
        class="kb-key ${ledColor ? "has-led" : ""} ${selectedZone ? "is-selected" : ""} ${kmSelected ? "is-km-selected" : ""} ${kmTrns ? "is-km-trns" : ""}"
        data-key-id="${k.id}"
        data-key-idx="${k.idx}"
        data-key-meta="[${k.row},${k.col}] ${k.label}"
        style="left:${left};top:${top};width:${width};height:${height};${styleBg}color:${vis.ink};"
        title="${titleText}"
      >
        <span class="kb-key-label">${displayLabel}</span>
        ${ledBar}
      </div>
    `;
  }).join("");

  const encSelected = isKeymap && String(state.kmSelectedTarget).startsWith("enc_");
  const enc = kmLayerObj.encoder;
  const orbitPopover = (isKeymap && state.kmOrbitOpen) ? `
    <div class="knob-orbit-pop" id="knobOrbitPop" role="dialog" aria-label="Encoder action selector">
      <button class="knob-bubble is-side ${state.kmSelectedTarget === "enc_ccw" ? "active" : ""}" data-enc-action="enc_ccw" type="button" title="Rotate counter-clockwise (CCW)">
        <span class="knob-bubble-top">${ICONS.ccw}<span>CCW</span></span>
        <span class="knob-bubble-code">${keycodeDisplayLabel(enc.ccw)}</span>
      </button>
      <button class="knob-bubble is-center ${state.kmSelectedTarget === "enc_push" ? "active" : ""}" data-enc-action="enc_push" type="button" title="Encoder push [3,18]">
        <span class="knob-bubble-top">${ICONS.push}<span>Push</span></span>
        <span class="knob-bubble-code">${keycodeDisplayLabel(enc.push)}</span>
      </button>
      <button class="knob-bubble is-side ${state.kmSelectedTarget === "enc_cw" ? "active" : ""}" data-enc-action="enc_cw" type="button" title="Rotate clockwise (CW)">
        <span class="knob-bubble-top">${ICONS.cw}<span>CW</span></span>
        <span class="knob-bubble-code">${keycodeDisplayLabel(enc.cw)}</span>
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

  const sledColors = getLiveSledColors(state);
  const auxHint = mode === "perkey" ? " (ext_cfg preview · not per-key in 0xFB v1)" : " (ext_cfg)";
  const sledHtml = `
    <div
      class="kb-sled-slot"
      data-sled-slot="1"
      data-key-meta="SLED · Cat badge (${th.kb.detail}, 5 LED)${auxHint}"
      style="left:${toPctX(15.29)};top:${toPctY(4.56)};width:${toPctX(0.92)};height:${toPctY(0.88)};"
      title="SLED · 5-LED Cat Badge ${th.kb.detail}${auxHint}"
    >
      <span class="kb-sled-cat">${catKnobSvg(16)}</span>
      <div class="kb-sled-dots">
        ${sledColors.map((hex, i) => `<span class="kb-sled-dot" data-sled-idx="${i}" style="background:${hex};"></span>`).join("")}
      </div>
    </div>
  `;

  const bledColors = getLiveBledColors(state);
  const capsLit = Boolean(state.telemetry?.locks?.caps);
  const bledRow = `
    <div class="kb-bled-row">
      <div class="kb-bled-housing" style="color:${caseInk};" title="BLED Type-C 2 LED${auxHint}">
        <span class="mono">BLED · Type-C (2 LED)${mode === "perkey" ? " · ext_cfg" : ""}</span>
        <span class="kb-led-pill" data-bled-idx="0" style="background:${bledColors[0]}" title="BLED 0${auxHint}"></span>
        <span class="kb-led-pill" data-bled-idx="1" style="background:${bledColors[1]}" title="BLED 1${auxHint}"></span>
      </div>
      <span class="mono" style="font-size:clamp(9px,1cqi,11px);color:${caseInk};opacity:${isKeymap && state.kmOrbitOpen ? 0 : 0.78};transition:opacity 120ms var(--ease);white-space:nowrap;">
        YUNZII B98 PRO · 6x19 · 100 keys + [3,18]
      </span>
    </div>
  `;

  return `
    <div class="kb-stage">
      <div class="kb-frame ${dimPlate ? "dim-plate" : ""}" id="kbFrameEl">
        <span class="kb-caps-dot ${capsLit ? "is-lit" : ""}" title="Caps Lock indicator (pin B10)"></span>
        ${bledRow}
        <div class="kb-plate-well" style="--kb-plate-bg:${plateBg};">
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
