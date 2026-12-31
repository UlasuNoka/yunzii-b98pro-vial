import { perkeyLayerCrc32 } from "../protocol/crc32.js";
import {
  CMD,
  IND_COLOR_CUSTOM,
  LED_FLAG_ALL,
  LED_FLAG_NONE,
  PK_CHUNK_MAX_LEDS,
  PK_ERASE_ALL_LAYERS,
  PK_KEY_LED_COUNT,
  PK_MAX_LAYERS,
  PK_MAX_PROFILES,
  PROTO_FB_PREFIX,
  PROTO_FB_VERSION,
  STATUS,
} from "../protocol/proto_fb.js";
import { B98_VIALRGB_EFFECTS, VIA_CMD, VIALRGB_CMD } from "../protocol/vialrgb.js";
import { HidTransport, REPORT_SIZE } from "./transport.js";

// Firmware preset RGB values matching common/ext_cfg.c (0 = White 0xC8, 1..7 = Red..Purple).
const IND_PRESET_RGB = [
  [0xC8, 0xC8, 0xC8],
  [0xC8, 0x00, 0x00],
  [0xC8, 0x62, 0x00],
  [0xC8, 0xC8, 0x00],
  [0x00, 0xC8, 0x00],
  [0x00, 0xC8, 0xC8],
  [0x00, 0x00, 0xC8],
  [0x86, 0x00, 0xC8],
];

function putU16LE(buf, off, val) {
  buf[off] = val & 0xFF;
  buf[off + 1] = (val >>> 8) & 0xFF;
}

function putU32LE(buf, off, val) {
  buf[off] = val & 0xFF;
  buf[off + 1] = (val >>> 8) & 0xFF;
  buf[off + 2] = (val >>> 16) & 0xFF;
  buf[off + 3] = (val >>> 24) & 0xFF;
}

function getU16LE(buf, off) {
  return buf[off] | (buf[off + 1] << 8);
}

function getU32LE(buf, off) {
  return (
    buf[off] |
    (buf[off + 1] << 8) |
    (buf[off + 2] << 16) |
    (buf[off + 3] << 24)
  ) >>> 0;
}

/**
 * Faithful in-memory emulator of the YUNZII B98 PRO 0xFB + VialRGB HID firmware.
 * Powers Demo Mode in the browser and automated Node.js protocol tests.
 */
export class MockTransport extends HidTransport {
  constructor({ seedDemoData = true } = {}) {
    super("mock");
    this._connected = false;
    this._bootAt = Date.now();
    this.eeWrites = 0;
    this.rgbEeWrites = 0;
    this.reset({ seedDemoData });
  }

  get connected() {
    return this._connected;
  }

  get label() {
    return this._connected ? "Demo · Virtual B98 PRO" : "Disconnected";
  }

  reset({ seedDemoData = true } = {}) {
    this._bootAt = Date.now() - 254000;
    this.buildId = 0x00EF0F99;
    this.maxBrightness = 180;
    this.flashSizeKb = 1024;
    this.extCfgVer = 1;

    this.telemetry = {
      pvol: 84,
      chargeFlags: 0x03, // cable + charging
      devs: 0, // DEVS_USB
      btFlags: 0x01,
      activeLayer: 0,
      defaultLayer: 0,
      locks: (1 << 1) | (1 << 4) | (1 << 6), // Num Lock + NKRO + Combos
    };

    this.rgb = {
      enabledCfg: true,
      flags: LED_FLAG_ALL,
      vialMode: 6, // Breathing
      speed: 128,
      hue: 16,
      sat: 190,
      val: 135,
      supportedIds: [0, ...B98_VIALRGB_EFFECTS.map((e) => e.id)],
    };

    this.cfg = {
      bledMode: 0,
      bledColor: 5, // Cyan
      bledVal: 180,
      bledSpeed: 128,
      sledMode: 0,
      sledColor: 0, // Rainbow
      sledVal: 180,
      sledSpeed: 128,
      indMode: 0,
      indColorIdx: 0,
      indR: 0xC8,
      indG: 0xC8,
      indB: 0xC8,
      reactMode: 2, // Hold Glow
      ledOffMin: 5,
      deepSleepMin: 30,
      perKeyEnable: 1,
      perKeyProfile: 0,
      perKeyOpaque: 0,
    };

    // 8 profiles x 6 layers flash sectors: null when erased, or { layerFlags, rgb: Uint8Array(300), crc32 }
    this.flashLayers = Array.from({ length: PK_MAX_PROFILES }, () =>
      Array.from({ length: PK_MAX_LAYERS }, () => null)
    );

    this.staging = {
      valid: false,
      profile: 0,
      layer: 0,
      layerFlags: 0,
      rgb: new Uint8Array(PK_KEY_LED_COUNT * 3),
      previewActive: false,
    };

    if (seedDemoData) {
      this._seedSampleLayers();
    }
  }

