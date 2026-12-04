import {createHash} from "node:crypto";
import {Tree, zeroNode} from "@chainsafe/persistent-merkle-tree";
import {describe, expect, it} from "vitest";
import {
  BitArray,
  BitListType,
  BitVectorType,
  BooleanType,
  ByteListType,
  ByteVectorType,
  ContainerNodeStructType,
  ContainerType,
  ListBasicType,
  ListCompositeType,
  NoneType,
  OptionalType,
  ProfileType,
  StableContainerType,
  UnionType,
  ValueOf,
  VectorBasicType,
  VectorCompositeType,
  toHexString,
} from "../../../../src/index.ts";
import {byteType, uint64NumInfType, uint64NumType} from "../../../utils/primitiveTypes.ts";
import {runViewTestMutation} from "../runViewTestMutation.ts";

// Test both ContainerType, ContainerNodeStructType only if
// - All fields are immutable

// TODO: different activeFields

runViewTestMutation({
  // Use Number64UintType and NumberUintType to test they work the same
  type: new ProfileType({a: uint64NumInfType, b: uint64NumInfType}, BitArray.fromBoolArray([false, true, true, false])),
  mutations: [
    {
      id: "set basic",
      valueBefore: {a: 1, b: 2},
      valueAfter: {a: 10, b: 2},
      fn: (tv) => {
        tv.a = 10;
      },
    },
    {
      id: "set basic x2",
      valueBefore: {a: 1, b: 2},
      valueAfter: {a: 10, b: 20},
      fn: (tv) => {
        tv.a = 10;
        tv.b = 20;
      },
    },
    // Test that reading a uin64 value that spans two hashObject h values works
    // the same with Number64UintType and NumberUintType
    {
      id: "swap props",
      valueBefore: {a: 0xffffffff + 1, b: 0xffffffff + 2},
      valueAfter: {a: 0xffffffff + 2, b: 0xffffffff + 1},
      fn: (tv) => {
        const a = tv.a;
        const b = tv.b;
        tv.a = b;
        tv.b = a;
      },
    },
  ],
});

const containerUintsType = new ProfileType(
  {a: uint64NumInfType, b: uint64NumInfType},
  BitArray.fromBoolArray([false, true, true, false])
);

runViewTestMutation({
  type: containerUintsType,
  treeViewToStruct: (tv) => ({a: tv.a, b: tv.b}),
  mutations: [
    {
      id: "set all properties",
      valueBefore: {a: 1, b: 2},
      valueAfter: {a: 10, b: 20},
      fn: (tv) => {
        tv.a = 10;
        tv.b = 21;
        // Change twice on purpose to trigger a branch in set basic
        tv.b = 20;
      },
    },
  ],
});

const byte32 = new ByteVectorType(32);
const containerBytesType = new ProfileType({a: byte32, b: byte32}, BitArray.fromBoolArray([false, true, true, false]));
const rootOf = (i: number): Buffer => Buffer.alloc(32, i);

runViewTestMutation({
  type: containerBytesType,
  treeViewToStruct: (tv) => ({a: tv.a, b: tv.b}),
  mutations: [
    {
      id: "set all properties",
      valueBefore: {a: rootOf(1), b: rootOf(2)},
      valueAfter: {a: rootOf(3), b: rootOf(4)},
      fn: (tv) => {
        tv.a = rootOf(3);
        tv.b = rootOf(4);
      },
    },
  ],
});

const profileUint64 = new ProfileType({a: uint64NumType}, BitArray.fromBoolArray([false, true, false, false]));

describe(`${profileUint64.typeName} drop caches`, () => {
  it("Make some changes then get previous value", () => {
    const view = profileUint64.defaultViewDU();
    const bytesBefore = toHexString(view.serialize());

    // Make changes to view and clone them to new view
    view.a = 1;
    view.clone();

    const bytesAfter = toHexString(view.serialize());
    expect(bytesAfter).to.equal(bytesBefore, "view retained changes");
  });
});

