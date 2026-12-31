import { IND_MODE_NAMES } from "../data/firmware_defs.js";
import { escapeHtml } from "../data/themes.js";
import {
  getActiveTheme,
  getAllThemes,
  isConnected,
} from "../state/store.js";
import { ICONS, catKnobSvg } from "./icons.js";

let toastTimer = null;

export function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

export function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 400);
  showToast(`Exported ${filename}`);
}

export function triggerJsonImport(onLoad) {
  const inp = document.getElementById("jsonImportInput");
  inp.value = "";
  inp.onchange = () => {
    const file = inp.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onLoad(JSON.parse(String(reader.result)));
      } catch {
        showToast("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  };
  inp.click();
}

export function renderOfflineBanner(state) {
  if (isConnected(state)) return "";
  return `
    <div class="offline-banner" role="status">
      <span><strong>Disconnected (USB required)</strong> — Set rear mode switch to USB and click <strong>Connect USB</strong>, or use <strong>Demo mode</strong> to explore offline.</span>
      <div class="row-8">
        <button class="btn btn-sm btn-primary" data-banner-connect="1" type="button">Connect USB</button>
        <button class="btn btn-sm" data-banner-demo="1" type="button">Demo mode</button>
      </div>
    </div>
  `;
}

export function bindOfflineBanner(app) {
  const cBtn = document.querySelector("[data-banner-connect]");
  if (cBtn) cBtn.onclick = () => app.connectWebHid();
  const dBtn = document.querySelector("[data-banner-demo]");
  if (dBtn) dBtn.onclick = () => app.toggleDemoMode();
}

export function renderChrome(app) {
  const { state } = app;
  const activeTh = getActiveTheme(state);
  const catFill = activeTh.kb.catFill || activeTh.kb.case;

  document.getElementById("brandMark").innerHTML = catKnobSvg(34, catFill);
  document.getElementById("searchIconSlot").innerHTML = ICONS.search;
  document.getElementById("cmdSearchIcon").innerHTML = ICONS.search;
  document.getElementById("mobileMenuBtn").innerHTML = ICONS.menu;

  const brandSub = document.getElementById("brandSub");
  if (state.connMode === "webhid") {
    brandSub.textContent = `0xFB v${state.info?.protoVer ?? 1} · WebHID`;
  } else if (state.connMode === "mock") {
    brandSub.textContent = `0xFB v${state.info?.protoVer ?? 1} · Demo`;
  } else {
    brandSub.textContent = "0xFB v1 · Disconnected";
  }

  const navItems = [
    { id: "overview", section: "device", icon: "overview", label: "Overview" },
    { id: "perkey", section: "device", icon: "perkey", label: "Per-Key RGB", meta: `P${state.activeProfile}·L${state.activeLayer}` },
    { id: "effects", section: "device", icon: "effects", label: "Effects & LED", meta: `${state.matrix.val}` },
    { id: "indicators", section: "device", icon: "indicators", label: "Indicators & Sleep", meta: IND_MODE_NAMES[state.cfg.indMode] === "Always" ? "All" : IND_MODE_NAMES[state.cfg.indMode] === "Fn only" ? "Fn" : "Off" },
    { id: "keymap", section: "mapping", icon: "keymap", label: "Keymap", meta: `L${state.kmLayer}` },
    { id: "actions", section: "mapping", icon: "actions", label: "Actions", meta: "P4" },
    { id: "qmk", section: "mapping", icon: "qmk", label: "QMK Settings", meta: "P4" },
  ];

  const nav = document.getElementById("sidebarNav");
  const renderNavBtn = (n) => `
    <button class="nav-item ${state.page === n.id ? "active" : ""}" data-nav="${n.id}" type="button">
      <span class="nav-icon">${ICONS[n.icon]}</span>
      <span>${n.label}</span>
      ${n.meta ? `<span class="nav-meta" data-nav-meta="${n.id}">${n.meta}</span>` : ""}
    </button>
  `;
  nav.innerHTML = `
    <div class="nav-label">Lighting &amp; device</div>
    ${navItems.filter((n) => n.section === "device").map(renderNavBtn).join("")}
    <div class="nav-label" style="margin-top:6px;">Mapping</div>
    ${navItems.filter((n) => n.section === "mapping").map(renderNavBtn).join("")}
  `;
  nav.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.onclick = () => app.navigate(btn.dataset.nav);
  });

  // Theme dots in sidebar footer
  const themes = getAllThemes(state);
  const sbNameEl = document.getElementById("sidebarThemeName");
  sbNameEl.textContent = activeTh.name;
  sbNameEl.title = activeTh.name;
  const dotsEl = document.getElementById("sidebarThemeDots");
  dotsEl.innerHTML = themes.map((th) => `
    <button class="theme-dot ${th.id === state.themeId ? "active" : ""}" data-set-theme="${th.id}" title="${escapeHtml(th.name)}" type="button">
      <span class="theme-dot-split">
        <span style="background:${th.kb.case}"></span>
        <span style="background:${th.kb.accent}"></span>
      </span>
    </button>
  `).join("");
  dotsEl.querySelectorAll("[data-set-theme]").forEach((b) => {
    b.onclick = () => app.setTheme(b.dataset.setTheme, true);
  });

  const settingsBtn = document.getElementById("sidebarSettingsBtn");
  document.getElementById("sidebarSettingsIcon").innerHTML = ICONS.settings;
  settingsBtn.classList.toggle("active", state.page === "settings" || state.page === "theme_studio");
  settingsBtn.onclick = () => app.navigate("settings");

  patchChromeLive(state);
}

