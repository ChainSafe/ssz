import {describe, expect, it} from "vitest";
import {ByteVectorType, NoneType, UintNumberType, UnionType} from "../../../../src/index.ts";

describe("UnionType JSON", () => {
  const type = new UnionType([new NoneType(), new ByteVectorType(4), new UintNumberType(2)]);

  it.each([
    {json: {selector: 0, value: null}, value: {selector: 0, value: null}},
    {json: {selector: 1, value: "0x01020304"}, value: {selector: 1, value: new Uint8Array([1, 2, 3, 4])}},
    {json: {selector: 2, value: "7"}, value: {selector: 2, value: 7}},
  ])("parses and round-trips selector $json.selector", ({json, value}) => {
    const parsed = type.fromJson(json);
    expect(parsed).toEqual(value);
    expect(type.toJson(parsed)).toEqual(json);
    expect(type.deserialize(type.serialize(parsed))).toEqual(value);
  });
});
