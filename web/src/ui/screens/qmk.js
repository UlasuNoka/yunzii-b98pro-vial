import { bindOfflineBanner, renderOfflineBanner } from "../chrome.js";

export function renderQmkSettings(state) {
  const groups = [
    {
      title: "Tap-Hold & Tapping Term",
      sub: "Mod-Tap, Layer-Tap, and Tap Dance hold detection (QMK_SETTINGS = yes)",
      rows: [
        { k: "Tapping term", v: "200 ms (QMK default)" },
        { k: "Permissive hold", v: "Configurable via Vial" },
        { k: "Quick tap term", v: "Configurable via Vial" },
      ],
    },
    {
      title: "Caps Word & Combos",
      sub: "Automatic word capitalization and chord detection window",
      rows: [
        { k: "Caps Word", v: "Compiled (CAPS_WORD_ENABLE)" },
        { k: "Combos", v: "Compiled (COMBO_ENABLE)" },
        { k: "Live status", v: "Read in Overview via 0xFB data[16]" },
      ],
    },
    {
      title: "One-Shot & Matrix",
      sub: "Sticky modifiers, NKRO boot default, and wear-leveling",
      rows: [
        { k: "NKRO boot default", v: "Enabled (keyboard.json)" },
        { k: "Logical EEPROM", v: "4,096 B (16,384 B backing)" },
        { k: "Wear-leveling block", v: "ZB25VQ80 Block 0 (64 KB)" },
      ],
    },
  ];

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">QMK Settings</h1>
        <p class="page-desc">Phase 4 read-only preview of compiled QMK runtime settings (live editing uses Vial protocol 0xFE)</p>
      </div>
      <span class="quiet-tag mono">Phase 4 preview · Read-only</span>
    </div>

    ${renderOfflineBanner(state)}

    <section class="split-2">
      ${groups.map((g) => `
        <div class="card stack-12">
          <div class="card-head" style="margin-bottom:0">
            <div>
              <h2 class="card-title">${g.title}</h2>
              <div class="card-sub">${g.sub}</div>
            </div>
            <span class="quiet-tag mono">Phase 4</span>
          </div>
          <div class="meta-table" style="margin-top:0;">
            ${g.rows.map((r) => `<div class="meta-row"><span class="meta-key">${r.k}</span><span class="meta-val">${r.v}</span></div>`).join("")}
          </div>
        </div>
      `).join("")}
    </section>
  `;
}

export function bindQmkSettings(app) {
  bindOfflineBanner(app);
}
