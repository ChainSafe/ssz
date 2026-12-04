import {describe, expect, it} from "vitest";
import {
  BitArray,
  BitListType,
  ByteListType,
  ContainerType,
  ListBasicType,
  OptionalType,
  Type,
  UintNumberType,
  ValueOf,
  toHexString,
} from "../../../../src/index.ts";

const byteType = new UintNumberType(1);
const SimpleObject = new ContainerType({
  b: byteType,
  a: byteType,
});

describe("Optional view tests", () => {
  // TODO: implement

  it.skip("optional simple type", () => {
    const type = new OptionalType(byteType);
    const value: ValueOf<typeof type> = 9;
    const root = type.hashTreeRoot(value);

    const view = type.toView(value);
    const viewDU = type.toViewDU(value);

    expect(toHexString(type.commitView(view).root)).equals(toHexString(root));
    expect(toHexString(type.commitViewDU(viewDU).root)).equals(toHexString(root));
  });

  // TODO: implement

  it.skip("optional composite type", () => {
    const type = new OptionalType(SimpleObject);
    const value: ValueOf<typeof type> = {a: 9, b: 11};
    const root = type.hashTreeRoot(value);

    const view = type.toView(value);
    const viewDU = type.toViewDU(value);

    expect(toHexString(type.commitView(view).root)).equals(toHexString(root));
    expect(toHexString(type.commitViewDU(viewDU).root)).equals(toHexString(root));
  });
});

describe("Optional tree serialization", () => {
  const uint16Type = new UintNumberType(2);

  const values: {id: string; type: OptionalType<Type<unknown>>; value: unknown}[] = [
    {id: "null", type: new OptionalType(new ByteListType(10)), value: null},
    {id: "Uint16", type: new OptionalType(uint16Type), value: 5},
    {id: "Fixed Container", type: new OptionalType(SimpleObject), value: {a: 9, b: 11}},
    {id: "ByteList", type: new OptionalType(new ByteListType(10)), value: Uint8Array.from([1, 2, 3])},
    {id: "ListBasic", type: new OptionalType(new ListBasicType(uint16Type, 4)), value: [1, 2]},
    {id: "BitList", type: new OptionalType(new BitListType(8)), value: BitArray.fromBoolArray([true, false, true])},
    {
      id: "Variable Container",
      type: new OptionalType(new ContainerType({a: byteType, b: new ByteListType(10)})),
      value: {a: 1, b: Uint8Array.from([1, 2, 3])},
    },
  ];

  for (const {id, type, value} of values) {
    it(`${id} - tree_serializedSize`, () => {
      expect(type.tree_serializedSize(type.value_toTree(value))).equals(type.serialize(value).length);
    });

    it(`${id} - parent Container View and ViewDU serialize`, () => {
      const Outer = new ContainerType({x: byteType, o: type});
      const outerValue = {x: 1, o: value};
      const serialized = toHexString(Outer.serialize(outerValue));
      expect(toHexString(Outer.toView(outerValue).serialize())).equals(serialized);
      expect(toHexString(Outer.toViewDU(outerValue).serialize())).equals(serialized);
    });
  }
});