  _seedSampleLayers() {
    const putLayer = (profile, layer, flags, entries) => {
      const rgb = new Uint8Array(PK_KEY_LED_COUNT * 3);
      for (const [ledIdx, r, g, b] of entries) {
        rgb[ledIdx * 3 + 0] = r;
        rgb[ledIdx * 3 + 1] = g;
        rgb[ledIdx * 3 + 2] = b;
      }
      this.flashLayers[profile][layer] = {
        layerFlags: flags,
        rgb,
        crc32: perkeyLayerCrc32(flags, rgb),
      };
    };

    // Profile 0, Layer 0: WASD (38,56,57,58), Arrows (84,95,96,97), Esc (0), Bksp (30), Enter (67), Space (92)
    putLayer(0, 0, 1, [
      [0, 0xE5, 0x48, 0x4D],
      [30, 0xF2, 0xCE, 0x5B],
      [38, 0xF0, 0x8C, 0x4B],
      [56, 0xF0, 0x8C, 0x4B],
      [57, 0xF0, 0x8C, 0x4B],
      [58, 0xF0, 0x8C, 0x4B],
      [67, 0x4C, 0xC3, 0x8A],
      [84, 0x58, 0xC4, 0xDC],
      [92, 0xFF, 0xF4, 0xD6],
      [95, 0x58, 0xC4, 0xDC],
      [96, 0x58, 0xC4, 0xDC],
      [97, 0x58, 0xC4, 0xDC],
    ]);

    // Profile 0, Layer 1: Wireless channel keys 1..4 (LED 18..21)
    putLayer(0, 1, 1, [
      [18, 0x5B, 0x8D, 0xEF],
      [19, 0x5B, 0x8D, 0xEF],
      [20, 0x5B, 0x8D, 0xEF],
      [21, 0x4C, 0xC3, 0x8A],
    ]);

    // Profile 1, Layer 0: Opaque coding cluster HJKL (61..64) + Esc (0) + Caps (55)
    putLayer(1, 0, 2, [
      [0, 0x9B, 0x7C, 0xE8],
      [55, 0x9B, 0x7C, 0xE8],
      [61, 0x4C, 0xC3, 0x8A],
      [62, 0x4C, 0xC3, 0x8A],
      [63, 0x4C, 0xC3, 0x8A],
      [64, 0x4C, 0xC3, 0x8A],
    ]);
  }

  async connect() {
    this._connected = true;
    return true;
  }

  async disconnect() {
    this._connected = false;
  }

  _validLayerMask(profile) {
    let m = 0;
    for (let l = 0; l < PK_MAX_LAYERS; l++) {
      if (this.flashLayers[profile][l]) m |= (1 << l);
    }
    return m;
  }

  _validProfileMask() {
    let m = 0;
    for (let p = 0; p < PK_MAX_PROFILES; p++) {
      if (this._validLayerMask(p) !== 0) m |= (1 << p);
    }
    return m;
  }

  _packCfg(out, off) {
    const c = this.cfg;
    out[off + 0] = c.bledMode;
    out[off + 1] = c.bledColor;
    out[off + 2] = c.bledVal;
    out[off + 3] = c.bledSpeed;
    out[off + 4] = c.sledMode;
    out[off + 5] = c.sledColor;
    out[off + 6] = c.sledVal;
    out[off + 7] = c.sledSpeed;
    out[off + 8] = c.indMode;
    out[off + 9] = c.indColorIdx;
    out[off + 10] = c.indR;
    out[off + 11] = c.indG;
    out[off + 12] = c.indB;
    out[off + 13] = c.reactMode;
    out[off + 14] = c.ledOffMin;
    out[off + 15] = c.deepSleepMin;
    out[off + 16] = c.perKeyEnable;
    out[off + 17] = c.perKeyProfile;
    out[off + 18] = c.perKeyOpaque;
  }

