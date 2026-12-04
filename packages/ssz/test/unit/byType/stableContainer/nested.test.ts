import {describe, expect, it} from "vitest";
import {
  BitArray,
  ByteListType,
  ContainerType,
  ListCompositeType,
  OptionalType,
  ProfileType,
  StableContainerType,
  UintNumberType,
} from "../../../../src/index.ts";

const uint8 = new UintNumberType(1);
const bytes8 = new ByteListType(8);

// Both types have a variable-size field, so deserialization reads offsets.
// When they are nested, their serialized bytes do not start at offset 0.
const stableContainer = new StableContainerType({x: new OptionalType(uint8), y: new OptionalType(bytes8)}, 4);
const profile = new ProfileType(
  {x: uint8, y: new OptionalType(bytes8)},
  BitArray.fromBoolArray([true, true, false, false])
);

describe("StableContainer and Profile with variable-size fields at a non-zero offset", () => {
  for (const type of [stableContainer, profile] as const) {
    const value = {x: 7, y: Uint8Array.from([1, 2, 3])};

    it(`${type.typeName} inside a Container`, () => {
      const outer = new ContainerType({a: uint8, s: type});
      const outerValue = {a: 9, s: value};
      const serialized = outer.serialize(outerValue);

      expect(outer.toJson(outer.deserialize(serialized))).toEqual(outer.toJson(outerValue));
      expect(outer.toJson(outer.deserializeToViewDU(serialized).toValue())).toEqual(outer.toJson(outerValue));
    });

    it(`${type.typeName} inside a List`, () => {
      const list = new ListCompositeType(type, 4);
      const listValue = [value, {x: 1, y: Uint8Array.from([4])}];
      const serialized = list.serialize(listValue);

      expect(list.toJson(list.deserialize(serialized))).toEqual(list.toJson(listValue));
      expect(list.toJson(list.deserializeToViewDU(serialized).toValue())).toEqual(list.toJson(listValue));
    });
  }
});
