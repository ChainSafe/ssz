import {describe, expect, it} from "vitest";
import {BooleanType} from "../../../../src/index.ts";
import {runTypeTestInvalid} from "../runTypeTestInvalid.ts";

runTypeTestInvalid({
  type: new BooleanType(),
  values: [
    {id: "Over 1", serialized: "0x02"},
    {id: "Max byte", serialized: "0xff"},
    {id: "Longer than 1 byte", serialized: "0x0001"},

    {id: "Number", json: 1},
    {id: "String 'true'", json: "true"},
    {id: "Object", json: {}},
    {id: "Array", json: []},
    {id: "null", json: null},
    {id: "Object stringified", json: JSON.stringify({})},
  ],
});

describe("BooleanType.serialize rejects non-booleans (#577)", () => {
  const booleanType = new BooleanType();

  for (const value of [1, 0, "true", null, undefined, {}, []] as unknown[]) {
    it(`rejects ${String(value)}`, () => {
      expect(() => booleanType.serialize(value as boolean)).toThrow(/Boolean: invalid value type/);
    });
  }
});
