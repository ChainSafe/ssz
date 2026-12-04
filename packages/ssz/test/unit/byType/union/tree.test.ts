import {describe, expect, it} from "vitest";
import {
  BitArray,
  BitListType,
  ByteListType,
  ContainerType,
  ListBasicType,
  NoneType,
  UintNumberType,
  UnionType,
  ValueOf,
  toHexString,
} from "../../../../src/index.ts";

const byteType = new UintNumberType(1);
const noneType = new NoneType();

describe("Union view tests", () => {
  // Not using runViewTestMutation because the View of Union is a value
  it("Convert to view and back", () => {
    const type = new UnionType([noneType, byteType]);
    const value: ValueOf<typeof type> = {selector: 1, value: 5};
    const root = type.hashTreeRoot(value);

    const view = type.toView(value);
    const viewDU = type.toViewDU(value);

    expect(toHexString(type.commitView(view).root)).equals(toHexString(root));
    expect(toHexString(type.commitViewDU(viewDU).root)).equals(toHexString(root));
  });
});

describe("Union tree serialization", () => {
  const uint16Type = new UintNumberType(2);
  const type = new UnionType([
    noneType,
    uint16Type,
    new ContainerType({a: byteType, b: uint16Type}),
    new ByteListType(10),
    new ListBasicType(uint16Type, 4),
    new BitListType(8),
    new ContainerType({a: byteType, b: new ByteListType(10)}),
  ]);
  const Outer = new ContainerType({x: byteType, u: type});

  const values: {id: string; value: ValueOf<typeof type>}[] = [
    {id: "None", value: {selector: 0, value: null}},
    {id: "Uint16", value: {selector: 1, value: 5}},
    {id: "Fixed Container", value: {selector: 2, value: {a: 1, b: 2}}},
    {id: "ByteList", value: {selector: 3, value: Uint8Array.from([1, 2, 3])}},
    {id: "ListBasic", value: {selector: 4, value: [1, 2]}},
    {id: "BitList", value: {selector: 5, value: BitArray.fromBoolArray([true, false, true])}},
    {id: "Variable Container", value: {selector: 6, value: {a: 1, b: Uint8Array.from([1, 2, 3])}}},
  ];

  for (const {id, value} of values) {
    it(`${id} - tree_serializedSize`, () => {
      expect(type.tree_serializedSize(type.value_toTree(value))).equals(type.serialize(value).length);
    });

    it(`${id} - parent Container View and ViewDU serialize`, () => {
      const outerValue = {x: 1, u: value};
      const serialized = toHexString(Outer.serialize(outerValue));
      expect(toHexString(Outer.toView(outerValue).serialize())).equals(serialized);
      expect(toHexString(Outer.toViewDU(outerValue).serialize())).equals(serialized);
    });
  }
});
