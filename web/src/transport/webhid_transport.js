import {
  HidTransport,
  RAW_HID_USAGE,
  RAW_HID_USAGE_PAGE,
  REPORT_SIZE,
  USB_PID,
  USB_VID,
} from "./transport.js";

function matchesRawHid(device) {
  if (device.vendorId !== USB_VID || device.productId !== USB_PID) return false;
  if (!Array.isArray(device.collections)) return false;
  return device.collections.some(
    (c) => c.usagePage === RAW_HID_USAGE_PAGE && c.usage === RAW_HID_USAGE
  );
}

export class WebHidTransport extends HidTransport {
  constructor() {
    super("webhid");
    this._device = null;
    this._queue = [];
    this._inFlight = null;
    this._onInputReport = this._handleInputReport.bind(this);
    this._onHidDisconnect = this._handleHidDisconnect.bind(this);
  }

  static isSupported() {
    return typeof navigator !== "undefined" && Boolean(navigator.hid);
  }

  get connected() {
    return Boolean(this._device && this._device.opened);
  }

  get label() {
    if (!this.connected) return "Disconnected";
    return this._device.productName || "YUNZII B98 PRO";
  }

  /**
   * Connect to the keyboard Raw HID interface.
   * Pass { silent: true } on page boot to auto-reconnect already granted devices without a prompt.
   */
  async connect({ silent = false } = {}) {
    if (!WebHidTransport.isSupported()) {
      throw new Error("WebHID is not supported in this browser (use Chromium/Edge over localhost or HTTPS)");
    }
    if (this.connected) return true;

    const granted = await navigator.hid.getDevices();
    let device = granted.find(matchesRawHid) || null;

    if (!device && !silent) {
      const picked = await navigator.hid.requestDevice({
        filters: [
          {
            vendorId: USB_VID,
            productId: USB_PID,
            usagePage: RAW_HID_USAGE_PAGE,
            usage: RAW_HID_USAGE,
          },
        ],
      });
      device = picked.find(matchesRawHid) || picked[0] || null;
    }

    if (!device) {
      return false;
    }

    if (!device.opened) {
      await device.open();
    }

    this._device = device;
    this._device.addEventListener("inputreport", this._onInputReport);
    navigator.hid.addEventListener("disconnect", this._onHidDisconnect);
    return true;
  }

  async disconnect() {
    const dev = this._device;
    this._device = null;
    this._abortPending(new Error("HID device disconnected"));

    if (WebHidTransport.isSupported()) {
      navigator.hid.removeEventListener("disconnect", this._onHidDisconnect);
    }
    if (dev) {
      dev.removeEventListener("inputreport", this._onInputReport);
      if (dev.opened) {
        try {
          await dev.close();
        } catch {
          // Ignore close errors on physically unplugged devices.
        }
      }
    }
  }

  exchange(report, { timeoutMs = 1500, match = null } = {}) {
    if (!this.connected) {
      return Promise.reject(new Error("HID device is not connected"));
    }
    if (!(report instanceof Uint8Array) || report.length !== REPORT_SIZE) {
      return Promise.reject(new RangeError(`HID report must be ${REPORT_SIZE} bytes`));
    }
    const payload = new Uint8Array(report);

    return new Promise((resolve, reject) => {
      this._queue.push({ payload, timeoutMs, match, resolve, reject });
      if (!this._inFlight) {
        this._pump();
      }
    });
  }

  async _pump() {
    if (this._inFlight || this._queue.length === 0) return;
    if (!this.connected) {
      this._abortPending(new Error("HID device disconnected"));
      return;
    }

    const job = this._queue.shift();
    this._inFlight = job;

    job.timer = setTimeout(() => {
      if (this._inFlight !== job) return;
      this._inFlight = null;
      job.reject(new Error(`HID exchange timed out after ${job.timeoutMs} ms`));
      this._pump();
    }, job.timeoutMs);

    try {
      await this._device.sendReport(0, job.payload);
    } catch (err) {
      if (this._inFlight === job) {
        clearTimeout(job.timer);
        this._inFlight = null;
        job.reject(err);
        this._pump();
      }
    }
  }

  _handleInputReport(event) {
    const job = this._inFlight;
    if (!job) return;

    const raw = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength);
    const pkt = new Uint8Array(REPORT_SIZE);
    pkt.set(raw.subarray(0, REPORT_SIZE));

    if (job.match && !job.match(pkt)) {
      return;
    }

    clearTimeout(job.timer);
    this._inFlight = null;
    job.resolve(pkt);
    this._pump();
  }

  _handleHidDisconnect(event) {
    if (!this._device || event.device !== this._device) return;
    this.disconnect().finally(() => {
      this._emitDisconnect("unplugged");
    });
  }

  _abortPending(err) {
    if (this._inFlight) {
      clearTimeout(this._inFlight.timer);
      const cur = this._inFlight;
      this._inFlight = null;
      cur.reject(err);
    }
    while (this._queue.length > 0) {
      const queued = this._queue.shift();
      queued.reject(err);
    }
  }
}