  async exchange(req) {
    if (!this._connected) {
      throw new Error("MockTransport is not connected");
    }
    if (!(req instanceof Uint8Array) || req.length !== REPORT_SIZE) {
      throw new RangeError(`Expected ${REPORT_SIZE}-byte HID report`);
    }

    if (req[0] === PROTO_FB_PREFIX) {
      return this._handleFb(req);
    }
    if (req[0] === VIA_CMD.LIGHTING_GET || req[0] === VIA_CMD.LIGHTING_SET || req[0] === VIA_CMD.LIGHTING_SAVE) {
      return this._handleVialRgb(req);
    }

    const resp = new Uint8Array(REPORT_SIZE);
    resp[0] = 0xFF;
    return resp;
  }

  _handleVialRgb(req) {
    const resp = new Uint8Array(req);
    const cmd = req[0];
    const sub = req[1];
    if (cmd === VIA_CMD.LIGHTING_GET) {
      if (sub === VIALRGB_CMD.GET_INFO) {
        resp[2] = 1;
        resp[3] = 0;
        resp[4] = this.maxBrightness;
      } else if (sub === VIALRGB_CMD.GET_MODE) {
        const modeId = this.rgb.enabledCfg ? this.rgb.vialMode : 0;
        putU16LE(resp, 2, modeId);
        resp[4] = this.rgb.speed;
        resp[5] = this.rgb.hue;
        resp[6] = this.rgb.sat;
        resp[7] = this.rgb.val;
      } else if (sub === VIALRGB_CMD.GET_SUPPORTED) {
        const gt = getU16LE(req, 2);
        resp.fill(0xFF, 2);
        let off = 2;
        for (const id of this.rgb.supportedIds) {
          if (id > gt && off + 2 <= REPORT_SIZE) {
            putU16LE(resp, off, id);
            off += 2;
          }
        }
      }
    } else if (cmd === VIA_CMD.LIGHTING_SET) {
      if (sub === VIALRGB_CMD.SET_MODE) {
        const id = getU16LE(req, 2);
        if (id === 0) {
          this.rgb.enabledCfg = false;
        } else {
          this.rgb.enabledCfg = true;
          this.rgb.vialMode = id;
        }
        this.rgb.speed = req[4];
        this.rgb.hue = req[5];
        this.rgb.sat = req[6];
        this.rgb.val = Math.min(this.maxBrightness, req[7]);
      }
    } else if (cmd === VIA_CMD.LIGHTING_SAVE) {
      this.rgbEeWrites++;
    }
    return resp;
  }

