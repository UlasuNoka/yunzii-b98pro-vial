import { applyThemeTokens } from "./data/themes.js";
import { PK_CHUNK_MAX_LEDS, ProtoFbClient } from "./protocol/proto_fb.js";
import { VialRgbClient } from "./protocol/vialrgb.js";
import {
  buildBackupPayload,
  createStore,
  getActiveLayerObj,
  getActiveTheme,
  isConnected,
  layerObjToRgb300,
  modeToOpaqueFlag,
  opaqueFlagToMode,
  persistPrefs,
  restoreBackupPayload,
  rgb300ToKeysMap,
  syncValidMasksToProfiles,
} from "./state/store.js";
import { MockTransport } from "./transport/mock_transport.js";
import { WebHidTransport } from "./transport/webhid_transport.js";
import {
  downloadJson,
  patchChromeLive,
  renderChrome,
  renderCmdList,
  showToast,
  triggerJsonImport,
} from "./ui/chrome.js";
import { applyAuxBarFrames } from "./ui/fx_preview.js";
import { bindActions, renderActions } from "./ui/screens/actions.js";
import {
  bindEffects,
  patchEffectsLiveDom,
  patchEffectsSaveDom,
  renderEffects,
  updateFxAnimationFrame,
} from "./ui/screens/effects.js";
import {
  bindIndicators,
  patchIndicatorsLiveDom,
  patchIndicatorsSaveDom,
  renderIndicators,
} from "./ui/screens/indicators.js";
import { bindKeymap, renderKeymap } from "./ui/screens/keymap.js";
import {
  bindOverview,
  patchOverviewDom,
  renderOverview,
  updateOverviewAnimationFrame,
} from "./ui/screens/overview.js";
import { bindPerKey, patchPerKeySyncDom, renderPerKey } from "./ui/screens/perkey.js";
import { bindQmkSettings, renderQmkSettings } from "./ui/screens/qmk.js";
import { bindSettings, renderSettings } from "./ui/screens/settings.js";
import { bindThemeStudio, renderThemeStudio } from "./ui/screens/theme_studio.js";

const PK_AUTOCOMMIT_MS = 6000;
const ANIM_FRAME_INTERVAL_MS = 35; // ~28 fps keeps live matrix + frosted BLED/SLED smooth and CPU-light
const ANIMATED_PAGES = new Set(["overview", "effects", "perkey", "keymap", "theme_studio"]);

class StudioApp {
  constructor() {
    this.state = createStore();
    this.transport = null;
    this.fb = null;
    this.vialRgb = null;

    this._pageCleanups = [];
    this._telemetryTimer = null;
    this._telemetryInFlight = false;
    this._cfgWriteInFlight = false;
    this._vialWriteInFlight = false;
    this._previewHeartbeatTimer = null;
    this._fxRafId = null;
    this._fxStartMs = 0;
    this._fxLastDrawMs = 0;

    // Throttled live-streaming and auto-commit buffers
    this._pendingPkIndices = new Set();
    this._pkFlushTimer = null;
    this._pkAutoCommitTimer = null;
    this._pkCommitPromise = null;
    this._pkEditGen = 0;
    this._cfgThrottleTimer = null;
    this._pendingCfgPatch = {};
    this._vialThrottleTimer = null;
    this._vialSaveTimer = null;
    this._prefsPersistTimer = null;
  }