// Test only ContainerType if
// - Some fields are mutable

const list8Uint64NumInfType = new ListBasicType(uint64NumInfType, 8);

runViewTestMutation({
  type: new ProfileType(
    {a: uint64NumInfType, b: uint64NumInfType, list: list8Uint64NumInfType},
    BitArray.fromBoolArray([false, true, true, true])
  ),
  mutations: [
    {
      id: "set composite entire list",
      valueBefore: {a: 1, b: 2, list: []},
      valueAfter: {a: 1, b: 2, list: [10, 20]},
      fn: (tv) => {
        tv.list = list8Uint64NumInfType.toViewDU([10, 20]);
      },
    },
    {
      id: "set composite list with push",
      valueBefore: {a: 1, b: 2, list: []},
      valueAfter: {a: 1, b: 2, list: [10, 20]},
      fn: (tv) => {
        tv.list.push(10);
        tv.list.push(20);
      },
    },
    // Test that keeping a reference to `list` and pushing twice mutates the original tv value
    {
      id: "set composite list with push and reference",
      valueBefore: {a: 1, b: 2, list: []},
      valueAfter: {a: 1, b: 2, list: [10, 20]},
      fn: (tv) => {
        const list = tv.list;
        list.push(10);
        list.push(20);
      },
    },
  ],
});

const containerUint64 = new ProfileType({a: uint64NumType}, BitArray.fromBoolArray([false, true, false, false]));
const listOfContainers = new ListCompositeType(containerUint64, 4);

runViewTestMutation({
  // Ensure mutations of child array are commited
  type: new ContainerType({list: listOfContainers}),
  treeViewToStruct: (tv) => {
    const listArr: ValueOf<typeof listOfContainers> = [];
    for (let i = 0; i < tv.list.length; i++) {
      const item = tv.list.get(i);
      listArr.push({a: item.a});
    }
    return {list: listArr};
  },
  mutations: [
    {
      id: "Push two values",
      valueBefore: {list: []},
      valueAfter: {list: [{a: 1}, {a: 2}]},
      fn: (tv) => {
        tv.list.push(containerUint64.toViewDU({a: 1}));
        tv.list.push(containerUint64.toViewDU({a: 2}));
      },
    },
  ],
});

// to test new the VietDU.serialize() implementation for different types
const mixedContainer = new ProfileType(
  {
    // a basic type
    a: uint64NumType,
    // a list basic type
    b: new ListBasicType(uint64NumType, 10),
    // a list composite type
    c: new ListCompositeType(new ContainerType({a: uint64NumInfType, b: uint64NumInfType}), 10),
    // embedded container type
    d: new ContainerType({a: uint64NumInfType}),
    // a union type, cannot mutate through this test
    e: new UnionType([new NoneType(), uint64NumInfType]),
  },
  BitArray.fromBoolArray([false, true, true, false, true, true, true, false])
);

runViewTestMutation({
  type: mixedContainer,
  mutations: [
    {
      id: "increase by 1",
      valueBefore: {a: 10, b: [0, 1], c: [{a: 100, b: 101}], d: {a: 1000}, e: {selector: 1, value: 2000}},
      //  View/ViewDU of Union is a value so we cannot mutate
      valueAfter: {a: 11, b: [1, 2], c: [{a: 101, b: 102}], d: {a: 1001}, e: {selector: 1, value: 2000}},
      fn: (tv) => {
        tv.a += 1;
        const b = tv.b;
        for (let i = 0; i < b.length; i++) {
          b.set(i, b.get(i) + 1);
        }
        const c = tv.c;
        for (let i = 0; i < c.length; i++) {
          const item = c.get(i);
          item.a += 1;
          item.b += 1;
        }
        tv.d.a += 1;
        // does not affect anyway, leaving here to make it explicit
        tv.e = {selector: 1, value: tv.e.value ?? 0 + 1};
      },
    },
  ],
});

