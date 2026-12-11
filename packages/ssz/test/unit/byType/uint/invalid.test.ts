import {describe, expect, it} from "vitest";
import {ContainerType, UintBigintType, UintNumberType} from "../../../../src/index.ts";
import {UintNumberByteLen, uintBigintByteLens, uintNumberByteLens} from "../../../../src/type/uint.ts";
import {InvalidValue, runTypeTestInvalid} from "../runTypeTestInvalid.ts";

for (const byteLen of uintNumberByteLens) {
  const outOfRange: InvalidValue[] =
    byteLen < 8
      ? [
          {id: "Over max - string", json: String(2 ** (byteLen * 8))},
          {id: "Over max - number", json: 2 ** (byteLen * 8)},
        ]
      : [];
  runTypeTestInvalid({
    type: new UintNumberType(byteLen),
    values: [
      // error is empty because struct and tree throw different errors
      {id: "Empty", serialized: ""},
      {id: "Too long", serialized: "00".repeat(byteLen + 1)},
      {id: "Negative - string", json: "-1"},
      {id: "Negative - number", json: -1},
      {id: "Negative - bigint", json: BigInt(-1)},
      {id: "Not an integer", json: 1.5},
      {id: "NaN number", json: Number.NaN},
      ...outOfRange,
    ],
  });
}

for (const byteLen of uintBigintByteLens) {
  runTypeTestInvalid({
    type: new UintBigintType(byteLen),
    values: [
      // error is empty because struct and tree throw different errors
      {id: "Empty", serialized: ""},
      {id: "Too long", serialized: "00".repeat(byteLen + 1)},
      {id: "Negative", json: "-1"},
      {id: "Over max", json: (BigInt(2) ** BigInt(byteLen * 8)).toString()},
    ],
  });
}

const invalidValuesForNumberAndBigint: InvalidValue[] = [
  {id: "Object", json: {}},
  {id: "Array", json: []},
  {id: "null", json: null},
  {id: "Object stringified", json: JSON.stringify({})},
];

const serializedOverMaxSafeInteger = "Invalid serialized number > MAX_SAFE_INTEGER";

runTypeTestInvalid({
  type: new UintNumberType(8),
  values: [
    {id: "Trailing junk", json: "10abc"},
    {id: "Number over Number.MAX_SAFE_INTEGER", json: String(Number.MAX_SAFE_INTEGER * 2)},
    {id: "BigInt over Number.MAX_SAFE_INTEGER", json: BigInt(Number.MAX_SAFE_INTEGER * 2)},
    {id: "Number over Number.MAX_SAFE_INTEGER - number", json: 2 ** 53},
    {id: "Infinity", json: Infinity},
    {id: "Serialized 2^53", serialized: "0x0000000000002000", error: serializedOverMaxSafeInteger},
    {id: "Serialized 2^64-2", serialized: "0xfeffffffffffffff", error: serializedOverMaxSafeInteger},
    {id: "Serialized 2^64-1", serialized: "0xffffffffffffffff", error: serializedOverMaxSafeInteger},
    ...invalidValuesForNumberAndBigint,
  ],
});

runTypeTestInvalid({
  type: new UintNumberType(8, {clipInfinity: true}),
  values: [
    {id: "Number over Number.MAX_SAFE_INTEGER - number", json: 2 ** 53},
    {id: "Serialized 2^53", serialized: "0x0000000000002000", error: serializedOverMaxSafeInteger},
    {id: "Serialized 2^64-2", serialized: "0xfeffffffffffffff", error: serializedOverMaxSafeInteger},
  ],
});

runTypeTestInvalid({
  type: new ContainerType({a: new UintNumberType(8), b: new UintNumberType(8, {clipInfinity: true})}),
  values: [
    {id: "Field a 2^64-2", serialized: "0xfeffffffffffffff0000000000000000", error: serializedOverMaxSafeInteger},
    {id: "Field b 2^64-2", serialized: "0x0000000000000000feffffffffffffff", error: serializedOverMaxSafeInteger},
  ],
});

runTypeTestInvalid({
  type: new UintBigintType(8),
  values: invalidValuesForNumberAndBigint,
});

// Invalid types at constructor time

describe("Invalid UintType at constructor", () => {
  it("UintNumberType odd byteLen", () => {
    expect(() => new UintNumberType(3 as UintNumberByteLen)).toThrow();
  });
  it("UintNumberType byteLen > 8", () => {
    expect(() => new UintNumberType(16 as UintNumberByteLen)).toThrow();
  });
  it("UintBigintType odd byteLen", () => {
    expect(() => new UintBigintType(3 as UintNumberByteLen)).toThrow();
  });
  it("UintBigintType byteLen > 8", () => {
    expect(() => new UintBigintType(64 as UintNumberByteLen)).toThrow();
  });
});
