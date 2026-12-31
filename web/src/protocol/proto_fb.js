import { perkeyLayerCrc32 } from "./crc32.js";

export const PROTO_FB_PREFIX = 0xFB;
export const PROTO_FB_VERSION = 1;
export const REPORT_SIZE = 32;

export const LED_FLAG_NONE = 0x00;
export const LED_FLAG_ALL = 0xFF;

export const PK_KEY_LED_COUNT = 100;
export const PK_MAX_LAYERS = 6;
export const PK_MAX_PROFILES = 8;
export const PK_CHUNK_MAX_LEDS = 8;
export const PK_ERASE_ALL_LAYERS = 0xFF;

export const PK_OPAQUE = Object.freeze({
  INHERIT: 0,
  TRANSPARENT: 1,
  OPAQUE: 2,
});

export const IND_COLOR_CUSTOM = 0xFF;

export const CMD = Object.freeze({
  GET_INFO: 0x01,
  GET_TELEMETRY: 0x02,
  GET_CFG: 0x03,
  SET_CFG: 0x04,
  PERKEY_GET_LAYER_INFO: 0x05,
  PERKEY_READ_CHUNK: 0x06,
  PERKEY_WRITE_CHUNK: 0x07,
  PERKEY_COMMIT: 0x08,
  PERKEY_ERASE: 0x09,
  SET_RGB_FLAGS: 0x0A,
});

export const STATUS = Object.freeze({
  OK: 0x00,
  ERR_UNKNOWN_CMD: 0x01,
  ERR_INVALID_ARG: 0x02,
  ERR_FLASH_IO: 0x03,
  ERR_CRC_MISMATCH: 0x04,
  ERR_EMPTY: 0x05,
  ERR_INVALID_STATE: 0x06,
});

const STATUS_NAMES = Object.freeze({
  [STATUS.OK]: "OK",
  [STATUS.ERR_UNKNOWN_CMD]: "ERR_UNKNOWN_CMD",
  [STATUS.ERR_INVALID_ARG]: "ERR_INVALID_ARG",
  [STATUS.ERR_FLASH_IO]: "ERR_FLASH_IO",
  [STATUS.ERR_CRC_MISMATCH]: "ERR_CRC_MISMATCH",
  [STATUS.ERR_EMPTY]: "ERR_EMPTY",
  [STATUS.ERR_INVALID_STATE]: "ERR_INVALID_STATE",
});

export const CFG_MASK = Object.freeze({
  BLED_MODE: 1 << 0,
  BLED_COLOR: 1 << 1,
  BLED_VAL: 1 << 2,
  BLED_SPEED: 1 << 3,
  SLED_MODE: 1 << 4,
  SLED_COLOR: 1 << 5,
  SLED_VAL: 1 << 6,
  SLED_SPEED: 1 << 7,
  IND_MODE: 1 << 8,
  IND_COLOR: 1 << 9,
  REACT_MODE: 1 << 10,
  LED_OFF_MIN: 1 << 11,
  DEEP_SLEEP_MIN: 1 << 12,
  PER_KEY_ENABLE: 1 << 13,
  PER_KEY_PROFILE: 1 << 14,
  PER_KEY_OPAQUE: 1 << 15,
});

