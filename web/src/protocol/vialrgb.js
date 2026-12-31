// VIA/VialRGB client for main RGB matrix effects (compiled into firmware via VIALRGB_ENABLE=yes).
// Note: VIALRGB_EFFECT_OFF (0) is intentionally forbidden here because upstream vialrgb.c calls
// rgb_matrix_disable_noeeprom(), which suppresses rgb_matrix_indicators_advanced_user() on si2911.
// Use ProtoFbClient.setRgbFlags(LED_FLAG_NONE / LED_FLAG_ALL) to toggle the matrix safely.

export const VIA_CMD = Object.freeze({
  LIGHTING_SET: 0x07,
  LIGHTING_GET: 0x08,
  LIGHTING_SAVE: 0x09,
});

export const VIALRGB_CMD = Object.freeze({
  GET_INFO: 0x40,
  GET_MODE: 0x41,
  GET_SUPPORTED: 0x42,
  SET_MODE: 0x41,
});

export const VIALRGB_EFFECT_OFF = 0;

// VialRGB effect IDs from upstream vial-qmk quantum/vialrgb_effects.inc.
export const VIALRGB_EFFECT_NAMES = Object.freeze({
  0: "Off",
  1: "Direct",
  2: "Solid Color",
  3: "Alphas Mods",
  4: "Gradient Up Down",
  5: "Gradient Left Right",
  6: "Breathing",
  7: "Band Sat",
  8: "Band Val",
  9: "Band Pinwheel Sat",
  10: "Band Pinwheel Val",
  11: "Band Spiral Sat",
  12: "Band Spiral Val",
  13: "Cycle All",
  14: "Cycle Left Right",
  15: "Cycle Up Down",
  16: "Rainbow Moving Chevron",
  17: "Cycle Out In",
  18: "Cycle Out In Dual",
  19: "Cycle Pinwheel",
  20: "Cycle Spiral",
  21: "Dual Beacon",
  22: "Rainbow Beacon",
  23: "Rainbow Pinwheels",
  24: "Raindrops",
  25: "Jellybean Raindrops",
  26: "Hue Breathing",
  27: "Hue Pendulum",
  28: "Hue Wave",
  29: "Typing Heatmap",
  30: "Digital Rain",
  31: "Solid Reactive Simple",
  32: "Solid Reactive",
  33: "Solid Reactive Wide",
  34: "Solid Reactive Multiwide",
  35: "Solid Reactive Cross",
  36: "Solid Reactive Multicross",
  37: "Solid Reactive Nexus",
  38: "Solid Reactive Multinexus",
  39: "Splash",
  40: "Multisplash",
  41: "Solid Splash",
  42: "Solid Multisplash",
  43: "Pixel Rain",
  44: "Pixel Fractal",
});

// Exact 18 effects compiled into YUNZII B98 PRO (VIALRGB_ENABLE Direct #1 + 17 keyboard.json animations).
export const B98_VIALRGB_EFFECTS = Object.freeze([
  1, 2, 6, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 29, 31, 32, 40,
].map((id) => ({ id, name: VIALRGB_EFFECT_NAMES[id] })));

// Verified control usage from upstream quantum/rgb_matrix/animations/*.h.
export const VIALRGB_EFFECT_META = Object.freeze({
  1: {
    usesColor: false,
    usesSpeed: false,
    isDirect: true,
    colorHint: "Host-driven RGB stream (hue/sat unused)",
    speedHint: "Frame rate controlled by host app",
    note: "External USB stream only (e.g. OpenRGB / SignalRGB) — LEDs stay dark without a host app.",
  },
  2: { usesColor: true, usesSpeed: false, speedHint: "Static effect (speed unused)" },
  6: { usesColor: true, usesSpeed: true },
  13: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  14: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  15: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  16: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  17: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  18: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  19: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  20: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  21: { usesColor: true, usesSpeed: true },
  22: { usesColor: false, usesSpeed: true, colorHint: "Automatic rainbow spectrum (hue/sat unused)" },
  24: { usesColor: true, usesSpeed: true },
  29: {
    usesColor: false,
    usesSpeed: false,
    colorHint: "Fixed thermal palette (blue to red)",
    speedHint: "Fixed 25 ms decay interval",
  },
  31: { usesColor: true, usesSpeed: true },
  32: { usesColor: true, usesSpeed: true },
  40: { usesColor: true, usesSpeed: true },
});

