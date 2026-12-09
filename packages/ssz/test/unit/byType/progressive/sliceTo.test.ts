import {describe, expect, it} from "vitest";
import {
  ContainerType,
  ProgressiveListBasicType,
  ProgressiveListCompositeType,
  UintNumberType,
  toHexString,
} from "../../../../src/index.ts";

const uint16 = new UintNumberType(2);
const uint64 = new UintNumberType(8);
const element = new ContainerType({a: uint64, b: uint16});

// Lengths cover the progressive subtree boundaries (capacities 1, 4, 16, 64 chunks)
const lengths = [0, 1, 2, 4, 5, 6, 20, 21, 22, 37, 85, 86, 90];

describe("Progressive list sliceTo", () => {
  describe("ProgressiveListCompositeType", () => {
    const type = new ProgressiveListCompositeType(element);

    for (const length of lengths) {
      it(`matches a list built from the sliced values, length ${length}`, () => {
        const value = Array.from({length}, (_, i) => ({a: i + 1, b: i % 7}));
        const view = type.toViewDU(value);
        const rootBefore = toHexString(view.hashTreeRoot());

        for (let index = -1; index < length; index++) {
          const sliced = view.sliceTo(index);
          const expected = value.slice(0, index + 1);
          expect(sliced.length).to.equal(expected.length, `length index ${index}`);
          expect(sliced.getAllReadonlyValues()).to.deep.equal(expected, `values index ${index}`);
          expect(toHexString(sliced.hashTreeRoot())).to.equal(
            toHexString(type.hashTreeRoot(expected)),
            `root index ${index}`
          );
          expect(toHexString(type.serialize(sliced.toValue()))).to.equal(toHexString(type.serialize(expected)));
        }

        expect(toHexString(view.hashTreeRoot())).to.equal(rootBefore);
      });
    }

    it("supports pushing after sliceTo", () => {
      const value = Array.from({length: 22}, (_, i) => ({a: i + 1, b: i}));
      const sliced = type.toViewDU(value).sliceTo(4);
      const pushed = [...value.slice(0, 5), {a: 100, b: 1}, {a: 101, b: 2}];
      sliced.push(element.toViewDU(pushed[5]));
      sliced.push(element.toViewDU(pushed[6]));
      sliced.commit();
      expect(sliced.getAllReadonlyValues()).to.deep.equal(pushed);
      expect(toHexString(sliced.hashTreeRoot())).to.equal(toHexString(type.hashTreeRoot(pushed)));
    });
  });

  describe("ProgressiveListBasicType", () => {
    // 4 uint64 per chunk, so element lengths map to chunk counts around the subtree boundaries
    const type = new ProgressiveListBasicType(uint64);

    for (const length of lengths.map((l) => l * 4 + 1)) {
      it(`matches a list built from the sliced values, length ${length}`, () => {
        const value = Array.from({length}, (_, i) => i + 1);
        const view = type.toViewDU(value);
        const rootBefore = toHexString(view.hashTreeRoot());

        for (let index = 0; index < length; index++) {
          const sliced = view.sliceTo(index);
          const expected = value.slice(0, index + 1);
          expect(sliced.getAll()).to.deep.equal(expected, `values index ${index}`);
          expect(toHexString(sliced.hashTreeRoot())).to.equal(
            toHexString(type.hashTreeRoot(expected)),
            `root index ${index}`
          );
        }

        expect(toHexString(view.hashTreeRoot())).to.equal(rootBefore);
      });
    }
  });
});