describe("ProfileViewDU batchHashTreeRoot", () => {
  const childContainerType = new ContainerType({f0: uint64NumInfType, f1: uint64NumInfType});
  const unionType = new UnionType([new NoneType(), uint64NumType]);
  const listBasicType = new ListBasicType(uint64NumType, 10);
  const vectorBasicType = new VectorBasicType(uint64NumType, 2);
  const listCompositeType = new ListCompositeType(childContainerType, 10);
  const vectorCompositeType = new VectorCompositeType(childContainerType, 1);
  const bitVectorType = new BitVectorType(64);
  const bitListType = new BitListType(4);
  const childContainerStruct = new ContainerNodeStructType({g0: uint64NumInfType, g1: uint64NumInfType});
  const optionalType = new OptionalType(listBasicType);
  const parentContainerType = new ProfileType(
    {
      a: uint64NumType,
      b: new BooleanType(),
      c: unionType,
      d: new ByteListType(64),
      e: new ByteVectorType(64),
      // a child container type
      f: childContainerType,
      g: childContainerStruct,
      h: listBasicType,
      i: vectorBasicType,
      j: listCompositeType,
      k: vectorCompositeType,
      l: bitVectorType,
      m: bitListType,
      n: optionalType,
    },
    BitArray.fromBoolArray([
      false,
      true,
      true,
      false,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
    ])
  );

  const value: ValueOf<typeof parentContainerType> = {
    a: 10,
    b: true,
    c: {selector: 1, value: 100},
    d: Buffer.alloc(64, 2),
    e: Buffer.alloc(64, 1),
    f: {f0: 100, f1: 101},
    g: {g0: 100, g1: 101},
    h: [1, 2],
    i: [1, 2],
    j: [{f0: 1, f1: 2}],
    k: [{f0: 1, f1: 2}],
    l: BitArray.fromSingleBit(64, 5),
    m: BitArray.fromSingleBit(4, 1),
    n: [1, 2],
  };
  const expectedRoot = parentContainerType.hashTreeRoot(value);

  it("fresh ViewDU", () => {
    expect(parentContainerType.toViewDU(value).batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify Number type", () => {
    const viewDU = parentContainerType.toViewDU({...value, a: 9});
    viewDU.batchHashTreeRoot();
    viewDU.a += 1;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.a = 10;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify BooleanType", () => {
    const viewDU = parentContainerType.toViewDU({...value, b: false});
    viewDU.batchHashTreeRoot();
    viewDU.b = true;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.b = true;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify UnionType", () => {
    const viewDU = parentContainerType.toViewDU({...value, c: {selector: 1, value: 101}});
    viewDU.batchHashTreeRoot();
    viewDU.c = unionType.toViewDU({selector: 1, value: 100});
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.c = unionType.toViewDU({selector: 1, value: 100});
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify ByteVectorType", () => {
    const viewDU = parentContainerType.toViewDU(value);
    viewDU.batchHashTreeRoot();
    // this takes more than 1 chunk so the resulting node is a branch node
    viewDU.e = viewDU.e.slice();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.e = viewDU.e.slice();
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify ByteListType", () => {
    const viewDU = parentContainerType.toViewDU(value);
    viewDU.batchHashTreeRoot();
    // this takes more than 1 chunk so the resulting node is a branch node
    viewDU.d = viewDU.d.slice();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.d = viewDU.d.slice();
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify full child container", () => {
    const viewDU = parentContainerType.toViewDU({...value, f: {f0: 99, f1: 999}});
    viewDU.batchHashTreeRoot();
    viewDU.f = childContainerType.toViewDU({f0: 100, f1: 101});
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.f = childContainerType.toViewDU({f0: 100, f1: 101});
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify partial child container", () => {
    const viewDU = parentContainerType.toViewDU({...value, f: {f0: 99, f1: 999}});
    viewDU.batchHashTreeRoot();
    viewDU.f.f0 = 100;
    viewDU.f.f1 = 101;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.f.f0 = 100;
    viewDU.f.f1 = 101;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify ContainerNodeStructType", () => {
    const viewDU = parentContainerType.toViewDU({...value, g: {g0: 99, g1: 999}});
    viewDU.batchHashTreeRoot();
    viewDU.g = childContainerStruct.toViewDU({g0: 100, g1: 101});
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.g = childContainerStruct.toViewDU({g0: 100, g1: 101});
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify partial ContainerNodeStructType", () => {
    const viewDU = parentContainerType.toViewDU({...value, g: {g0: 99, g1: 999}});
    viewDU.batchHashTreeRoot();
    viewDU.g.g0 = 100;
    viewDU.g.g1 = 101;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.g.g0 = 100;
    viewDU.g.g1 = 101;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify ListBasicType", () => {
    const viewDU = parentContainerType.toViewDU({...value, h: []});
    viewDU.batchHashTreeRoot();
    viewDU.h = listBasicType.toViewDU([1, 2]);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.h = listBasicType.toViewDU([1, 2]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then push 1 item to ListBasicType", () => {
    const viewDU = parentContainerType.toViewDU({...value, h: [1]});
    viewDU.batchHashTreeRoot();
    viewDU.h.push(2);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.h = listBasicType.toViewDU([1, 2]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 item of ListBasicType", () => {
    const viewDU = parentContainerType.toViewDU({...value, h: [1, 3]});
    viewDU.batchHashTreeRoot();
    viewDU.h.set(1, 2);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.h.set(1, 2);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify VectorBasicType", () => {
    const viewDU = parentContainerType.toViewDU({...value, i: []});
    viewDU.batchHashTreeRoot();
    viewDU.i = vectorBasicType.toViewDU([1, 2]);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.i = vectorBasicType.toViewDU([1, 2]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 item of VectorBasicType", () => {
    const viewDU = parentContainerType.toViewDU({...value, i: [1, 3]});
    viewDU.batchHashTreeRoot();
    viewDU.i.set(1, 2);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.i.set(1, 2);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify ListCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, j: []});
    viewDU.batchHashTreeRoot();
    viewDU.j = listCompositeType.toViewDU([{f0: 1, f1: 2}]);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.j = listCompositeType.toViewDU([{f0: 1, f1: 2}]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then push 1 item to ListCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, j: []});
    viewDU.batchHashTreeRoot();
    viewDU.j.push(childContainerType.toViewDU({f0: 1, f1: 2}));
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.j = listCompositeType.toViewDU([{f0: 1, f1: 2}]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 item of ListCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, j: [{f0: 1, f1: 3}]});
    viewDU.batchHashTreeRoot();
    viewDU.j.set(0, childContainerType.toViewDU({f0: 1, f1: 2}));
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.j.set(0, childContainerType.toViewDU({f0: 1, f1: 2}));
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 field of 1 item of ListCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, j: [{f0: 1, f1: 3}]});
    viewDU.batchHashTreeRoot();
    viewDU.j.get(0).f1 = 2;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.j.get(0).f1 = 2;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify VectorCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, k: [{f0: 9, f1: 9}]});
    viewDU.batchHashTreeRoot();
    viewDU.k = vectorCompositeType.toViewDU([{f0: 1, f1: 2}]);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.k = vectorCompositeType.toViewDU([{f0: 1, f1: 2}]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 item of VectorCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, k: [{f0: 1, f1: 3}]});
    viewDU.batchHashTreeRoot();
    viewDU.k.set(0, childContainerType.toViewDU({f0: 1, f1: 2}));
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.k.set(0, childContainerType.toViewDU({f0: 1, f1: 2}));
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify 1 field 1 item of VectorCompositeType", () => {
    const viewDU = parentContainerType.toViewDU({...value, k: [{f0: 1, f1: 3}]});
    viewDU.batchHashTreeRoot();
    viewDU.k.get(0).f1 = 2;
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.k.get(0).f1 = 2;
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify BitVectorType", () => {
    const viewDU = parentContainerType.toViewDU({...value, l: BitArray.fromSingleBit(64, 4)});
    viewDU.batchHashTreeRoot();
    viewDU.l = bitVectorType.toViewDU(BitArray.fromSingleBit(64, 5));
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.l = bitVectorType.toViewDU(BitArray.fromSingleBit(64, 5));
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify BitVectorType bit", () => {
    const viewDU = parentContainerType.toViewDU({...value, l: BitArray.fromSingleBit(64, 4)});
    viewDU.batchHashTreeRoot();
    viewDU.l.set(4, false);
    viewDU.l.set(5, true);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.l.set(4, false);
    viewDU.l.set(5, true);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify BitListType", () => {
    const viewDU = parentContainerType.toViewDU({...value, m: BitArray.fromSingleBit(4, 0)});
    viewDU.batchHashTreeRoot();
    viewDU.m = bitListType.toViewDU(BitArray.fromSingleBit(4, 1));
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.m = bitListType.toViewDU(BitArray.fromSingleBit(4, 1));
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify BitListType bit", () => {
    const viewDU = parentContainerType.toViewDU({...value, m: BitArray.fromSingleBit(4, 0)});
    viewDU.batchHashTreeRoot();
    viewDU.m.set(0, false);
    viewDU.m.set(1, true);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.m.set(0, false);
    viewDU.m.set(1, true);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });

  it("full hash then modify OptionalType", () => {
    const viewDU = parentContainerType.toViewDU({...value, n: null});
    viewDU.batchHashTreeRoot();
    viewDU.n = listBasicType.toViewDU([1, 2]);
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);

    // assign again but commit before batchHashTreeRoot()
    viewDU.n = listBasicType.toViewDU([1, 2]);
    viewDU.commit();
    expect(viewDU.batchHashTreeRoot()).toEqual(expectedRoot);
  });
});

