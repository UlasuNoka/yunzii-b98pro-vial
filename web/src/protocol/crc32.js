// Standard IEEE 802.3 CRC32 (poly 0xEDB88320, init 0xFFFFFFFF, final XOR 0xFFFFFFFF).
// Matches keyboards/hfdkb/si2911/common/perkey.c byte-for-byte.

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let b = 0; b < 8; b++) {
    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC32_TABLE[i] = c >>> 0;
}

/**
 * Compute IEEE 802.3 CRC32 over a Uint8Array or array of byte values.
 * @param {Uint8Array|number[]} bytes
 * @returns {number} unsigned 32-bit integer
 */
export function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Compute Per-Key layer CRC32 over 301 bytes: [layerFlags (1 B) || rgb (300 B)].
 * @param {number} layerFlags
 * @param {Uint8Array} rgb300
 * @returns {number}
 */
export function perkeyLayerCrc32(layerFlags, rgb300) {
  if (!(rgb300 instanceof Uint8Array) || rgb300.length !== 300) {
    throw new RangeError(`Expected 300-byte Uint8Array, got ${rgb300?.length}`);
  }
  const buf = new Uint8Array(301);
  buf[0] = layerFlags & 0xFF;
  buf.set(rgb300, 1);
  return crc32(buf);
}
