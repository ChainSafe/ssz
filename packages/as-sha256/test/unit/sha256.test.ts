import {Buffer} from "node:buffer";
import {createHash} from "node:crypto";
import {describe, expect, it} from "vitest";
import {SHA256, digest} from "../../src/index.ts";

function makeBytes(length: number, seed = 0): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = (i * 31 + seed * 17 + 7) & 0xff;
  }
  return bytes;
}

function sha256Hex(chunks: Uint8Array[]): string {
  const hash = createHash("sha256");
  for (const chunk of chunks) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

describe("SHA256 streaming", () => {
  for (const useSimd of [true, false]) {
    describe(useSimd ? "with SIMD" : "without SIMD", () => {
      it("matches node crypto when crossing a 64-byte block boundary from a partial buffer", () => {
        const chunk1 = new Uint8Array(10).fill(0x61);
        const chunk2 = new Uint8Array(60).fill(0x62);
        const combined = Buffer.concat([chunk1, chunk2]);

        const expected = "9e130a0e4f40e6ff7019f956f6e78cadb960fe98d300e45f7472fd92708f0db9";
        expect(sha256Hex([combined])).to.equal(expected);
        expect(toHex(digest(combined))).to.equal(expected);
        expect(toHex(new SHA256(useSimd).init().update(combined).final())).to.equal(expected);
        expect(toHex(new SHA256(useSimd).init().update(chunk1).update(chunk2).final())).to.equal(expected);
      });

      it("works without explicit init() on a fresh instance", () => {
        const chunk1 = makeBytes(19, 1);
        const chunk2 = makeBytes(97, 2);
        const expected = sha256Hex([chunk1, chunk2]);
        expect(toHex(new SHA256(useSimd).update(chunk1).update(chunk2).final())).to.equal(expected);
      });

      it("handles every partial buffer length (1..63) crossing block and INPUT_LENGTH boundaries", () => {
        const sha = new SHA256(useSimd);
        const full = makeBytes(700, 3);

        for (let mLen = 1; mLen < 64; mLen++) {
          const needed = 64 - mLen;
          const chunk2Lengths = [
            0,
            needed - 1,
            needed,
            needed + 1,
            needed + 63,
            needed + 64,
            needed + 65,
            needed + 129,
            needed + 513,
          ];

          for (const len2 of chunk2Lengths) {
            const c1 = full.subarray(0, mLen);
            const c2 = full.subarray(mLen, mLen + len2);
            const expected = sha256Hex([c1, c2]);
            const actual = toHex(sha.init().update(c1).update(c2).final());
            expect(actual).to.equal(expected, `Mismatch for mLen=${mLen}, len2=${len2}`);
          }
        }
      });

      it("handles two-chunk splits across block, padding, and INPUT_LENGTH boundaries", () => {
        const sha = new SHA256(useSimd);
        const full = makeBytes(1200, 5);
        const lengths = [
          0, 1, 2, 7, 10, 31, 32, 55, 56, 57, 62, 63, 64, 65, 119, 120, 127, 128, 129, 511, 512, 513, 600,
        ];

        for (const len1 of lengths) {
          for (const len2 of lengths) {
            const c1 = full.subarray(0, len1);
            const c2 = full.subarray(len1, len1 + len2);
            const expected = sha256Hex([c1, c2]);
            const actual = toHex(sha.init().update(c1).update(c2).final());
            expect(actual).to.equal(expected, `Mismatch for len1=${len1}, len2=${len2}`);
          }
        }
      });

      it("handles byte-by-byte streaming for lengths 0..200", () => {
        const sha = new SHA256(useSimd);
        const full = makeBytes(200, 11);

        for (let totalLen = 0; totalLen <= 200; totalLen++) {
          sha.init();
          for (let i = 0; i < totalLen; i++) {
            sha.update(full.subarray(i, i + 1));
          }
          const actual = toHex(sha.final());
          const expected = sha256Hex([full.subarray(0, totalLen)]);
          expect(actual).to.equal(expected, `Mismatch for byte-by-byte totalLen=${totalLen}`);
        }
      });

      it("handles multi-chunk streaming with empty chunks and > INPUT_LENGTH chunks", () => {
        const sha = new SHA256(useSimd);
        const chunkSizes = [0, 10, 0, 600, 0, 3, 512, 513, 17, 1025, 0, 63, 64, 65, 0, 55, 56, 1, 1500, 0];
        const total = chunkSizes.reduce((acc, n) => acc + n, 0);
        const full = makeBytes(total, 19);

        sha.init();
        let offset = 0;
        for (const size of chunkSizes) {
          sha.update(full.subarray(offset, offset + size));
          offset += size;
        }

        expect(toHex(sha.final())).to.equal(sha256Hex([full]));
      });

      it("handles deterministic pseudo-random multi-chunk splits up to 4096 bytes", () => {
        const sha = new SHA256(useSimd);
        let state = 0x12345678;
        const nextRand = (max: number): number => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return (state >>> 16) % max;
        };

        for (let trial = 0; trial < 50; trial++) {
          const totalLen = nextRand(4097);
          const full = makeBytes(totalLen, trial);
          sha.init();
          let offset = 0;
          while (offset < totalLen) {
            if (nextRand(10) === 0) {
              sha.update(full.subarray(offset, offset));
            }
            const maxStep = Math.min(totalLen - offset, nextRand(2) === 0 ? 128 : 1200);
            const step = 1 + nextRand(maxStep);
            sha.update(full.subarray(offset, offset + step));
            offset += step;
          }
          const actual = toHex(sha.final());
          const expected = sha256Hex([full]);
          expect(actual).to.equal(expected, `Mismatch on trial=${trial}, totalLen=${totalLen}`);
        }
      });

      it("handles Uint8Array subarrays with non-zero byteOffset", () => {
        const backing = makeBytes(2000, 29);
        const c1 = backing.subarray(13, 13 + 37);
        const c2 = backing.subarray(100, 100 + 700);
        const c3 = backing.subarray(950, 950 + 64);

        const expected = sha256Hex([c1, c2, c3]);
        const actual = toHex(new SHA256(useSimd).init().update(c1).update(c2).update(c3).final());
        expect(actual).to.equal(expected);
      });

      it("does not leak state when reusing an instance across init() calls", () => {
        const sha = new SHA256(useSimd);
        const inputs = [
          [makeBytes(10, 1), makeBytes(60, 2)],
          [makeBytes(0, 0)],
          [makeBytes(55, 3)],
          [makeBytes(56, 4)],
          [makeBytes(63, 5), makeBytes(64, 6), makeBytes(1, 7)],
          [makeBytes(1200, 8)],
          [makeBytes(17, 9)],
        ];

        for (const [idx, chunks] of inputs.entries()) {
          sha.init();
          for (const chunk of chunks) {
            sha.update(chunk);
          }
          expect(toHex(sha.final())).to.equal(sha256Hex(chunks), `Mismatch on reuse cycle ${idx}`);
        }
      });

      it("ignores zero and negative dataLength on low-level ctx.update", () => {
        const sha = new SHA256(useSimd);
        const c1 = makeBytes(10, 41);
        const c2 = makeBytes(60, 42);
        sha.init().update(c1);
        sha.ctx.update(sha.ctx.input.value, 0);
        sha.ctx.update(sha.ctx.input.value, -1);
        sha.ctx.update(sha.ctx.input.value, -64);
        sha.update(c2);
        expect(toHex(sha.final())).to.equal(sha256Hex([c1, c2]));
      });
    });
  }

  it("default constructor streams accurately", () => {
    const chunk1 = new Uint8Array(10).fill(0x61);
    const chunk2 = new Uint8Array(60).fill(0x62);
    expect(toHex(new SHA256().init().update(chunk1).update(chunk2).final())).to.equal(sha256Hex([chunk1, chunk2]));
  });
});