export class ProtoFbError extends Error {
  constructor(cmd, status, detail = "") {
    const name = STATUS_NAMES[status] || `0x${status.toString(16).padStart(2, "0")}`;
    const cmdHex = `0x${cmd.toString(16).padStart(2, "0")}`;
    super(`0xFB cmd ${cmdHex} failed: ${name}${detail ? ` (${detail})` : ""}`);
    this.name = "ProtoFbError";
    this.cmd = cmd;
    this.status = status;
    this.statusName = name;
  }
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

export function decodeCfgPayload(buf, offset = 3) {
  return {
    bledMode: buf[offset + 0],
    bledColor: buf[offset + 1],
    bledVal: buf[offset + 2],
    bledSpeed: buf[offset + 3],
    sledMode: buf[offset + 4],
    sledColor: buf[offset + 5],
    sledVal: buf[offset + 6],
    sledSpeed: buf[offset + 7],
    indMode: buf[offset + 8],
    indColorIdx: buf[offset + 9],
    indR: buf[offset + 10],
    indG: buf[offset + 11],
    indB: buf[offset + 12],
    reactMode: buf[offset + 13],
    ledOffMin: buf[offset + 14],
    deepSleepMin: buf[offset + 15],
    perKeyEnable: buf[offset + 16] !== 0,
    perKeyProfile: buf[offset + 17],
    perKeyOpaque: buf[offset + 18] !== 0,
  };
}

export function encodeSetCfgRequest(fields, { persist = true } = {}) {
  const pkt = new Uint8Array(REPORT_SIZE);
  pkt[0] = PROTO_FB_PREFIX;
  pkt[1] = CMD.SET_CFG;
  pkt[2] = persist ? 1 : 0;

  let mask = 0;
  if (fields.bledMode !== undefined) { mask |= CFG_MASK.BLED_MODE; pkt[5] = fields.bledMode & 0xFF; }
  if (fields.bledColor !== undefined) { mask |= CFG_MASK.BLED_COLOR; pkt[6] = fields.bledColor & 0xFF; }
  if (fields.bledVal !== undefined) { mask |= CFG_MASK.BLED_VAL; pkt[7] = fields.bledVal & 0xFF; }
  if (fields.bledSpeed !== undefined) { mask |= CFG_MASK.BLED_SPEED; pkt[8] = fields.bledSpeed & 0xFF; }
  if (fields.sledMode !== undefined) { mask |= CFG_MASK.SLED_MODE; pkt[9] = fields.sledMode & 0xFF; }
  if (fields.sledColor !== undefined) { mask |= CFG_MASK.SLED_COLOR; pkt[10] = fields.sledColor & 0xFF; }
  if (fields.sledVal !== undefined) { mask |= CFG_MASK.SLED_VAL; pkt[11] = fields.sledVal & 0xFF; }
  if (fields.sledSpeed !== undefined) { mask |= CFG_MASK.SLED_SPEED; pkt[12] = fields.sledSpeed & 0xFF; }
  if (fields.indMode !== undefined) { mask |= CFG_MASK.IND_MODE; pkt[13] = fields.indMode & 0xFF; }
  if (
    fields.indColorIdx !== undefined ||
    fields.indR !== undefined ||
    fields.indG !== undefined ||
    fields.indB !== undefined
  ) {
    mask |= CFG_MASK.IND_COLOR;
    pkt[14] = (fields.indColorIdx ?? IND_COLOR_CUSTOM) & 0xFF;
    pkt[15] = (fields.indR ?? 0) & 0xFF;
    pkt[16] = (fields.indG ?? 0) & 0xFF;
    pkt[17] = (fields.indB ?? 0) & 0xFF;
  }
  if (fields.reactMode !== undefined) { mask |= CFG_MASK.REACT_MODE; pkt[18] = fields.reactMode & 0xFF; }
  if (fields.ledOffMin !== undefined) { mask |= CFG_MASK.LED_OFF_MIN; pkt[19] = fields.ledOffMin & 0xFF; }
  if (fields.deepSleepMin !== undefined) { mask |= CFG_MASK.DEEP_SLEEP_MIN; pkt[20] = fields.deepSleepMin & 0xFF; }
  if (fields.perKeyEnable !== undefined) { mask |= CFG_MASK.PER_KEY_ENABLE; pkt[21] = fields.perKeyEnable ? 1 : 0; }
  if (fields.perKeyProfile !== undefined) { mask |= CFG_MASK.PER_KEY_PROFILE; pkt[22] = fields.perKeyProfile & 0xFF; }
  if (fields.perKeyOpaque !== undefined) { mask |= CFG_MASK.PER_KEY_OPAQUE; pkt[23] = fields.perKeyOpaque ? 1 : 0; }

  putU16LE(pkt, 3, mask);
  return pkt;
}

export class ProtoFbClient {
  /**
   * @param {{ exchange: (req: Uint8Array, opts?: object) => Promise<Uint8Array> }} transport
   */
  constructor(transport) {
    this.transport = transport;
  }

  async _send(req, { allowStatus = null, timeoutMs = 1500 } = {}) {
    const cmd = req[1];
    const resp = await this.transport.exchange(req, {
      timeoutMs,
      match: (r) => r.length >= 3 && r[0] === PROTO_FB_PREFIX && r[1] === cmd,
    });
    if (resp[0] !== PROTO_FB_PREFIX || resp[1] !== cmd) {
      throw new Error(`Unexpected 0xFB reply header: [${resp[0]}, ${resp[1]}] for cmd ${cmd}`);
    }
    const status = resp[2];
    if (status !== STATUS.OK && status !== allowStatus) {
      throw new ProtoFbError(cmd, status);
    }
    return resp;
  }