describe("Optional types", () => {
  it("offsets are relative to the start of serialized active fields, after the Bitvector[N]", () => {
    const parentContainer = new ProfileType(
      {
        a: new OptionalType(list8Uint64NumInfType),
      },
      BitArray.fromBoolArray([true])
    );

    const value = {a: [1]};
    // 1st  byte is for OptionalFields, 2nd byte is the start of fixed parts
    // value 4 is relative to 2nd byte
    const expectedBytes = new Uint8Array([1, 4, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
    const data = {uint8Array: expectedBytes, dataView: new DataView(expectedBytes.buffer, 0, expectedBytes.length)};
    const expectedRoot = parentContainer.hashTreeRoot(value);
    expect(parentContainer.serialize(value)).to.deep.equal(expectedBytes);

    let viewDU = parentContainer.toViewDU(value);
    expect(viewDU.serialize()).to.deep.equal(expectedBytes);
    expect(viewDU.batchHashTreeRoot()).to.deep.equal(expectedRoot);

    viewDU = parentContainer.getViewDU(parentContainer.tree_deserializeFromBytes(data, 0, data.uint8Array.length));
    expect(viewDU.serialize()).to.deep.equal(expectedBytes);
    expect(viewDU.batchHashTreeRoot()).to.deep.equal(expectedRoot);

    let view = parentContainer.toView(value);
    expect(view.serialize()).to.deep.equal(expectedBytes);
    expect(view.hashTreeRoot()).to.deep.equal(expectedRoot);

    view = parentContainer.getView(
      new Tree(parentContainer.tree_deserializeFromBytes(data, 0, data.uint8Array.length))
    );
    expect(view.serialize()).to.deep.equal(expectedBytes);
    expect(view.hashTreeRoot()).to.deep.equal(expectedRoot);

    const value2 = parentContainer.deserialize(expectedBytes);
    expect(value2).toEqual(value);
    expect(parentContainer.serialize(value2)).to.deep.equal(expectedBytes);
    expect(parentContainer.hashTreeRoot(value2)).to.deep.equal(expectedRoot);
  });

  it("set null vs 0", () => {
    const parentContainer = new ProfileType(
      {
        a: new OptionalType(uint64NumInfType),
      },
      BitArray.fromBoolArray([true])
    );

    const value = {a: 0};
    const valueNull = {a: null};

    // value
    const value2 = parentContainer.deserialize(parentContainer.serialize(value));
    expect(value2).toEqual(value);
    const valueNull2 = parentContainer.deserialize(parentContainer.serialize(valueNull));
    expect(valueNull2).toEqual(valueNull);

    // ViewDU
    const viewDU = parentContainer.toViewDU(value);
    expect(viewDU.a).to.be.equal(0);
    const viewDUNull = parentContainer.toViewDU(valueNull);
    expect(viewDUNull.a).to.be.null;

    // View
    const view = parentContainer.toView(value);
    expect(view.a).to.be.equal(0);
    const viewNull = parentContainer.toView(valueNull);
    expect(viewNull.a).to.be.null;
  });
});

describe("Profile type merkleization vs StableContainer", () => {
  const optionalType = new OptionalType(uint64NumType);
  const listBasicType = new ListBasicType(uint64NumType, 10);

  const stableType = new StableContainerType(
    {
      a: optionalType,
      b: uint64NumType,
      c: listBasicType,
      d: optionalType,
    },
    8
  );

  const profileType = new ProfileType(
    {
      b: uint64NumType,
      c: listBasicType,
    },
    BitArray.fromBoolArray([false, true, true, false, false, false, false, false])
  );

  const value = {b: 100, c: [10, 200]};

  it("batchHashTreeRoot()", () => {
    const stableViewDU = stableType.toViewDU({...value, a: null, d: null});
    const profileViewDU = profileType.toViewDU(value);
    expect(stableViewDU.batchHashTreeRoot()).toEqual(profileViewDU.batchHashTreeRoot());
  });

  it("hashTreeRoot()", () => {
    const stableViewDU = stableType.toViewDU({...value, a: null, d: null});
    const profileViewDU = profileType.toViewDU(value);
    expect(stableViewDU.hashTreeRoot()).toEqual(profileViewDU.hashTreeRoot());
  });
});

describe("Profile optional fields", () => {
  const listType = new ListBasicType(uint64NumType, 8);
  const type = new ProfileType(
    {a: new OptionalType(uint64NumType), list: new OptionalType(listType), b: uint64NumType},
    BitArray.fromBoolArray([true, false, true, true])
  );

  it("ViewDU set optional basic field to null then to a value", () => {
    const viewDU = type.toViewDU({a: 1, list: [1, 2], b: 2});
    viewDU.a = null;
    viewDU.a = 5;
    viewDU.commit();
    expect(zeroNode(0).root).toEqual(new Uint8Array(32));
    expect(viewDU.a).toBe(5);
    expect(viewDU.hashTreeRoot()).toEqual(type.hashTreeRoot({a: 5, list: [1, 2], b: 2}));
  });

  it("ViewDU get optional composite field then set it to null", () => {
    const viewDU = type.toViewDU({a: 1, list: [1, 2], b: 2});
    expect(viewDU.list?.length).toBe(2);
    viewDU.list = null;
    expect(viewDU.list).toBeNull();
    viewDU.commit();
    expect(viewDU.list).toBeNull();
    expect(viewDU.hashTreeRoot()).toEqual(type.hashTreeRoot({a: 1, list: null, b: 2}));
  });

  it("ViewDU set optional composite field to null then to a view", () => {
    const viewDU = type.toViewDU({a: 1, list: [1, 2], b: 2});
    viewDU.list = null;
    viewDU.list = listType.toViewDU([3]);
    viewDU.commit();
    expect(viewDU.hashTreeRoot()).toEqual(type.hashTreeRoot({a: 1, list: [3], b: 2}));
  });

  it("TreeView set optional fields to null", () => {
    const view = type.toView({a: 1, list: [1, 2], b: 2});
    view.a = null;
    view.list = null;
    expect(view.a).toBeNull();
    expect(view.list).toBeNull();
    expect(view.hashTreeRoot()).toEqual(type.hashTreeRoot({a: null, list: null, b: 2}));
  });
});

describe("Profile batchHashTreeRoot after hashTreeRoot", () => {
  const childType = new ProfileType(
    {a: new OptionalType(uint64NumType), b: uint64NumType},
    BitArray.fromBoolArray([true, true, false, false])
  );

  it("modify child of a Container", () => {
    const parentType = new ContainerType({x: uint64NumType, child: childType});
    const viewDU = parentType.toViewDU({x: 1, child: {a: 1, b: 2}});
    viewDU.hashTreeRoot();
    viewDU.child.b = 9;
    expect(viewDU.batchHashTreeRoot()).toEqual(parentType.hashTreeRoot({x: 1, child: {a: 1, b: 9}}));
  });
});

describe("Profile deserialize absent optional fields", () => {
  const type = new ProfileType(
    {a: new OptionalType(uint64NumType), list: new OptionalType(new ListBasicType(uint64NumType, 8)), b: uint64NumType},
    BitArray.fromBoolArray([true, false, true, true])
  );

  const values: Record<string, ValueOf<typeof type>> = {
    "fixed-size field absent": {a: null, list: [1, 2], b: 7},
    "variable-size field absent": {a: 1, list: null, b: 7},
    "all optional fields absent": {a: null, list: null, b: 7},
  };

  for (const [id, value] of Object.entries(values)) {
    it(id, () => {
      const serialized = type.serialize(value);
      expect(type.deserialize(serialized)).toEqual(value);
      const viewDU = type.deserializeToViewDU(serialized);
      expect(viewDU.toValue()).toEqual(value);
      expect(viewDU.hashTreeRoot()).toEqual(type.hashTreeRoot(value));
    });
  }
});

describe("Profile with more than 256 active fields bits", () => {
  for (const bitLen of [300, 512]) {
    it(`hashTreeRoot with ${bitLen} bits`, () => {
      const activeFieldsBool = Array.from({length: bitLen}, (_, i) => i === 0 || i === 259);
      const type = new ProfileType({a: byteType, b: byteType}, BitArray.fromBoolArray(activeFieldsBool));
      const value = {a: 1, b: 2};

      const fieldRoots = Array.from({length: bitLen}, () => new Uint8Array(32));
      fieldRoots[0][0] = 1;
      fieldRoots[259][0] = 2;
      const fieldsRoot = new VectorCompositeType(new ByteVectorType(32), bitLen).hashTreeRoot(fieldRoots);
      const activeFieldsRoot = new BitVectorType(bitLen).hashTreeRoot(BitArray.fromBoolArray(activeFieldsBool));
      const expectedRoot = new Uint8Array(createHash("sha256").update(fieldsRoot).update(activeFieldsRoot).digest());

      expect(type.hashTreeRoot(value)).toEqual(expectedRoot);
      expect(type.hashTreeRoot(value)).toEqual(expectedRoot);
      expect(type.activeFields.toBoolArray()).toEqual(activeFieldsBool);
      expect(type.toViewDU(value).hashTreeRoot()).toEqual(expectedRoot);
      expect(type.deserializeToViewDU(type.serialize(value)).hashTreeRoot()).toEqual(expectedRoot);
    });
  }
});

describe("Profile with absent optional fields merkleizes as its base StableContainer", () => {
  const optionalUint64 = new OptionalType(uint64NumType);
  const stableType = new StableContainerType(
    {a: optionalUint64, b: uint64NumType, c: new OptionalType(new ListBasicType(uint64NumType, 10)), d: optionalUint64},
    8
  );
  const profileType = new ProfileType(
    {a: optionalUint64, b: uint64NumType, d: optionalUint64},
    BitArray.fromBoolArray([true, true, false, true, false, false, false, false])
  );
  type ProfileValue = ValueOf<typeof profileType>;

  const values: ProfileValue[] = [
    {a: null, b: 1, d: null},
    {a: 5, b: 1, d: null},
    {a: null, b: 1, d: 7},
    {a: 5, b: 1, d: 7},
  ];
  const expectedRoot = (value: ProfileValue): string => toHexString(stableType.hashTreeRoot({...value, c: null}));

  for (const value of values) {
    const id = JSON.stringify(value);

    it(`${id} value, tree, ViewDU and View roots`, () => {
      const expected = expectedRoot(value);
      expect(toHexString(profileType.hashTreeRoot(value))).toBe(expected);
      expect(toHexString(profileType.toViewDU(value).hashTreeRoot())).toBe(expected);
      expect(toHexString(profileType.toViewDU(value).batchHashTreeRoot())).toBe(expected);
      expect(toHexString(profileType.toView(value).hashTreeRoot())).toBe(expected);
      const bytes = profileType.serialize(value);
      expect(toHexString(profileType.hashTreeRoot(profileType.deserialize(bytes)))).toBe(expected);
      expect(toHexString(profileType.deserializeToViewDU(bytes).hashTreeRoot())).toBe(expected);
    });
  }

  it("ViewDU setters update the root", () => {
    const viewDU = profileType.toViewDU({a: 5, b: 1, d: 7});
    viewDU.a = null;
    expect(toHexString(viewDU.hashTreeRoot())).toBe(expectedRoot({a: null, b: 1, d: 7}));
    viewDU.d = null;
    expect(toHexString(viewDU.batchHashTreeRoot())).toBe(expectedRoot({a: null, b: 1, d: null}));
    viewDU.a = 5;
    expect(toHexString(viewDU.hashTreeRoot())).toBe(expectedRoot({a: 5, b: 1, d: null}));
    expect(toHexString(profileType.deserializeToViewDU(viewDU.serialize()).hashTreeRoot())).toBe(
      expectedRoot({a: 5, b: 1, d: null})
    );
  });

  it("View setters update the root", () => {
    const view = profileType.toView({a: 5, b: 1, d: 7});
    view.a = null;
    expect(toHexString(view.hashTreeRoot())).toBe(expectedRoot({a: null, b: 1, d: 7}));
    view.a = 5;
    view.d = null;
    expect(toHexString(view.hashTreeRoot())).toBe(expectedRoot({a: 5, b: 1, d: null}));
  });
});

describe("Profile ViewDU optional field toggle with more than 256 active fields bits", () => {
  const activeFieldsBool = Array.from({length: 300}, (_, i) => i === 0 || i === 259);
  const type = new ProfileType({a: byteType, b: new OptionalType(byteType)}, BitArray.fromBoolArray(activeFieldsBool));

  it("batchHashTreeRoot matches hashTreeRoot of the value", () => {
    const viewDU = type.toViewDU({a: 1, b: 2});
    viewDU.batchHashTreeRoot();

    viewDU.b = null;
    expect(toHexString(viewDU.batchHashTreeRoot())).toBe(toHexString(type.hashTreeRoot({a: 1, b: null})));
    viewDU.b = 3;
    expect(toHexString(viewDU.batchHashTreeRoot())).toBe(toHexString(type.hashTreeRoot({a: 1, b: 3})));
    expect(toHexString(type.deserializeToViewDU(viewDU.serialize()).hashTreeRoot())).toBe(
      toHexString(type.hashTreeRoot({a: 1, b: 3}))
    );
  });
});