export function getVialRgbEffectMeta(id) {
  const m = VIALRGB_EFFECT_META[id];
  if (!m) {
    return { usesColor: true, usesSpeed: true, isDirect: false, colorHint: "", speedHint: "", note: "" };
  }
  return {
    usesColor: Boolean(m.usesColor),
    usesSpeed: Boolean(m.usesSpeed),
    isDirect: Boolean(m.isDirect),
    colorHint: m.colorHint || "",
    speedHint: m.speedHint || "",
    note: m.note || "",
  };
}

const REPORT_SIZE = 32;

export class VialRgbClient {
  /**
   * @param {{ exchange: (req: Uint8Array, opts?: object) => Promise<Uint8Array> }} transport
   */
  constructor(transport) {
    this.transport = transport;
  }

  async _exchange(req) {
    return this.transport.exchange(req, {
      timeoutMs: 1500,
      match: (r) => r.length >= 2 && r[0] === req[0],
    });
  }

  async getInfo() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = VIA_CMD.LIGHTING_GET;
    req[1] = VIALRGB_CMD.GET_INFO;
    const resp = await this._exchange(req);
    return {
      version: resp[2] | (resp[3] << 8),
      maxBrightness: resp[4],
    };
  }

  async getMode() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = VIA_CMD.LIGHTING_GET;
    req[1] = VIALRGB_CMD.GET_MODE;
    const resp = await this._exchange(req);
    return {
      mode: resp[2] | (resp[3] << 8),
      speed: resp[4],
      hue: resp[5],
      sat: resp[6],
      val: resp[7],
    };
  }

  async getSupported() {
    const ids = [];
    let gt = 0;
    for (let guard = 0; guard < 16; guard++) {
      const req = new Uint8Array(REPORT_SIZE);
      req[0] = VIA_CMD.LIGHTING_GET;
      req[1] = VIALRGB_CMD.GET_SUPPORTED;
      req[2] = gt & 0xFF;
      req[3] = (gt >>> 8) & 0xFF;
      const resp = await this._exchange(req);
      let foundAny = false;
      for (let off = 2; off + 1 < REPORT_SIZE; off += 2) {
        const id = resp[off] | (resp[off + 1] << 8);
        if (id === 0xFFFF) {
          return ids.map((eid) => ({ id: eid, name: VIALRGB_EFFECT_NAMES[eid] || `Effect #${eid}` }));
        }
        if (id !== VIALRGB_EFFECT_OFF) {
          ids.push(id);
        }
        gt = id;
        foundAny = true;
      }
      if (!foundAny) break;
    }
    return ids.map((eid) => ({ id: eid, name: VIALRGB_EFFECT_NAMES[eid] || `Effect #${eid}` }));
  }

  async setMode({ mode, speed, hue, sat, val }) {
    if (mode === VIALRGB_EFFECT_OFF) {
      throw new RangeError("VIALRGB_EFFECT_OFF (0) disables indicator callbacks on si2911; use CMD_SET_RGB_FLAGS");
    }
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = VIA_CMD.LIGHTING_SET;
    req[1] = VIALRGB_CMD.SET_MODE;
    req[2] = mode & 0xFF;
    req[3] = (mode >>> 8) & 0xFF;
    req[4] = speed & 0xFF;
    req[5] = hue & 0xFF;
    req[6] = sat & 0xFF;
    req[7] = val & 0xFF;
    await this._exchange(req);
  }

  async save() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = VIA_CMD.LIGHTING_SAVE;
    await this._exchange(req);
  }
}
