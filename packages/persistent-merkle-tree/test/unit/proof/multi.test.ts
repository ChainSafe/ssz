import {describe, expect, it} from "vitest";
import {createMultiProof, createNodeFromMultiProof} from "../../../src/proof/multi.ts";
import {Tree} from "../../../src/tree.ts";
import {createTree} from "../../utils/tree.ts";

describe("createNodeFromMultiProof", () => {
  const node = createTree(3);
  const [leaves, witnesses, gindices] = createMultiProof(node, [BigInt(9)]);
  const leaf = new Uint8Array(32).fill(0xff);

  it("should reconstruct the root of a proof", () => {
    expect(createNodeFromMultiProof(leaves, witnesses, gindices).root).toEqual(node.root);
  });

  it("should reconstruct the root of a proof with unsorted gindices", () => {
    const [sortedLeaves, sortedWitnesses, sortedGindices] = createMultiProof(node, [BigInt(2), BigInt(14), BigInt(15)]);
    const rebuilt = createNodeFromMultiProof(
      sortedLeaves.slice().reverse(),
      sortedWitnesses,
      sortedGindices.slice().reverse()
    );
    expect(rebuilt.root).toEqual(node.root);
  });

  it("rejects a gindex below 1", () => {
    expect(() => createNodeFromMultiProof([...leaves, leaf], witnesses, [...gindices, BigInt(0)])).toThrow(
      "Invalid gindex 0"
    );
  });

  it("accepts duplicate gindices with the same leaf", () => {
    expect(createNodeFromMultiProof([leaves[0], ...leaves], witnesses, [BigInt(9), ...gindices]).root).toEqual(
      node.root
    );
  });

  it("rejects duplicate gindices with different leaves", () => {
    expect(() => createNodeFromMultiProof([leaf, ...leaves], witnesses, [BigInt(9), ...gindices])).toThrow(
      "Conflicting leaves for gindex 9"
    );
    expect(() => createNodeFromMultiProof([...leaves, leaf], witnesses, [...gindices, BigInt(9)])).toThrow(
      "Conflicting leaves for gindex 9"
    );
  });

  it("accepts an ancestor gindex whose leaf matches its descendants", () => {
    for (const ancestor of [BigInt(4), BigInt(2), BigInt(1)]) {
      const ancestorRoot = new Tree(node).getRoot(ancestor);
      const rebuilt = createNodeFromMultiProof([ancestorRoot, ...leaves], witnesses, [ancestor, ...gindices]);
      expect(rebuilt.root, `ancestor ${ancestor}`).toEqual(node.root);
    }
  });

  it("rejects an ancestor gindex whose leaf does not match its descendants", () => {
    for (const ancestor of [BigInt(4), BigInt(2), BigInt(1)]) {
      expect(
        () => createNodeFromMultiProof([leaf, ...leaves], witnesses, [ancestor, ...gindices]),
        `ancestor ${ancestor}`
      ).toThrow(`Leaf for gindex ${ancestor} does not match its descendants`);
    }
  });

  it("reconstructs a proof created for overlapping gindices", () => {
    for (const gindices of [
      [BigInt(9), BigInt(9)],
      [BigInt(4), BigInt(9)],
      [BigInt(1), BigInt(9)],
    ]) {
      const proof = createMultiProof(node, gindices);
      expect(createNodeFromMultiProof(...proof).root, `gindices ${gindices}`).toEqual(node.root);
    }
  });

  it("rejects leaves and witnesses that are not 32 bytes", () => {
    expect(() => createNodeFromMultiProof([leaves[0].subarray(0, 31)], witnesses, gindices)).toThrow(
      "Invalid leaf length 31"
    );
    expect(() => createNodeFromMultiProof(leaves, [new Uint8Array(33), ...witnesses.slice(1)], gindices)).toThrow(
      "Invalid witness length 33"
    );
  });
});