/**
 * Targeted in-place update for live status strip and nav meta badges on telemetry polls
 * without rebuilding the sidebar DOM or interrupting hover/focus states.
 */
export function patchChromeLive(state) {
  const stripEl = document.getElementById("statusStrip");
  if (stripEl) stripEl.classList.toggle("on-overview", state.page === "overview");
  const connDot = document.getElementById("statusConnDot");
  const conn = isConnected(state);
  const tel = state.telemetry;

  if (connDot) {
    if (!conn) {
      connDot.className = "status-dot off";
      const tr = document.getElementById("statusTransport");
      if (tr) tr.textContent = "Disconnected · USB required";
      const bat = document.getElementById("statusBattery");
      if (bat) bat.innerHTML = `${ICONS.battery}<span id="statusBatteryText" class="mono">—</span>`;
      const pl = document.getElementById("statusProfileLayer");
      if (pl) pl.textContent = "Offline · Local edits";
    } else {
      const low = tel ? (tel.chargeFlags.lowVol || tel.pvol <= 20) : false;
      connDot.className = "status-dot" + (low ? " warn" : "");
      const tr = document.getElementById("statusTransport");
      if (tr) {
        tr.textContent = state.connMode === "webhid"
          ? `USB · 0xFB v${state.info?.protoVer ?? 1}`
          : `Demo · 0xFB v${state.info?.protoVer ?? 1}`;
      }
      const batText = tel
        ? (tel.chargeFlags.full ? `${tel.pvol}% · Full` : tel.chargeFlags.charging ? `${tel.pvol}% · Charging` : `${tel.pvol}%`)
        : "—";
      const batSpan = document.getElementById("statusBatteryText");
      if (batSpan) {
        batSpan.textContent = batText;
      } else {
        const bat = document.getElementById("statusBattery");
        if (bat) bat.innerHTML = `${ICONS.battery}<span id="statusBatteryText" class="mono">${batText}</span>`;
      }
      const pl = document.getElementById("statusProfileLayer");
      if (pl) {
        pl.textContent = `P${state.cfg.perKeyProfile} · L${tel?.activeLayer ?? 0} · ${state.cfg.perKeyEnable ? "PK On" : "PK Off"}`;
      }
    }
  }

  const capsLit = Boolean(conn && tel?.locks?.caps);
  document.querySelectorAll(".kb-caps-dot").forEach((dot) => {
    dot.classList.toggle("is-lit", capsLit);
  });

  const pkMeta = document.querySelector('[data-nav-meta="perkey"]');
  if (pkMeta) pkMeta.textContent = `P${state.activeProfile}·L${state.activeLayer}`;
  const fxMeta = document.querySelector('[data-nav-meta="effects"]');
  if (fxMeta) fxMeta.textContent = `${state.matrix.val}`;
  const indMeta = document.querySelector('[data-nav-meta="indicators"]');
  if (indMeta) {
    indMeta.textContent = IND_MODE_NAMES[state.cfg.indMode] === "Always"
      ? "All"
      : IND_MODE_NAMES[state.cfg.indMode] === "Fn only"
        ? "Fn"
        : "Off";
  }

  const connBtn = document.getElementById("stripConnectBtn");
  const demoBtn = document.getElementById("stripDemoBtn");
  if (!connBtn || !demoBtn) return;
  if (state.connMode === "webhid") {
    connBtn.textContent = "Disconnect";
    connBtn.className = "btn btn-sm";
    demoBtn.textContent = "Demo mode";
    demoBtn.className = "btn btn-sm";
    demoBtn.disabled = true;
  } else if (state.connMode === "mock") {
    connBtn.textContent = "Connect USB";
    connBtn.className = "btn btn-sm btn-primary";
    demoBtn.textContent = "Exit demo";
    demoBtn.className = "btn btn-sm is-active";
    demoBtn.disabled = false;
  } else {
    connBtn.textContent = "Connect USB";
    connBtn.className = "btn btn-sm btn-primary";
    demoBtn.textContent = "Demo mode";
    demoBtn.className = "btn btn-sm";
    demoBtn.disabled = false;
  }
}

