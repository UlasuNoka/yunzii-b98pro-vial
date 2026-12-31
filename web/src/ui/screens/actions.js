import { HW_SPEC } from "../../data/firmware_defs.js";
import { bindOfflineBanner, renderOfflineBanner } from "../chrome.js";

export function renderActions(state) {
  const s = HW_SPEC.vialSlots;
  const tabs = [
    { id: "macros", label: "Macros", cap: `${s.macros} slots`, desc: "Sequential keystroke and text macros stored in dynamic Vial EEPROM (DYNAMIC_KEYMAP_MACRO_COUNT)." },
    { id: "combos", label: "Combos", cap: `${s.combos} slots`, desc: "Simultaneous 2–4 key chords triggering any keycode or action (VIAL_COMBO_ENTRIES)." },
    { id: "tapdance", label: "Tap Dance", cap: `${s.tapDance} slots`, desc: "Distinct Tap / Hold / Double-Tap / Tap-Hold bindings per slot (VIAL_TAP_DANCE_ENTRIES)." },
    { id: "overrides", label: "Key Overrides", cap: `${s.keyOverrides} slots`, desc: "Modifier-conditional remapping (VIAL_KEY_OVERRIDE_ENTRIES)." },
    { id: "altrepeat", label: "Alt Repeat", cap: `${s.altRepeat} slots`, desc: "Context-aware alternate repeat key entries (VIAL_ALT_REPEAT_KEY_ENTRIES)." },
  ];
  const active = tabs.find((x) => x.id === state.actionsTab) || tabs[0];

  const rowsByTab = {
    macros: [
      { id: "M0..M31", summary: `${s.macros} dynamic macro slots configured in firmware`, meta: "Vial protocol (Phase 4)" },
    ],
    combos: [
      { id: "Combo 0..15", summary: `${s.combos} combo slots configured in firmware`, meta: "Vial protocol (Phase 4)" },
    ],
    tapdance: [
      { id: "TD(0..15)", summary: `${s.tapDance} tap-dance slots configured in firmware`, meta: "Vial protocol (Phase 4)" },
    ],
    overrides: [
      { id: "KO 0..15", summary: `${s.keyOverrides} key-override slots configured in firmware`, meta: "Vial protocol (Phase 4)" },
    ],
    altrepeat: [
      { id: "AR 0..15", summary: `${s.altRepeat} alternate-repeat entries configured in firmware`, meta: "Vial protocol (Phase 4)" },
    ],
  };

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">Actions</h1>
        <p class="page-desc">Phase 4 read-only preview of compiled Vial EEPROM capacities (no device writes in 3.3B)</p>
      </div>
      <span class="quiet-tag mono">Phase 4 preview · Read-only</span>
    </div>

    ${renderOfflineBanner(state)}

    <section class="card stack-16">
      <div class="field-row" style="flex-wrap:wrap;gap:10px;">
        <div class="seg">
          ${tabs.map((tb) => `
            <button class="seg-btn ${state.actionsTab === tb.id ? "active" : ""}" data-actions-tab="${tb.id}" type="button">${tb.label}</button>
          `).join("")}
        </div>
        <span class="quiet-tag mono">Firmware capacity: ${active.cap}</span>
      </div>

      <p class="text-secondary" style="margin:0;">${active.desc}</p>

      <div class="skeleton-list">
        ${rowsByTab[active.id].map((row) => `
          <div class="skeleton-row">
            <div class="row-12" style="gap:10px;">
              <span class="keycap">${row.id}</span>
              <span>${row.summary}</span>
            </div>
            <span class="text-muted mono">${row.meta}</span>
          </div>
        `).join("")}
      </div>

      <div class="text-muted" style="border-top:1px solid var(--hairline);padding-top:10px;">
        Read-only reference — live Macros, Combos, Tap Dance, Key Overrides, and Alt Repeat editing currently stays on <span class="mono">vial.rocks</span> until Phase 4 adds Vial protocol (0xFE) support.
      </div>
    </section>
  `;
}

export function bindActions(app) {
  bindOfflineBanner(app);
  document.querySelectorAll("[data-actions-tab]").forEach((b) => {
    b.onclick = () => {
      app.state.actionsTab = b.dataset.actionsTab;
      app.renderPage();
    };
  });
}
