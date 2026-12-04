import {describe, expect, it} from "vitest";
import {createNodeFromTreeOffsetProof, createTreeOffsetProof} from "../../../src/proof/treeOffset.ts";
import {zeroNode} from "../../../src/zeroNode.ts";

describe("computeTreeOffsetProof", () => {
  it("should properly compute known testcases", () => {
    const testCases = [
      {
        input: {rootNode: zeroNode(3), gindices: [BigInt(8), BigInt(9), BigInt(14)]},
        output: [
          [3, 2, 1, 1, 1],
          [zeroNode(0).root, zeroNode(0).root, zeroNode(1).root, zeroNode(1).root, zeroNode(0).root, zeroNode(0).root],
        ],
      },
    ];
    for (const {input, output} of testCases) {
      const actual = createTreeOffsetProof(input.rootNode, input.gindices);
      expect(actual).toEqual(output);
    }
  });
});

describe("computeNodeFromTreeOffsetProof", () => {
  it("should properly compute known testcases", () => {
    const testCases = [
      {
        input: {
          offsets: [3, 2, 1, 1, 1],
          leaves: [
            zeroNode(0).root,
            zeroNode(0).root,
            zeroNode(1).root,
            zeroNode(1).root,
            zeroNode(0).root,
            zeroNode(0).root,
          ],
        },
        output: zeroNode(3),
      },
    ];
    for (const {input, output} of testCases) {
      const actual = createNodeFromTreeOffsetProof(input.offsets, input.leaves);
      expect(actual.root).toEqual(output.root);
    }
  });

  it("rejects offsets whose length does not match the leaves", () => {
    const leaf = zeroNode(0).root;
    expect(() => createNodeFromTreeOffsetProof([], [leaf, leaf])).toThrow("Invalid offsets length 0, expected 1");
    expect(() => createNodeFromTreeOffsetProof([1, 1], [leaf, leaf])).toThrow("Invalid offsets length 2, expected 1");
  });

  it("rejects an out of range offset", () => {
    const leaf = zeroNode(0).root;
    for (const offset of [0, 2, 3]) {
      expect(() => createNodeFromTreeOffsetProof([offset], [leaf, leaf]), `offset ${offset}`).toThrow(
        `Invalid offset ${offset} for 2 leaves`
      );
    }
    expect(() => createNodeFromTreeOffsetProof([1, 3], [leaf, leaf, leaf])).toThrow("Invalid offset 3 for 2 leaves");
  });
});