export function getCommands(app) {
  const { state } = app;
  const base = [
    { title: "Go to Overview", sub: "Live telemetry, SPI flash map, and quick switches", kbd: "Screen", run: () => app.navigate("overview") },
    { title: "Go to Per-Key RGB", sub: "Paint 100 matrix keys across 8 profiles x 6 layers", kbd: "Screen", run: () => app.navigate("perkey") },
    { title: "Go to Effects & LED", sub: "Main matrix (VialRGB + 0x0A), BLED (2 LED), SLED (5 LED)", kbd: "Screen", run: () => app.navigate("effects") },
    { title: "Go to Indicators & Sleep", sub: "IND_MOD, IND_CLR, REACT_TOG, and sleep timers", kbd: "Screen", run: () => app.navigate("indicators") },
    { title: "Go to Keymap", sub: "Phase 4 local draft: 100 keys + Cat Knob across 6 layers", kbd: "Screen", run: () => app.navigate("keymap") },
    { title: "Go to Actions", sub: "Phase 4 preview: Macros, Combos, Tap Dance, Overrides", kbd: "Screen", run: () => app.navigate("actions") },
    { title: "Go to QMK Settings", sub: "Phase 4 preview: Tapping term, Caps Word, Combos", kbd: "Screen", run: () => app.navigate("qmk") },
    { title: "Go to Settings", sub: "8 themes, custom palette editor, preferences, backup", kbd: "Screen", run: () => app.navigate("settings") },
    { title: "Open Keycap Theme Studio", sub: "Per-keycap colors, pudding skirts, 6-row gradients & artwork", kbd: "Studio", run: () => app.navigate("theme_studio") },
    {
      title: state.connMode === "webhid" ? "Disconnect USB keyboard" : "Connect USB keyboard (WebHID)",
      sub: "VID 0xFFFE · PID 0x00AA · usagePage 0xFF60",
      kbd: "USB",
      run: () => (state.connMode === "webhid" ? app.disconnect() : app.connectWebHid()),
    },
    {
      title: state.connMode === "mock" ? "Exit Demo mode" : "Enable Demo mode (Virtual B98 PRO)",
      sub: "In-memory 0xFB + VialRGB emulator for offline preview",
      kbd: "Demo",
      run: () => app.toggleDemoMode(),
    },
    {
      title: "Toggle Per-Key RGB (PK_TOG)",
      sub: `Currently ${state.cfg.perKeyEnable ? "On" : "Off"}`,
      kbd: "0xFB",
      run: () => app.togglePerKeyEnable(),
    },
    {
      title: "Switch Per-Key canvas to Dimmed plate",
      sub: "High contrast for white and pastel LEDs",
      kbd: "View",
      run: () => { state.pkViewMode = "dim"; app.navigate("perkey"); },
    },
    {
      title: "Switch Per-Key canvas to Keycaps + LED",
      sub: "Show physical keycap colorway",
      kbd: "View",
      run: () => { state.pkViewMode = "keycaps"; app.navigate("perkey"); },
    },
    { title: "Export full configuration backup", sub: "Download yunzii-b98pro-backup.json", kbd: "JSON", run: () => app.exportFullBackup() },
  ];

  for (const th of getAllThemes(state)) {
    base.push({
      title: `Theme: ${th.name}`,
      sub: `${th.mode === "dark" ? "Dark" : "Light"} · ${th.vibe || "Keyboard palette"}`,
      kbd: "Theme",
      run: () => app.setTheme(th.id, false),
    });
  }
  return base;
}

export function renderCmdList(app) {
  const { state } = app;
  const q = state.cmdQuery.trim().toLowerCase();
  const cmds = getCommands(app);
  const list = q
    ? cmds.filter((c) => c.title.toLowerCase().includes(q) || c.sub.toLowerCase().includes(q) || c.kbd.toLowerCase().includes(q))
    : cmds;

  if (state.cmdSelectedIdx >= list.length) state.cmdSelectedIdx = 0;
  const el = document.getElementById("cmdList");
  if (!list.length) {
    el.innerHTML = `<div style="padding:18px;text-align:center;" class="text-muted">No matching feature or command</div>`;
    return list;
  }
  el.innerHTML = list.map((c, i) => `
    <button class="cmd-item ${i === state.cmdSelectedIdx ? "selected" : ""}" data-cmd-idx="${i}" type="button">
      <div>
        <div style="font-weight:500;">${escapeHtml(c.title)}</div>
        <div class="cmd-item-sub">${escapeHtml(c.sub)}</div>
      </div>
      <span class="keycap">${escapeHtml(c.kbd)}</span>
    </button>
  `).join("");
  el.querySelectorAll("[data-cmd-idx]").forEach((b) => {
    b.onclick = () => {
      const item = list[Number(b.dataset.cmdIdx)];
      app.closeCmdPalette();
      if (item) item.run();
    };
  });
  return list;
}