  _handleFb(req) {
    const cmd = req[1];
    const resp = new Uint8Array(REPORT_SIZE);
    resp[0] = PROTO_FB_PREFIX;
    resp[1] = cmd;
    let status = STATUS.OK;

    switch (cmd) {
      case CMD.GET_INFO: {
        resp[3] = PROTO_FB_VERSION;
        resp[4] = PK_KEY_LED_COUNT;
        resp[5] = 7;
        resp[6] = PK_MAX_LAYERS;
        resp[7] = PK_MAX_PROFILES;
        resp[8] = this.maxBrightness;
        putU32LE(resp, 9, this.buildId);
        putU16LE(resp, 13, this.flashSizeKb);
        resp[15] = this.extCfgVer;
        resp[16] = this._validProfileMask();
        for (let p = 0; p < PK_MAX_PROFILES; p++) {
          resp[17 + p] = this._validLayerMask(p);
        }
        break;
      }

      case CMD.GET_TELEMETRY: {
        const t = this.telemetry;
        const idx = B98_VIALRGB_EFFECTS.findIndex((e) => e.id === this.rgb.vialMode);
        resp[3] = t.pvol;
        resp[4] = t.chargeFlags;
        resp[5] = t.devs;
        resp[6] = t.btFlags;
        resp[7] = t.activeLayer;
        resp[8] = t.defaultLayer;
        resp[9] = this.rgb.flags !== LED_FLAG_NONE ? 1 : 0;
        resp[10] = idx >= 0 ? idx + 1 : 1;
        resp[11] = this.rgb.val;
        putU32LE(resp, 12, (Date.now() - this._bootAt) >>> 0);
        resp[16] = t.locks;
        resp[17] = this.rgb.flags;
        break;
      }

      case CMD.GET_CFG: {
        this._packCfg(resp, 3);
        break;
      }

      case CMD.SET_CFG: {
        const persist = req[2];
        const mask = getU16LE(req, 3);
        if (persist > 1) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 0)) && req[5] >= 4) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 1)) && (req[6] < 1 || req[6] > 8)) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 2)) && req[7] > this.maxBrightness) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 4)) && req[9] >= 5) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 5)) && req[10] > 8) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 6)) && req[11] > this.maxBrightness) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 8)) && req[13] >= 3) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 9)) && req[14] >= 8 && req[14] !== IND_COLOR_CUSTOM) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 10)) && req[18] >= 3) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 13)) && req[21] > 1) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 14)) && req[22] >= PK_MAX_PROFILES) { status = STATUS.ERR_INVALID_ARG; break; }
        if ((mask & (1 << 15)) && req[23] > 1) { status = STATUS.ERR_INVALID_ARG; break; }

        const c = this.cfg;
        if (mask & (1 << 0)) c.bledMode = req[5];
        if (mask & (1 << 1)) c.bledColor = req[6];
        if (mask & (1 << 2)) c.bledVal = req[7];
        if (mask & (1 << 3)) c.bledSpeed = req[8];
        if (mask & (1 << 4)) c.sledMode = req[9];
        if (mask & (1 << 5)) c.sledColor = req[10];
        if (mask & (1 << 6)) c.sledVal = req[11];
        if (mask & (1 << 7)) c.sledSpeed = req[12];
        if (mask & (1 << 8)) c.indMode = req[13];
        if (mask & (1 << 9)) {
          if (req[14] === IND_COLOR_CUSTOM) {
            c.indColorIdx = IND_COLOR_CUSTOM;
            c.indR = req[15];
            c.indG = req[16];
            c.indB = req[17];
          } else {
            c.indColorIdx = req[14];
            [c.indR, c.indG, c.indB] = IND_PRESET_RGB[req[14]];
          }
        }
        if (mask & (1 << 10)) c.reactMode = req[18];
        if (mask & (1 << 11)) c.ledOffMin = req[19];
        if (mask & (1 << 12)) c.deepSleepMin = req[20];
        if (mask & (1 << 13)) c.perKeyEnable = req[21];
        if (mask & (1 << 14)) c.perKeyProfile = req[22];
        if (mask & (1 << 15)) c.perKeyOpaque = req[23];
        if (persist) this.eeWrites++;
        this._packCfg(resp, 3);
        break;
      }

      case CMD.PERKEY_GET_LAYER_INFO: {
        const p = req[2], l = req[3];
        if (p >= PK_MAX_PROFILES || l >= PK_MAX_LAYERS) { status = STATUS.ERR_INVALID_ARG; break; }
        const rec = this.flashLayers[p][l];
        resp[3] = rec ? 1 : 0;
        resp[4] = rec ? rec.layerFlags : 0;
        putU32LE(resp, 5, rec ? rec.crc32 : 0);
        break;
      }

      case CMD.PERKEY_READ_CHUNK: {
        const p = req[2], l = req[3], off = req[4], cnt = req[5];
        if (p >= PK_MAX_PROFILES || l >= PK_MAX_LAYERS || cnt < 1 || cnt > PK_CHUNK_MAX_LEDS || off + cnt > PK_KEY_LED_COUNT) {
          status = STATUS.ERR_INVALID_ARG;
          break;
        }
        const rec = this.flashLayers[p][l];
        if (!rec) { status = STATUS.ERR_EMPTY; break; }
        resp[3] = p;
        resp[4] = l;
        resp[5] = rec.layerFlags;
        resp[6] = off;
        resp[7] = cnt;
        resp.set(rec.rgb.subarray(off * 3, (off + cnt) * 3), 8);
        break;
      }

      case CMD.PERKEY_WRITE_CHUNK: {
        const p = req[2], l = req[3], lflags = req[4], off = req[5], cnt = req[6], wflags = req[7];
        if (
          p >= PK_MAX_PROFILES ||
          l >= PK_MAX_LAYERS ||
          (lflags & 0xFC) !== 0 ||
          (lflags & 0x03) > 2 ||
          (wflags & 0xFE) !== 0 ||
          cnt > PK_CHUNK_MAX_LEDS ||
          (cnt > 0 && off + cnt > PK_KEY_LED_COUNT)
        ) {
          status = STATUS.ERR_INVALID_ARG;
          break;
        }
        if (cnt === 0 && (wflags & 1) === 0) {
          this.staging.previewActive = false;
        } else {
          if (!this.staging.valid || this.staging.profile !== p || this.staging.layer !== l) {
            const existing = this.flashLayers[p][l];
            this.staging.valid = true;
            this.staging.profile = p;
            this.staging.layer = l;
            this.staging.rgb = existing ? new Uint8Array(existing.rgb) : new Uint8Array(PK_KEY_LED_COUNT * 3);
          }
          this.staging.layerFlags = lflags;
          if (cnt > 0) {
            this.staging.rgb.set(req.subarray(8, 8 + cnt * 3), off * 3);
          }
          this.staging.previewActive = (wflags & 1) !== 0;
        }
        resp[3] = p;
        resp[4] = l;
        resp[5] = off;
        resp[6] = cnt;
        resp[7] = this.staging.previewActive ? 1 : 0;
        break;
      }

      case CMD.PERKEY_COMMIT: {
        const p = req[2], l = req[3], expectedCrc = getU32LE(req, 4);
        if (p >= PK_MAX_PROFILES || l >= PK_MAX_LAYERS) { status = STATUS.ERR_INVALID_ARG; break; }
        if (!this.staging.valid || this.staging.profile !== p || this.staging.layer !== l) {
          status = STATUS.ERR_INVALID_STATE;
          break;
        }
        const computed = perkeyLayerCrc32(this.staging.layerFlags, this.staging.rgb);
        if (expectedCrc !== 0 && expectedCrc !== computed) {
          status = STATUS.ERR_CRC_MISMATCH;
          break;
        }
        this.flashLayers[p][l] = {
          layerFlags: this.staging.layerFlags,
          rgb: new Uint8Array(this.staging.rgb),
          crc32: computed,
        };
        this.staging.previewActive = false;
        resp[3] = p;
        resp[4] = l;
        putU32LE(resp, 5, computed);
        resp[9] = this._validLayerMask(p);
        break;
      }

      case CMD.PERKEY_ERASE: {
        const p = req[2], l = req[3];
        if (p >= PK_MAX_PROFILES || (l >= PK_MAX_LAYERS && l !== PK_ERASE_ALL_LAYERS)) {
          status = STATUS.ERR_INVALID_ARG;
          break;
        }
        if (l === PK_ERASE_ALL_LAYERS) {
          for (let i = 0; i < PK_MAX_LAYERS; i++) this.flashLayers[p][i] = null;
          if (this.staging.profile === p) {
            this.staging.valid = false;
            this.staging.previewActive = false;
          }
        } else {
          this.flashLayers[p][l] = null;
          if (this.staging.profile === p && this.staging.layer === l) {
            this.staging.valid = false;
            this.staging.previewActive = false;
          }
        }
        const mask = this._validLayerMask(p);
        if (p === this.cfg.perKeyProfile && mask === 0 && this.cfg.perKeyEnable) {
          this.cfg.perKeyEnable = 0;
          this.eeWrites++;
        }
        resp[3] = p;
        resp[4] = l;
        resp[5] = mask;
        break;
      }

      case CMD.SET_RGB_FLAGS: {
        const flags = req[2], persist = req[3];
        if ((flags !== LED_FLAG_NONE && flags !== LED_FLAG_ALL) || persist > 1) {
          status = STATUS.ERR_INVALID_ARG;
          break;
        }
        this.rgb.enabledCfg = true;
        this.rgb.flags = flags;
        if (persist) this.rgbEeWrites++;
        resp[3] = this.rgb.flags;
        resp[4] = this.rgb.flags !== LED_FLAG_NONE ? 1 : 0;
        break;
      }

      default:
        status = STATUS.ERR_UNKNOWN_CMD;
        break;
    }

    resp[2] = status;
    return resp;
  }
}