  async getInfo() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.GET_INFO;
    const resp = await this._send(req);
    const buildId = getU32LE(resp, 9);
    const validLayerMasks = [];
    for (let p = 0; p < PK_MAX_PROFILES; p++) {
      validLayerMasks.push(resp[17 + p]);
    }
    return {
      protoVer: resp[3],
      keyLedCount: resp[4],
      auxLedCount: resp[5],
      layerCount: resp[6],
      profileCount: resp[7],
      maxBrightness: resp[8],
      buildId,
      buildIdHex: `0x${buildId.toString(16).toUpperCase().padStart(8, "0")}`,
      flashSizeKb: getU16LE(resp, 13),
      extCfgVer: resp[15],
      validProfileMask: resp[16],
      validLayerMasks,
    };
  }

  async getTelemetry() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.GET_TELEMETRY;
    const resp = await this._send(req);
    const cf = resp[4];
    const bf = resp[6];
    const lk = resp[16];
    return {
      pvol: resp[3],
      chargeFlags: {
        cable: (cf & (1 << 0)) !== 0,
        charging: (cf & (1 << 1)) !== 0,
        full: (cf & (1 << 2)) !== 0,
        lowVol: (cf & (1 << 3)) !== 0,
      },
      devs: resp[5],
      btFlags: {
        paired: (bf & (1 << 0)) !== 0,
        pairing: (bf & (1 << 1)) !== 0,
      },
      activeLayer: resp[7],
      defaultLayer: resp[8],
      rgbEnabled: resp[9] !== 0,
      rgbMode: resp[10],
      rgbVal: resp[11],
      uptimeMs: getU32LE(resp, 12),
      locks: {
        caps: (lk & (1 << 0)) !== 0,
        num: (lk & (1 << 1)) !== 0,
        scroll: (lk & (1 << 2)) !== 0,
        winLock: (lk & (1 << 3)) !== 0,
        nkro: (lk & (1 << 4)) !== 0,
        capsWord: (lk & (1 << 5)) !== 0,
        combos: (lk & (1 << 6)) !== 0,
      },
      rgbFlags: resp[17],
    };
  }

  async getCfg() {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.GET_CFG;
    const resp = await this._send(req);
    return decodeCfgPayload(resp, 3);
  }

  async setCfg(fields, { persist = true } = {}) {
    const req = encodeSetCfgRequest(fields, { persist });
    const resp = await this._send(req);
    return decodeCfgPayload(resp, 3);
  }

  async setRgbFlags(flags, { persist = true } = {}) {
    if (flags !== LED_FLAG_NONE && flags !== LED_FLAG_ALL) {
      throw new RangeError(`flags must be LED_FLAG_NONE (0x00) or LED_FLAG_ALL (0xFF), got ${flags}`);
    }
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.SET_RGB_FLAGS;
    req[2] = flags;
    req[3] = persist ? 1 : 0;
    const resp = await this._send(req);
    return {
      rgbFlags: resp[3],
      rgbEnabled: resp[4] !== 0,
    };
  }

  async perkeyGetLayerInfo(profile, layer) {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.PERKEY_GET_LAYER_INFO;
    req[2] = profile & 0xFF;
    req[3] = layer & 0xFF;
    const resp = await this._send(req);
    return {
      valid: resp[3] !== 0,
      layerFlags: resp[4],
      crc32: getU32LE(resp, 5),
    };
  }

  async perkeyReadChunk(profile, layer, offset, count) {
    if (count < 1 || count > PK_CHUNK_MAX_LEDS || offset + count > PK_KEY_LED_COUNT) {
      throw new RangeError(`Invalid chunk range: offset=${offset}, count=${count}`);
    }
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.PERKEY_READ_CHUNK;
    req[2] = profile & 0xFF;
    req[3] = layer & 0xFF;
    req[4] = offset & 0xFF;
    req[5] = count & 0xFF;
    const resp = await this._send(req, { allowStatus: STATUS.ERR_EMPTY });
    if (resp[2] === STATUS.ERR_EMPTY) {
      return null;
    }
    return {
      profile: resp[3],
      layer: resp[4],
      layerFlags: resp[5],
      offset: resp[6],
      count: resp[7],
      rgb: resp.slice(8, 8 + resp[7] * 3),
    };
  }

  async perkeyReadLayer(profile, layer) {
    const rgb = new Uint8Array(PK_KEY_LED_COUNT * 3);
    let layerFlags = 0;
    for (let offset = 0; offset < PK_KEY_LED_COUNT; offset += PK_CHUNK_MAX_LEDS) {
      const count = Math.min(PK_CHUNK_MAX_LEDS, PK_KEY_LED_COUNT - offset);
      const chunk = await this.perkeyReadChunk(profile, layer, offset, count);
      if (chunk === null) {
        return null;
      }
      layerFlags = chunk.layerFlags;
      rgb.set(chunk.rgb, offset * 3);
    }
    return { profile, layer, layerFlags, rgb };
  }

  async perkeyWriteChunk(profile, layer, layerFlags, offset, rgbSlice, { livePreview = false } = {}) {
    const count = rgbSlice ? Math.floor(rgbSlice.length / 3) : 0;
    if (rgbSlice && rgbSlice.length !== count * 3) {
      throw new RangeError("rgbSlice length must be a multiple of 3");
    }
    if (count > PK_CHUNK_MAX_LEDS || (count > 0 && offset + count > PK_KEY_LED_COUNT)) {
      throw new RangeError(`Invalid write chunk: offset=${offset}, count=${count}`);
    }
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.PERKEY_WRITE_CHUNK;
    req[2] = profile & 0xFF;
    req[3] = layer & 0xFF;
    req[4] = layerFlags & 0xFF;
    req[5] = offset & 0xFF;
    req[6] = count & 0xFF;
    req[7] = livePreview ? 1 : 0;
    if (count > 0) {
      req.set(rgbSlice, 8);
    }
    const resp = await this._send(req);
    return {
      profile: resp[3],
      layer: resp[4],
      offset: resp[5],
      count: resp[6],
      previewActive: resp[7] !== 0,
    };
  }

  async perkeyWriteLayer(profile, layer, layerFlags, rgb300, { livePreview = false } = {}) {
    if (!(rgb300 instanceof Uint8Array) || rgb300.length !== PK_KEY_LED_COUNT * 3) {
      throw new RangeError(`Expected 300-byte Uint8Array, got ${rgb300?.length}`);
    }
    let last = null;
    for (let offset = 0; offset < PK_KEY_LED_COUNT; offset += PK_CHUNK_MAX_LEDS) {
      const count = Math.min(PK_CHUNK_MAX_LEDS, PK_KEY_LED_COUNT - offset);
      const slice = rgb300.subarray(offset * 3, (offset + count) * 3);
      last = await this.perkeyWriteChunk(profile, layer, layerFlags, offset, slice, { livePreview });
    }
    return last;
  }

  async perkeyPreviewHeartbeat(profile, layer, layerFlags) {
    return this.perkeyWriteChunk(profile, layer, layerFlags, 0, null, { livePreview: true });
  }

  async perkeyExitPreview(profile = 0, layer = 0, layerFlags = 0) {
    return this.perkeyWriteChunk(profile, layer, layerFlags, 0, null, { livePreview: false });
  }

  async perkeyCommit(profile, layer, { layerFlags = null, rgb300 = null, expectedCrc32 = 0 } = {}) {
    let crc = expectedCrc32 >>> 0;
    if (crc === 0 && layerFlags !== null && rgb300 !== null) {
      crc = perkeyLayerCrc32(layerFlags, rgb300);
    }
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.PERKEY_COMMIT;
    req[2] = profile & 0xFF;
    req[3] = layer & 0xFF;
    putU32LE(req, 4, crc);
    const resp = await this._send(req, { timeoutMs: 3000 });
    return {
      profile: resp[3],
      layer: resp[4],
      crc32: getU32LE(resp, 5),
      validLayerMask: resp[9],
    };
  }

  async perkeyErase(profile, layer) {
    const req = new Uint8Array(REPORT_SIZE);
    req[0] = PROTO_FB_PREFIX;
    req[1] = CMD.PERKEY_ERASE;
    req[2] = profile & 0xFF;
    req[3] = layer & 0xFF;
    const resp = await this._send(req, { timeoutMs: 3000 });
    return {
      profile: resp[3],
      layer: resp[4],
      validLayerMask: resp[5],
    };
  }
}
