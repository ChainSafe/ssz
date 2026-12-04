import {describe, expect, it} from "vitest";
import {BitArray, BitVectorType} from "../../../../src/index.ts";
import {runViewTestMutation} from "../runViewTestMutation.ts";

runViewTestMutation({
  type: new BitVectorType(4),
  mutations: [
    {
      id: "Set one bit",
      valueBefore: fromNum(4, 0b0000),
      valueAfter: fromNum(4, 0b0010),
      fn: (tv) => {
        tv.set(1, true);
      },
    },
    {
      id: "Unset one bit",
      valueBefore: fromNum(4, 0b1111),
      valueAfter: fromNum(4, 0b1101),
      fn: (tv) => {
        tv.set(1, false);
      },
    },
    {
      id: "Set all bits",
      valueBefore: fromNum(4, 0b0000),
      valueAfter: fromNum(4, 0b1111),
      fn: (tv) => {
        for (let i = 0; i < 4; i++) tv.set(i, true);
      },
    },
    {
      id: "Unset all bits",
      valueBefore: fromNum(4, 0b1111),
      valueAfter: fromNum(4, 0b0000),
      fn: (tv) => {
        for (let i = 0; i < 4; i++) tv.set(i, false);
      },
    },
    {
      id: "Switch bits",
      valueBefore: fromNum(4, 0b0100),
      valueAfter: fromNum(4, 0b0010),
      fn: (tv) => {
        tv.set(2, false);
        tv.set(1, true);
      },
    },
    {
      id: "mergeOrWith",
      valueBefore: fromNum(4, 0b0101),
      valueAfter: fromNum(4, 0b0111),
      fn: (tv) => {
        tv.mergeOrWith(fromNum(4, 0b0011));
      },
    },
  ],
});

describe("BitVector batchHashTreeRoot", () => {
  const sszType = new BitVectorType(4);
  const value = fromNum(4, 0b0010);
  const expectedRoot = sszType.toView(value).hashTreeRoot();

  it("fresh ViewDU", () => {
    expect(sszType.toViewDU(value).batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("set then batchHashTreeRoot", () => {
    const viewDU = sszType.toViewDU(fromNum(4, 0b0011));
    viewDU.set(0, false);
    expect(sszType.toViewDU(value).batchHashTreeRoot()).toEqual(expectedRoot);
  });
});

function fromNum(bitLen: number, num: number): BitArray {
  const bitArray = BitArray.fromBitLen(bitLen);
  for (let i = 0; i < bitLen; i++) {
    const mask = 1 << i;
    if ((num & mask) === mask) bitArray.set(i, true);
  }
  return bitArray;
}
