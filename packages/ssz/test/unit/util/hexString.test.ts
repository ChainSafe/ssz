import {describe, expect, it} from "vitest";
import {ByteVectorType, fromHexString, toHexString} from "../../../src/index.ts";

describe("util / byteArray / toHexString + fromHexString", () => {
  const testCases: string[] = [
    "0x",
    "0x00",
    "0xffffffff",
    "0xe7299fdb3fb238c05e5b57bb8f4380f0d7c4dacc991f3876976e6e46559389ef",
  ];

  for (const hex of testCases) {
    it(hex, () => {
      const bytes = fromHexString(hex);
      const hexRes = toHexString(bytes);
      expect(hexRes).to.equal(hex);
    });
  }

  it("fromHexString throw for non hex string", () => {
    expect(() => fromHexString(new Uint8Array() as unknown as string)).toThrow();
  });

  it("fromHexString throw for odd hex string", () => {
    expect(() => fromHexString("0x1")).toThrow();
  });
  // https://github.com/ChainSafe/ssz/issues/584
  // parseInt() used to decode these as zero bytes instead of throwing
  const invalidHexStrings: string[] = [
    "0xzzzz", // all characters invalid
    "0x1g2-", // valid first digit, invalid second digit in each pair
    "0x1gzz",
    "0xnothex!!",
    "0xqqqq",
    "0x00gg",
  ];

  for (const hex of invalidHexStrings) {
    it(`fromHexString throw for non-hex string ${hex}`, () => {
      expect(() => fromHexString(hex)).toThrow(/non-hex/);
    });
  }

  it("ByteVectorType.fromJson throw for non-hex string", () => {
    expect(() => new ByteVectorType(2).fromJson("0xzzzz")).toThrow(/non-hex/);
  });

  // Upper and mixed case input must still decode, and toHexString() normalizes it
  it("fromHexString decodes mixed-case hex string", () => {
    expect(toHexString(fromHexString("0xAbCdEf"))).to.equal("0xabcdef");
  });
});
