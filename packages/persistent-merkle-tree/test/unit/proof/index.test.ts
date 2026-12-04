import {describe, expect, it} from "vitest";
import {
  ProofType,
  computeDescriptor,
  createNodeFromProof,
  createProof,
  deserializeProof,
  serializeProof,
} from "../../../src/proof/index.ts";
import {createTree} from "../../utils/tree.ts";

describe("proof equivalence", () => {
  it("should compute the same root from different proof types - single leaf", () => {
    const node = createTree(6);
    const allProofTestCases = Array.from({length: 62}, (_, i) => BigInt(i + 2));
    for (const gindex of allProofTestCases) {
      const singleProof = createProof(node, {type: ProofType.single, gindex});
      const treeOffsetProof = createProof(node, {type: ProofType.treeOffset, gindices: [gindex]});
      const multiProof = createProof(node, {type: ProofType.multi, gindices: [gindex]});
      const compactMultiProof = createProof(node, {
        type: ProofType.compactMulti,
        descriptor: computeDescriptor([gindex]),
      });
      expect(node.root).toEqual(createNodeFromProof(singleProof).root);
      expect(node.root).toEqual(createNodeFromProof(treeOffsetProof).root);
      expect(node.root).toEqual(createNodeFromProof(multiProof).root);
      expect(node.root).toEqual(createNodeFromProof(compactMultiProof).root);
    }
  });
  it("should compute the same root from different proof types - multiple leaves", () => {
    const depth = 6;
    const maxIndex = 2 ** depth;
    const node = createTree(depth);
    const allGindices = Array.from({length: maxIndex}, (_, i) => BigInt(i));
    // Try many combinations of up to 4 leaves
    // For speed, don't try _every_ combination and only test with leaves in the bottom layer
    for (let i = 2 ** (depth - 1); i < maxIndex; i++) {
      for (let j = i + 1; j < maxIndex; j += 2) {
        for (let k = j + 1; k < maxIndex; k += 3) {
          for (let l = k + 1; l < maxIndex; l += 4) {
            const selectedGindices = [allGindices[i], allGindices[j], allGindices[k], allGindices[l]];
            // try 2, 3, 4 leaves
            for (let m = 2; m <= 4; m++) {
              const gindices = selectedGindices.slice(0, m);

              const treeOffsetProof = createProof(node, {type: ProofType.treeOffset, gindices});
              const multiProof = createProof(node, {type: ProofType.multi, gindices});
              const compactMultiProof = createProof(node, {
                type: ProofType.compactMulti,
                descriptor: computeDescriptor(gindices),
              });

              expect(node.root).toEqual(createNodeFromProof(treeOffsetProof).root);
              expect(node.root).toEqual(createNodeFromProof(multiProof).root);
              expect(node.root).toEqual(createNodeFromProof(compactMultiProof).root);
            }
          }
        }
      }
    }
  }, 30_000);
});

describe("single proof", () => {
  const node = createTree(3);
  const gindex = BigInt(9);
  const proof = createProof(node, {type: ProofType.single, gindex});
  if (proof.type !== ProofType.single) throw Error("expected a single proof");

  it("rejects extra witnesses", () => {
    expect(() => createNodeFromProof({...proof, witnesses: [...proof.witnesses, new Uint8Array(32)]})).toThrow(
      "Invalid witnesses length 4, expected 3 for gindex 9"
    );
  });

  it("rejects missing witnesses", () => {
    expect(() => createNodeFromProof({...proof, witnesses: proof.witnesses.slice(1)})).toThrow(
      "Invalid witnesses length 2, expected 3 for gindex 9"
    );
  });
});

describe("proof serialize/deserialize", () => {
  it("should round trip", () => {
    const node = createTree(6);
    const expected = createProof(node, {type: ProofType.treeOffset, gindices: [BigInt(7), BigInt(8), BigInt(15)]});
    const actual = deserializeProof(serializeProof(expected));
    expect(actual).toEqual(expected);
  });

  it("rejects a tree offset proof with missing or extra bytes", () => {
    const node = createTree(6);
    const bytes = serializeProof(createProof(node, {type: ProofType.treeOffset, gindices: [BigInt(7)]}));
    for (const length of [bytes.length - 3, bytes.length - 2, bytes.length - 1, bytes.length + 1]) {
      const data = new Uint8Array(length);
      data.set(bytes.subarray(0, length));
      expect(() => deserializeProof(data), `length ${length}`).toThrow(
        `Unable to deserialize tree offset proof: expected ${bytes.length} bytes, got ${length}`
      );
    }
  });

  it("rejects a tree offset proof without leaves", () => {
    expect(() => deserializeProof(Uint8Array.from([1, 0, 0]))).toThrow(
      "Unable to deserialize tree offset proof: no leaves"
    );
  });
});
