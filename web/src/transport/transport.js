// Transport interface shared by WebHidTransport (browser), MockTransport (offline demo/tests),
// and future TauriTransport (Phase 4 Rust hidapi wrapper).

export const USB_VID = 0xFFFE;
export const USB_PID = 0x00AA;
export const RAW_HID_USAGE_PAGE = 0xFF60;
export const RAW_HID_USAGE = 0x61;
export const REPORT_SIZE = 32;

export class HidTransport {
  constructor(kind) {
    this.kind = kind; // "webhid" | "mock" | "tauri"
    this._disconnectListeners = new Set();
  }

  get connected() {
    return false;
  }

  get label() {
    return "Disconnected";
  }

  async connect() {
    throw new Error("Not implemented");
  }

  async disconnect() {
    throw new Error("Not implemented");
  }

  /**
   * Send a 32-byte HID output report and resolve with the matching 32-byte input report.
   * Implementations MUST serialize concurrent calls in FIFO order.
   * @param {Uint8Array} report
   * @param {{ timeoutMs?: number, match?: (resp: Uint8Array) => boolean }} [options]
   * @returns {Promise<Uint8Array>}
   */
  async exchange(_report, _options) {
    throw new Error("Not implemented");
  }

  onDisconnect(cb) {
    this._disconnectListeners.add(cb);
    return () => this._disconnectListeners.delete(cb);
  }

  _emitDisconnect(reason) {
    for (const cb of this._disconnectListeners) {
      try {
        cb(reason);
      } catch {
        // Isolate listener failures.
      }
    }
  }
}
