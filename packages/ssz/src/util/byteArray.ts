import {ByteVector} from "../interface.ts";

// Caching this info costs about ~1000 bytes and speeds up toHexString() by x6
const hexByByte = new Array<string>(256);

/** Wrapper to select Uint8Array.slice or Uint8Array.subarray */
export function slice(data: Uint8Array, start?: number, end?: number, reuseBytes?: boolean): Uint8Array {
  // Buffer.prototype.slice does not copy memory, force use Uint8Array.prototype.slice https://github.com/nodejs/node/issues/28087
  // - Uint8Array.prototype.slice: Copy memory, safe to mutate
  // - Buffer.prototype.slice: Does NOT copy memory, mutation affects both views
  // We could ensure that all Buffer instances are converted to Uint8Array before calling value_deserializeFromBytes
  // However doing that in a browser friendly way is not easy. Downstream code uses `Uint8Array.prototype.slice.call`
  // to ensure Buffer.prototype.slice is never used. Unit tests also test non-mutability.
  return reuseBytes
    ? Uint8Array.prototype.subarray.call(data, start, end)
    : Uint8Array.prototype.slice.call(data, start, end);
}

export function toHexString(bytes: Uint8Array | ByteVector): string {
  // The loop is faster for short values
  if (typeof Buffer !== "undefined" && bytes.length >= 16 && bytes instanceof Uint8Array) {
    // Copy the bytes, the first access to `bytes.buffer` is slow for small arrays
    return `0x${Buffer.from(bytes).toString("hex")}`;
  }

  let hex = "0x";
  for (const byte of bytes) {
    if (!hexByByte[byte]) {
      hexByByte[byte] = byte < 16 ? `0${byte.toString(16)}` : byte.toString(16);
    }
    hex += hexByByte[byte];
  }
  return hex;
}

function hexCharCodeToNibble(code: number): number {
  if (code >= 48 && code <= 57) return code - 48; // 0-9
  if (code >= 97 && code <= 102) return code - 87; // a-f
  if (code >= 65 && code <= 70) return code - 55; // A-F
  throw new Error(`hex string contains non-hex character code ${code}`);
}

export function fromHexString(hex: string): Uint8Array {
  if (typeof hex !== "string") {
    throw new Error(`hex argument type ${typeof hex} must be of type string`);
  }

  if (hex.startsWith("0x")) {
    hex = hex.slice(2);
  }

  if (hex.length % 2 !== 0) {
    throw new Error(`hex string length ${hex.length} must be multiple of 2`);
  }

  const byteLen = hex.length / 2;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    // parseInt() silently ignores invalid characters: parseInt("zz", 16) is NaN,
    // which becomes 0 when stored into a Uint8Array, and parseInt("1g", 16) is 1,
    // keeping only the valid digit. Check each character while decoding instead
    // of a separate validation pass, and reject non-hex input rather than
    // decoding it as zero bytes.
    const high = hexCharCodeToNibble(hex.charCodeAt(i * 2));
    const low = hexCharCodeToNibble(hex.charCodeAt(i * 2 + 1));
    bytes[i] = (high << 4) | low;
  }
  return bytes;
}

export function byteArrayEquals(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