  boot() {
    applyThemeTokens(getActiveTheme(this.state));
    this._bindGlobalControls();
    this.renderAll();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this._stopFxLoop();
      else if (ANIMATED_PAGES.has(this.state.page)) this._startFxLoop();
    });

    // Silent reconnect if user already granted WebHID permission to this origin
    if (WebHidTransport.isSupported()) {
      this.connectWebHid({ silent: true }).catch(() => {});
    }
  }

  _startFxLoop() {
    if (this._fxRafId !== null || document.hidden || !ANIMATED_PAGES.has(this.state.page)) return;
    if (!this._fxStartMs) this._fxStartMs = performance.now();
    this._fxLastDrawMs = 0;
    const step = (now) => {
      const page = this.state.page;
      if (!ANIMATED_PAGES.has(page) || document.hidden) {
        this._fxRafId = null;
        return;
      }
      if (!this._fxLastDrawMs || (now - this._fxLastDrawMs) >= ANIM_FRAME_INTERVAL_MS) {
        this._fxLastDrawMs = now;
        const elapsed = now - this._fxStartMs;
        if (page === "effects") {
          updateFxAnimationFrame(this.state, elapsed);
        } else if (page === "overview") {
          updateOverviewAnimationFrame(this.state, elapsed);
        } else {
          applyAuxBarFrames(this.state, elapsed);
        }
      }
      this._fxRafId = requestAnimationFrame(step);
    };
    this._fxRafId = requestAnimationFrame(step);
  }

  _stopFxLoop() {
    if (this._fxRafId !== null) {
      cancelAnimationFrame(this._fxRafId);
      this._fxRafId = null;
    }
  }

  registerPageCleanup(fn) {
    this._pageCleanups.push(fn);
  }

  _runPageCleanups() {
    while (this._pageCleanups.length) {
      const fn = this._pageCleanups.pop();
      try { fn(); } catch { /* ignore */ }
    }
  }

  persistPrefsNow() {
    clearTimeout(this._prefsPersistTimer);
    this._prefsPersistTimer = null;
    const ok = persistPrefs(this.state);
    if (!ok) {
      showToast("Storage quota exceeded — remove large cap artwork or export JSON");
    }
    return ok;
  }

  persistPrefsDebounced(delayMs = 220) {
    clearTimeout(this._prefsPersistTimer);
    this._prefsPersistTimer = setTimeout(() => {
      this._prefsPersistTimer = null;
      const ok = persistPrefs(this.state);
      if (!ok) {
        showToast("Storage quota exceeded — remove large cap artwork or export JSON");
      }
    }, delayMs);
  }

  renderChromeOnly() {
    renderChrome(this);
  }

  renderPage() {
    this._runPageCleanups();
    this._stopFxLoop();
    const container = document.getElementById("pageContent");
    const { page } = this.state;
    if (page === "overview") { container.innerHTML = renderOverview(this.state); bindOverview(this); }
    else if (page === "perkey") { container.innerHTML = renderPerKey(this.state); bindPerKey(this); }
    else if (page === "effects") { container.innerHTML = renderEffects(this.state); bindEffects(this); }
    else if (page === "indicators") { container.innerHTML = renderIndicators(this.state); bindIndicators(this); }
    else if (page === "keymap") { container.innerHTML = renderKeymap(this.state); bindKeymap(this); }
    else if (page === "actions") { container.innerHTML = renderActions(this.state); bindActions(this); }
    else if (page === "qmk") { container.innerHTML = renderQmkSettings(this.state); bindQmkSettings(this); }
    else if (page === "theme_studio") { container.innerHTML = renderThemeStudio(this.state); bindThemeStudio(this); }
    else { container.innerHTML = renderSettings(this.state); bindSettings(this); }

    if (ANIMATED_PAGES.has(page)) {
      this._startFxLoop();
    }
  }

  renderAll() {
    renderChrome(this);
    this.renderPage();
  }

  setTheme(id, silent = false) {
    this.state.themeId = id;
    this.persistPrefsNow();
    applyThemeTokens(getActiveTheme(this.state));
    this.renderAll();
    if (!silent) showToast(`Theme: ${getActiveTheme(this.state).name}`);
  }

  async navigate(pageId) {
    if (this.state.page === "perkey" && pageId !== "perkey") {
      if (isConnected(this.state) && (this.state.pkDirty || this._pkAutoCommitTimer)) {
        await this.commitActivePerKeyLayer({ stayInPreview: false, silentToast: true });
      }
      if (this.state.pkLivePreview) {
        await this.exitPerKeyPreview({ silent: true });
      }
    }
    if (this.state.page === "effects" && pageId !== "effects" && this._vialSaveTimer && isConnected(this.state)) {
      await this.saveVialRgb({ silentToast: true });
    }
    if (this._prefsPersistTimer) {
      this.persistPrefsNow();
    }

    if (pageId === "theme_studio" && this.state.themeId !== "custom") {
      this.state.themeId = "custom";
      applyThemeTokens(getActiveTheme(this.state));
      this.persistPrefsNow();
    }

    this.state.page = pageId;
    this.state.kmOrbitOpen = false;
    document.getElementById("sidebar").classList.remove("open");
    this.renderAll();

    if (pageId === "perkey" && isConnected(this.state)) {
      await this.readActivePerKeyLayer({ force: false, silent: true });
      await this.enterPerKeyPreview();
      if (this.state.page === "perkey") {
        this.renderPage();
      }
    }

    const mc = document.getElementById("mainColumn");
    if (mc) mc.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* -------------------------------------------------------------------------
     Connection lifecycle (WebHID + MockTransport Demo Mode)
     ------------------------------------------------------------------------- */
  async connectWebHid({ silent = false } = {}) {
    if (!WebHidTransport.isSupported()) {
      if (!silent) showToast("WebHID unavailable (use Chromium/Edge over localhost or HTTPS)");
      return false;
    }
    if (this.state.connMode === "webhid") return true;

    try {
      await this.disconnect({ silent: true });
      const transport = new WebHidTransport();
      const ok = await transport.connect({ silent });
      if (!ok) return false;

      await this._attachTransport(transport, "webhid");
      showToast("Connected to YUNZII B98 PRO over USB");
      return true;
    } catch (err) {
      if (!silent) showToast(err.message || "Failed to connect USB device");
      return false;
    }
  }

  async toggleDemoMode() {
    if (this.state.connMode === "mock") {
      await this.disconnect();
      return;
    }
    if (this.state.connMode === "webhid") return;
    const transport = new MockTransport({ seedDemoData: true });
    await transport.connect();
    await this._attachTransport(transport, "mock");
    showToast("Demo mode active (Virtual B98 PRO · 0xFB + VialRGB)");
  }

  async _attachTransport(transport, mode) {
    this.transport = transport;
    this.fb = new ProtoFbClient(transport);
    this.vialRgb = new VialRgbClient(transport);
    this.state.connMode = mode;
    this.state.connLabel = transport.label;

    transport.onDisconnect(() => {
      this._teardownSession("Keyboard disconnected");
    });

    await this._syncFromDevice();
    this._startTelemetryPolling();
    if (this.state.page === "perkey") {
      await this.enterPerKeyPreview();
    }
    this.renderAll();
  }

  async disconnect({ silent = false } = {}) {
    this._cancelPerKeyAutoCommit();
    if (this.state.pkLivePreview && this.fb) {
      try {
        await this.fb.perkeyExitPreview(this.state.activeProfile, this.state.activeLayer, 0);
      } catch {
        // Ignore unplug errors on disconnect.
      }
    }
    const prev = this.transport;
    this._teardownSession(silent ? null : "Disconnected");
    if (prev) {
      await prev.disconnect();
    }
  }

  _teardownSession(toastMsg) {
    this._stopTimers();
    this.transport = null;
    this.fb = null;
    this.vialRgb = null;
    this.state.connMode = "disconnected";
    this.state.connLabel = "Disconnected";
    this.state.info = null;
    this.state.telemetry = null;
    this.state.pkLivePreview = false;
    this.state.pkSaveState = "idle";
    this.state.matrix.saveState = "idle";
    this.state.cfgSaveState = "idle";
    this.renderAll();
    if (toastMsg) showToast(toastMsg);
  }

  async _syncFromDevice() {
    if (!this.fb || !this.vialRgb) return;
    const [info, tel, cfg] = await Promise.all([
      this.fb.getInfo(),
      this.fb.getTelemetry(),
      this.fb.getCfg(),
    ]);
    this.state.info = info;
    this.state.telemetry = tel;
    Object.assign(this.state.cfg, cfg);
    if (cfg.bledVal > 0) this.state.lastNonZeroBledVal = cfg.bledVal;
    if (cfg.sledVal > 0) this.state.lastNonZeroSledVal = cfg.sledVal;
    this.state.activeProfile = cfg.perKeyProfile;
    this.state.matrix.flags = tel.rgbFlags;
    this.state.matrix.saveState = "saved";
    this.state.cfgSaveState = "saved";
    syncValidMasksToProfiles(this.state, info.validLayerMasks);

    try {
      const [supported, curMode] = await Promise.all([
        this.vialRgb.getSupported(),
        this.vialRgb.getMode(),
      ]);
      if (supported.length > 0) {
        this.state.matrix.supportedEffects = supported;
      }
      if (curMode.mode !== 0) {
        this.state.matrix.mode = curMode.mode;
      }
      this.state.matrix.speed = curMode.speed;
      this.state.matrix.hue = curMode.hue;
      this.state.matrix.sat = curMode.sat;
      this.state.matrix.val = curMode.val;
    } catch {
      // Keep default matrix list if VialRGB query is busy (e.g. unlock in progress).
    }

    await this.readActivePerKeyLayer({ force: true, silent: true });
  }

  async ensurePerKeySlotLoaded(profile, layer) {
    if (!this.fb || !isConnected(this.state)) return;
    const slot = this.state.profiles[profile]?.layers?.[layer];
    if (!slot || slot.loaded) return;
    try {
      const data = await this.fb.perkeyReadLayer(profile, layer);
      if (data === null) {
        slot.mode = "inherit";
        slot.keys = {};
        slot.flashValid = false;
      } else {
        slot.mode = opaqueFlagToMode(data.layerFlags);
        slot.keys = rgb300ToKeysMap(data.rgb);
        slot.flashValid = true;
      }
      slot.loaded = true;
    } catch {
      // Ignore transient flash read errors during background poll.
    }
  }

  _startTelemetryPolling() {
    clearInterval(this._telemetryTimer);
    this._telemetryTimer = setInterval(async () => {
      if (this._telemetryInFlight || !this.fb || !isConnected(this.state)) return;
      this._telemetryInFlight = true;
      try {
        const prevLayer = this.state.telemetry?.activeLayer ?? 0;
        const prevMode = this.state.matrix.mode;
        const prevBledMode = this.state.cfg.bledMode;
        const prevSledMode = this.state.cfg.sledMode;

        const tel = await this.fb.getTelemetry();
        this.state.telemetry = tel;
        this.state.matrix.flags = tel.rgbFlags;

        const cfgBusy = this._cfgWriteInFlight
          || Boolean(this._cfgThrottleTimer)
          || Object.keys(this._pendingCfgPatch).length > 0;
        if (!cfgBusy) {
          const cfg = await this.fb.getCfg();
          Object.assign(this.state.cfg, cfg);
          if (cfg.bledVal > 0) this.state.lastNonZeroBledVal = cfg.bledVal;
          if (cfg.sledVal > 0) this.state.lastNonZeroSledVal = cfg.sledVal;
        }

        const vialBusy = this._vialWriteInFlight
          || Boolean(this._vialThrottleTimer)
          || Boolean(this._vialSaveTimer);
        if (!vialBusy && this.vialRgb) {
          try {
            const curMode = await this.vialRgb.getMode();
            if (curMode.mode !== 0) {
              this.state.matrix.mode = curMode.mode;
            }
            this.state.matrix.speed = curMode.speed;
            this.state.matrix.hue = curMode.hue;
            this.state.matrix.sat = curMode.sat;
            this.state.matrix.val = curMode.val;
          } catch {
            // Keep last matrix state if VialRGB endpoint is briefly busy.
          }
        }

        if (this.state.cfg.perKeyEnable && (this.state.page === "overview")) {
          await this.ensurePerKeySlotLoaded(this.state.cfg.perKeyProfile, tel.activeLayer);
        }

        const modeStructChanged = (
          prevMode !== this.state.matrix.mode
          || prevBledMode !== this.state.cfg.bledMode
          || prevSledMode !== this.state.cfg.sledMode
        );
        const layerChanged = prevLayer !== tel.activeLayer;
        const activeTag = document.activeElement?.tagName;
        const userInteracting = activeTag === "INPUT" || activeTag === "SELECT" || activeTag === "TEXTAREA";

        if (this.state.page === "effects" && (modeStructChanged || layerChanged) && !userInteracting) {
          patchChromeLive(this.state);
          this.renderPage();
        } else if (this.state.page === "overview" && layerChanged && !userInteracting) {
          patchChromeLive(this.state);
          this.renderPage();
        } else {
          this._patchLiveTelemetryDom();
        }
      } catch {
        // Transient timeout; disconnect handler covers physical unplug.
      } finally {
        this._telemetryInFlight = false;
      }
    }, 1000);
  }

  _patchLiveTelemetryDom() {
    if (!this.state.telemetry) return;
    patchChromeLive(this.state);
    if (this.state.page === "overview") {
      patchOverviewDom(this.state);
    } else if (this.state.page === "perkey") {
      patchPerKeySyncDom(this.state);
    } else if (this.state.page === "effects") {
      patchEffectsLiveDom(this.state);
    } else if (this.state.page === "indicators") {
      patchIndicatorsLiveDom(this.state);
    }
  }

  _patchSaveBadges() {
    if (this.state.page === "effects") patchEffectsSaveDom(this.state);
    else if (this.state.page === "indicators") patchIndicatorsSaveDom(this.state);
  }

  _stopTimers() {
    clearInterval(this._telemetryTimer);
    clearInterval(this._previewHeartbeatTimer);
    clearTimeout(this._pkFlushTimer);
    clearTimeout(this._pkAutoCommitTimer);
    clearTimeout(this._cfgThrottleTimer);
    clearTimeout(this._vialThrottleTimer);
    clearTimeout(this._vialSaveTimer);
    this._telemetryTimer = null;
    this._telemetryInFlight = false;
    this._cfgWriteInFlight = false;
    this._vialWriteInFlight = false;
    this._previewHeartbeatTimer = null;
    this._pkFlushTimer = null;
    this._pkAutoCommitTimer = null;
    this._cfgThrottleTimer = null;
    this._vialThrottleTimer = null;
    this._vialSaveTimer = null;
    this._pendingPkIndices.clear();
    this._pendingCfgPatch = {};
  }

  /* -------------------------------------------------------------------------
     0xFB Configuration & RGB Matrix Commands
     ------------------------------------------------------------------------- */
  async applyCfg(patch, { persist = true, toast = null, rerender = true } = {}) {
    Object.assign(this.state.cfg, patch);
    if (!this.fb || !isConnected(this.state)) {
      if (rerender) this.renderAll();
      return false;
    }
    this._cfgWriteInFlight = true;
    this.state.cfgSaveState = "saving";
    this._patchSaveBadges();
    try {
      const updated = await this.fb.setCfg(patch, { persist });
      Object.assign(this.state.cfg, updated);
      this.state.cfgSaveState = persist ? "saved" : "saving";
      if (rerender) this.renderAll();
      else {
        patchChromeLive(this.state);
        this._patchSaveBadges();
      }
      if (toast) showToast(toast);
      return true;
    } catch (err) {
      this.state.cfgSaveState = "error";
      this._patchSaveBadges();
      showToast(err.message || "Failed to update configuration");
      return false;
    } finally {
      this._cfgWriteInFlight = false;
    }
  }

  applyCfgThrottled(patch, { persist = false } = {}) {
    Object.assign(this._pendingCfgPatch, patch);
    if (isConnected(this.state)) {
      this.state.cfgSaveState = "saving";
      this._patchSaveBadges();
    }
    if (this._cfgThrottleTimer) return;
    this._cfgThrottleTimer = setTimeout(async () => {
      this._cfgThrottleTimer = null;
      const batch = { ...this._pendingCfgPatch };
      this._pendingCfgPatch = {};
      if (!this.fb || !isConnected(this.state)) return;
      this._cfgWriteInFlight = true;
      try {
        const updated = await this.fb.setCfg(batch, { persist });
        Object.assign(this.state.cfg, updated);
        if (persist) {
          this.state.cfgSaveState = "saved";
          this._patchSaveBadges();
        }
      } catch {
        // Slider drag errors will surface on final onchange persist.
      } finally {
        this._cfgWriteInFlight = false;
      }
    }, 55);
  }

  async togglePerKeyEnable() {
    if (!isConnected(this.state)) {
      showToast("Connect via USB cable or enable Demo mode first");
      return;
    }
    const next = !this.state.cfg.perKeyEnable;
    await this.applyCfg({ perKeyEnable: next }, {
      persist: true,
      toast: `Per-Key RGB ${next ? "enabled" : "disabled"}`,
    });
  }

  async setMatrixFlags(flags, { persist = true } = {}) {
    if (!this.fb || !isConnected(this.state)) {
      showToast("Connect via USB cable or enable Demo mode first");
      return;
    }
    try {
      const res = await this.fb.setRgbFlags(flags, { persist });
      this.state.matrix.flags = res.rgbFlags;
      if (this.state.telemetry) {
        this.state.telemetry.rgbFlags = res.rgbFlags;
        this.state.telemetry.rgbEnabled = res.rgbEnabled;
      }
      this.renderAll();
      showToast(`Matrix LEDs ${res.rgbEnabled ? "on" : "off"} (0x0A)`);
    } catch (err) {
      showToast(err.message || "Failed to toggle Matrix LEDs");
    }
  }

  async pushVialRgbLive() {
    if (!this.vialRgb || !isConnected(this.state)) return;
    const m = this.state.matrix;
    this._vialWriteInFlight = true;
    try {
      await this.vialRgb.setMode({
        mode: m.mode,
        speed: m.speed,
        hue: m.hue,
        sat: m.sat,
        val: m.val,
      });
    } catch (err) {
      showToast(err.message || "VialRGB update failed");
    } finally {
      this._vialWriteInFlight = false;
    }
  }

  pushVialRgbLiveThrottled() {
    if (this._vialThrottleTimer) return;
    this._vialThrottleTimer = setTimeout(() => {
      this._vialThrottleTimer = null;
      this.pushVialRgbLive();
    }, 55);
  }

  scheduleVialRgbAutoSave(delayMs = 380) {
    if (!this.vialRgb || !isConnected(this.state)) return;
    this.state.matrix.saveState = "saving";
    this._patchSaveBadges();
    clearTimeout(this._vialSaveTimer);
    this._vialSaveTimer = setTimeout(() => {
      this._vialSaveTimer = null;
      this.saveVialRgb({ silentToast: true });
    }, delayMs);
  }

  async saveVialRgb({ silentToast = false } = {}) {
    clearTimeout(this._vialThrottleTimer);
    this._vialThrottleTimer = null;
    clearTimeout(this._vialSaveTimer);
    this._vialSaveTimer = null;
    if (!this.vialRgb || !isConnected(this.state)) return;
    this.state.matrix.saveState = "saving";
    this._patchSaveBadges();
    try {
      await this.pushVialRgbLive();
      await this.vialRgb.save();
      this.state.matrix.saveState = "saved";
      this._patchSaveBadges();
      if (!silentToast) showToast("Saved RGB Matrix settings to EEPROM");
    } catch (err) {
      this.state.matrix.saveState = "error";
      this._patchSaveBadges();
      showToast(err.message || "Failed to save VialRGB settings");
    }
  }

  /* -------------------------------------------------------------------------
     Per-Key RGB Flash Sync, Automatic Live Streaming & Debounced Auto-Commit
     ------------------------------------------------------------------------- */
  async selectPerKeySlot(profile, layer) {
    if (profile === this.state.activeProfile && layer === this.state.activeLayer) return;

    if (this._pkCommitPromise) {
      await this._pkCommitPromise;
    }
    if (isConnected(this.state) && (this.state.pkDirty || this._pkAutoCommitTimer)) {
      const ok = await this.commitActivePerKeyLayer({ stayInPreview: false, silentToast: true });
      if (!ok) return;
    }

    clearTimeout(this._pkFlushTimer);
    this._pkFlushTimer = null;
    this._pendingPkIndices.clear();
    this._cancelPerKeyAutoCommit();

    this.state.activeProfile = profile;
    this.state.activeLayer = layer;
    this.state.pkDirty = false;
    const slot = this.state.profiles[profile].layers[layer];
    this.state.pkSaveState = isConnected(this.state) ? (slot.flashValid ? "saved" : "empty") : "idle";

    if (isConnected(this.state)) {
      await this.readActivePerKeyLayer({ force: false, silent: true });
      if (this.state.page === "perkey") {
        await this.enterPerKeyPreview();
      }
    }
    this.renderAll();
  }

  async readActivePerKeyLayer({ force = false, silent = false } = {}) {
    if (!this.fb || !isConnected(this.state)) return;
    const p = this.state.activeProfile;
    const l = this.state.activeLayer;
    const slot = this.state.profiles[p].layers[l];
    if (slot.loaded && !force) {
      this.state.pkSaveState = slot.flashValid ? "saved" : "empty";
      return;
    }

    if (force) {
      this._cancelPerKeyAutoCommit();
      clearTimeout(this._pkFlushTimer);
      this._pkFlushTimer = null;
      this._pendingPkIndices.clear();
      this._pkEditGen += 1;
    }

    try {
      const data = await this.fb.perkeyReadLayer(p, l);
      if (data === null) {
        slot.mode = "inherit";
        slot.keys = {};
        slot.flashValid = false;
      } else {
        slot.mode = opaqueFlagToMode(data.layerFlags);
        slot.keys = rgb300ToKeysMap(data.rgb);
        slot.flashValid = true;
      }
      slot.loaded = true;
      this.state.pkDirty = false;
      this.state.pkSaveState = slot.flashValid ? "saved" : "empty";
      if (force && this.state.page === "perkey") {
        await this.enterPerKeyPreview();
      }
      if (!silent) {
        this.renderAll();
        showToast(data ? `Loaded P${p} · L${l} from ZB25VQ80` : `P${p} · L${l} is empty in flash`);
      }
    } catch (err) {
      if (!silent) showToast(err.message || "Failed to read Per-Key layer");
    }
  }

  async enterPerKeyPreview() {
    if (!this.fb || !isConnected(this.state)) return;
    this.state.pkLivePreview = true;
    await this.pushFullLayerPreview();
    this._startPreviewHeartbeat();
    patchPerKeySyncDom(this.state);
  }

  async exitPerKeyPreview({ silent = false } = {}) {
    clearInterval(this._previewHeartbeatTimer);
    this._previewHeartbeatTimer = null;
    clearTimeout(this._pkFlushTimer);
    this._pkFlushTimer = null;
    this._pendingPkIndices.clear();
    this.state.pkLivePreview = false;

    if (this.fb && isConnected(this.state)) {
      try {
        await this.fb.perkeyExitPreview(this.state.activeProfile, this.state.activeLayer, 0);
      } catch {
        // Ignore transport errors when exiting preview.
      }
    }
    if (!silent) {
      patchPerKeySyncDom(this.state);
    }
  }

  _startPreviewHeartbeat() {
    clearInterval(this._previewHeartbeatTimer);
    this._previewHeartbeatTimer = setInterval(async () => {
      if (!this.state.pkLivePreview || !this.fb || !isConnected(this.state)) return;
      try {
        const layerObj = getActiveLayerObj(this.state);
        await this.fb.perkeyPreviewHeartbeat(
          this.state.activeProfile,
          this.state.activeLayer,
          modeToOpaqueFlag(layerObj.mode)
        );
      } catch {
        // Ignore transient timeout.
      }
    }, 15000);
  }

  async pushFullLayerPreview() {
    if (!this.fb || !isConnected(this.state)) return;
    const layerObj = getActiveLayerObj(this.state);
    const rgb300 = layerObjToRgb300(layerObj);
    try {
      await this.fb.perkeyWriteLayer(
        this.state.activeProfile,
        this.state.activeLayer,
        modeToOpaqueFlag(layerObj.mode),
        rgb300,
        { livePreview: true }
      );
      this.state.pkLivePreview = true;
    } catch (err) {
      showToast(err.message || "Live preview write failed");
    }
  }

  markPerKeyEdited({ indices = null, fullLayer = false } = {}) {
    this._pkEditGen += 1;
    this.state.pkDirty = true;
    this.state.pkSaveState = isConnected(this.state) ? "unsaved" : "idle";

    if (this.fb && isConnected(this.state)) {
      if (!this.state.pkLivePreview) {
        this.state.pkLivePreview = true;
      }
      if (!this._previewHeartbeatTimer) {
        this._startPreviewHeartbeat();
      }
      if (fullLayer) {
        this.pushFullLayerPreview();
      } else if (indices && indices.length) {
        this.queuePerKeyLiveIndices(indices);
      }
      this._schedulePerKeyAutoCommit();
    }
    patchPerKeySyncDom(this.state);
  }

  _schedulePerKeyAutoCommit() {
    clearTimeout(this._pkAutoCommitTimer);
    this._pkAutoCommitTimer = setTimeout(() => {
      this._pkAutoCommitTimer = null;
      if (this.state.pkDirty && isConnected(this.state)) {
        this.commitActivePerKeyLayer({ stayInPreview: true, silentToast: true });
      }
    }, PK_AUTOCOMMIT_MS);
  }

  _cancelPerKeyAutoCommit() {
    clearTimeout(this._pkAutoCommitTimer);
    this._pkAutoCommitTimer = null;
  }

  queuePerKeyLiveIndices(indices) {
    if (!this.fb || !isConnected(this.state)) return;
    for (const idx of indices) this._pendingPkIndices.add(idx);
    if (this._pkFlushTimer) return;

    this._pkFlushTimer = setTimeout(async () => {
      this._pkFlushTimer = null;
      if (!this.fb || !isConnected(this.state)) return;
      const sorted = Array.from(this._pendingPkIndices).sort((a, b) => a - b);
      this._pendingPkIndices.clear();
      if (!sorted.length) return;

      const p = this.state.activeProfile;
      const l = this.state.activeLayer;
      const layerObj = getActiveLayerObj(this.state);
      const flags = modeToOpaqueFlag(layerObj.mode);
      const rgb300 = layerObjToRgb300(layerObj);

      // Group nearby indices into contiguous chunks of up to 8 LEDs per HID packet.
      let i = 0;
      while (i < sorted.length) {
        const start = sorted[i];
        let end = start;
        while (i + 1 < sorted.length && sorted[i + 1] - start < PK_CHUNK_MAX_LEDS) {
          i++;
          end = sorted[i];
        }
        const count = end - start + 1;
        const slice = rgb300.subarray(start * 3, (start + count) * 3);
        try {
          await this.fb.perkeyWriteChunk(p, l, flags, start, slice, { livePreview: true });
        } catch {
          break;
        }
        i++;
      }
    }, 45);
  }

  async commitActivePerKeyLayer({ stayInPreview = true, silentToast = false } = {}) {
    if (!this.fb || !isConnected(this.state)) return false;
    if (this._pkCommitPromise) {
      await this._pkCommitPromise;
      if (!this.state.pkDirty && silentToast) return true;
    }

    this._cancelPerKeyAutoCommit();
    clearTimeout(this._pkFlushTimer);
    this._pkFlushTimer = null;
    this._pendingPkIndices.clear();

    const p = this.state.activeProfile;
    const l = this.state.activeLayer;
    const layerObj = this.state.profiles[p].layers[l];
    const lflags = modeToOpaqueFlag(layerObj.mode);
    const rgb300 = layerObjToRgb300(layerObj);
    const gen = this._pkEditGen;

    const runCommit = async () => {
      this.state.pkSaveState = "saving";
      patchPerKeySyncDom(this.state);
      try {
        // Keep livePreview=true during the 13-chunk transfer so firmware preview stays active seamlessly.
        await this.fb.perkeyWriteLayer(p, l, lflags, rgb300, { livePreview: true });
        const res = await this.fb.perkeyCommit(p, l, { layerFlags: lflags, rgb300 });
        layerObj.flashValid = true;
        layerObj.crc32 = res.crc32;
        layerObj.loaded = true;
        if (this.state.info) {
          this.state.info.validLayerMasks[p] = res.validLayerMask;
        }

        const sameSlot = this.state.activeProfile === p && this.state.activeLayer === l;
        const stillClean = sameSlot && this._pkEditGen === gen;
        if (stillClean) {
          this.state.pkDirty = false;
          this.state.pkSaveState = "saved";
        } else if (sameSlot) {
          this.state.pkDirty = true;
          this.state.pkSaveState = "unsaved";
          this._schedulePerKeyAutoCommit();
        }

        if (stayInPreview && this.state.page === "perkey" && isConnected(this.state) && sameSlot) {
          try {
            if (stillClean) {
              await this.fb.perkeyPreviewHeartbeat(p, l, lflags);
            } else {
              await this.pushFullLayerPreview();
            }
            this.state.pkLivePreview = true;
            this._startPreviewHeartbeat();
          } catch {
            // Keep committed state even if preview re-arm fails transiently.
          }
        } else {
          this.state.pkLivePreview = false;
          clearInterval(this._previewHeartbeatTimer);
          this._previewHeartbeatTimer = null;
        }

        patchPerKeySyncDom(this.state);
        patchChromeLive(this.state);
        if (!silentToast) {
          showToast(`Saved P${p} · L${l} (CRC 0x${res.crc32.toString(16).toUpperCase().padStart(8, "0")})`);
        }
        return true;
      } catch (err) {
        this.state.pkSaveState = "error";
        patchPerKeySyncDom(this.state);
        showToast(err.message || "Flash save failed");
        return false;
      }
    };

    this._pkCommitPromise = runCommit();
    try {
      return await this._pkCommitPromise;
    } finally {
      this._pkCommitPromise = null;
    }
  }

  async eraseActivePerKeyLayer() {
    const p = this.state.activeProfile;
    const l = this.state.activeLayer;
    const layerObj = getActiveLayerObj(this.state);

    if (this.fb && isConnected(this.state)) {
      if (!window.confirm(`Erase Per-Key Profile ${p}, Layer ${l} from ZB25VQ80 flash?`)) {
        return;
      }
      // Cancel any pending auto-commit or live chunk flush so erased layer is never rewritten.
      this._cancelPerKeyAutoCommit();
      clearTimeout(this._pkFlushTimer);
      this._pkFlushTimer = null;
      this._pendingPkIndices.clear();
      this._pkEditGen += 1;

      if (this._pkCommitPromise) {
        await this._pkCommitPromise;
      }

      try {
        const res = await this.fb.perkeyErase(p, l);
        layerObj.keys = {};
        layerObj.mode = "inherit";
        layerObj.flashValid = false;
        layerObj.crc32 = 0;
        layerObj.loaded = true;
        this.state.pkDirty = false;
        this.state.pkSaveState = "empty";
        this.state.pkLivePreview = false;
        clearInterval(this._previewHeartbeatTimer);
        this._previewHeartbeatTimer = null;
        if (this.state.info) {
          this.state.info.validLayerMasks[p] = res.validLayerMask;
        }
        // Re-read cfg in case firmware auto-disabled per_key_enable on empty active profile.
        const cfg = await this.fb.getCfg();
        Object.assign(this.state.cfg, cfg);
        this.renderAll();
        showToast(`Erased P${p} · L${l} from flash`);
      } catch (err) {
        showToast(err.message || "Flash erase failed");
      }
    } else {
      this._cancelPerKeyAutoCommit();
      layerObj.keys = {};
      layerObj.mode = "inherit";
      this.state.pkDirty = false;
      this.state.pkSaveState = "idle";
      this.renderAll();
      showToast(`Cleared local draft P${p} · L${l}`);
    }
  }

  /* -------------------------------------------------------------------------
     Backup / Command Palette / Global Shortcuts
     ------------------------------------------------------------------------- */
  exportFullBackup() {
    downloadJson(buildBackupPayload(this.state), "yunzii-b98pro-backup.json");
  }

  importFullBackup() {
    triggerJsonImport((json) => {
      if (restoreBackupPayload(this.state, json)) {
        applyThemeTokens(getActiveTheme(this.state));
        this.renderAll();
        showToast("Backup imported into local workspace");
      } else {
        showToast("Unrecognized backup format");
      }
    });
  }

  openCmdPalette() {
    this.state.cmdOpen = true;
    this.state.cmdQuery = "";
    this.state.cmdSelectedIdx = 0;
    document.getElementById("cmdBackdrop").classList.add("open");
    const inp = document.getElementById("cmdInput");
    inp.value = "";
    renderCmdList(this);
    setTimeout(() => inp.focus(), 10);
  }

  closeCmdPalette() {
    this.state.cmdOpen = false;
    document.getElementById("cmdBackdrop").classList.remove("open");
  }

  _bindGlobalControls() {
    document.getElementById("openCmdBtn").onclick = () => this.openCmdPalette();
    document.getElementById("quickBackupBtn").onclick = () => this.exportFullBackup();
    document.getElementById("mobileMenuBtn").onclick = () => document.getElementById("sidebar").classList.toggle("open");
    document.getElementById("stripConnectBtn").onclick = () => {
      if (this.state.connMode === "webhid") this.disconnect();
      else this.connectWebHid();
    };
    document.getElementById("stripDemoBtn").onclick = () => this.toggleDemoMode();

    document.getElementById("cmdBackdrop").onclick = (e) => {
      if (e.target.id === "cmdBackdrop") this.closeCmdPalette();
    };
    document.getElementById("cmdInput").oninput = (e) => {
      this.state.cmdQuery = e.target.value;
      this.state.cmdSelectedIdx = 0;
      renderCmdList(this);
    };

    document.addEventListener("click", (e) => {
      if (this.state.page === "keymap" && this.state.kmOrbitOpen) {
        if (!e.target.closest(".knob-orbit-anchor")) {
          this.state.kmOrbitOpen = false;
          this.renderPage();
        }
      }
    });

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.state.cmdOpen ? this.closeCmdPalette() : this.openCmdPalette();
        return;
      }
      if (!this.state.cmdOpen) {
        if (e.key === "Escape" && this.state.page === "keymap" && this.state.kmOrbitOpen) {
          this.state.kmOrbitOpen = false;
          this.renderPage();
        }
        return;
      }
      const list = renderCmdList(this);
      if (e.key === "Escape") { e.preventDefault(); this.closeCmdPalette(); }
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        this.state.cmdSelectedIdx = (this.state.cmdSelectedIdx + 1) % Math.max(1, list.length);
        renderCmdList(this);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        this.state.cmdSelectedIdx = (this.state.cmdSelectedIdx - 1 + Math.max(1, list.length)) % Math.max(1, list.length);
        renderCmdList(this);
      } else if (e.key === "Enter" && list[this.state.cmdSelectedIdx]) {
        e.preventDefault();
        const item = list[this.state.cmdSelectedIdx];
        this.closeCmdPalette();
        item.run();
      }
    });

    window.addEventListener("beforeunload", () => {
      if (this._prefsPersistTimer) {
        this.persistPrefsNow();
      }
      if (this.state.pkLivePreview && this.fb && isConnected(this.state)) {
        this.fb.perkeyExitPreview(this.state.activeProfile, this.state.activeLayer, 0).catch(() => {});
      }
    });
  }
}

const app = new StudioApp();
app.boot();
