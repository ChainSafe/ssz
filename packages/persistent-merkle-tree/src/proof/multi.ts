import {Gindex} from "../gindex.ts";
import {BranchNode, LeafNode, Node} from "../node.ts";
import {Tree} from "../tree.ts";
import {SortOrder, computeMultiProofBitstrings} from "./util.ts";

/**
 * Create an multiproof
 *
 * See https://github.com/ethereum/consensus-specs/blob/v1.6.1/ssz/merkle-proofs.md#merkle-multiproofs
 *
 * @param rootNode the root node of the tree
 * @param gindices generalized indices of leaves to include in the proof
 */
export function createMultiProof(rootNode: Node, gindices: Gindex[]): [Uint8Array[], Uint8Array[], Gindex[]] {
  const tree = new Tree(rootNode);
  const witnessGindices = computeMultiProofBitstrings(
    gindices.map((gindex) => gindex.toString(2)),
    false,
    SortOrder.Decreasing
  );
  const leafGindices = gindices.slice().sort((a, b) => (a < b ? 1 : -1));
  const leaves = leafGindices.map((gindex) => tree.getRoot(gindex));
  const witnesses = witnessGindices.map((gindex) => tree.getRoot(gindex));

  return [leaves, witnesses, leafGindices];
}

/**
 * Recreate a `Node` given a multiproof
 *
 * See https://github.com/ethereum/consensus-specs/blob/v1.6.1/ssz/merkle-proofs.md#merkle-multiproofs
 *
 * @param leaves leaves of a EF multiproof
 * @param witnesses witnesses of a EF multiproof
 * @param gindices generalized indices of the leaves
 */
export function createNodeFromMultiProof(leaves: Uint8Array[], witnesses: Uint8Array[], gindices: Gindex[]): Node {
  if (leaves.length !== gindices.length) {
    throw new Error("Leaves length should equal gindices length");
  }
  for (const gindex of gindices) {
    if (gindex < 1) {
      throw new Error(`Invalid gindex ${gindex}`);
    }
  }

  const leafBitstrings = gindices.map((gindex) => gindex.toString(2));
  const witnessBitstrings = computeMultiProofBitstrings(leafBitstrings, false, SortOrder.Decreasing);

  if (witnessBitstrings.length !== witnesses.length) {
    throw new Error("Witnesses length should equal witnesses gindices length");
  }

  // Algorithm:
  // create an object which tracks key-values for each level
  // pre-load leaves and witnesses into the level object
  // level by level, starting from the bottom,
  // find the sibling, create the parent, store it in the next level up
  // the root is in level 1
  const maxLevel = leafBitstrings.reduce((max, bitstring) => Math.max(max, bitstring.length), 0);

  const levels: Record<number, Record<string, Node>> = Object.fromEntries(
    Array.from({length: maxLevel}, (_, i) => [i + 1, {}])
  );

  // preload leaves and witnesses
  for (let i = 0; i < leafBitstrings.length; i++) {
    const leafBitstring = leafBitstrings[i];
    const leaf = leaves[i];
    if (leaf.length !== 32) {
      throw new Error(`Invalid leaf length ${leaf.length}`);
    }
    const existingLeaf = levels[leafBitstring.length][leafBitstring];
    if (existingLeaf && !rootsEqual(existingLeaf.root, leaf)) {
      throw new Error(`Conflicting leaves for gindex ${gindices[i]}`);
    }
    levels[leafBitstring.length][leafBitstring] = LeafNode.fromRoot(leaf);
  }
  for (let i = 0; i < witnessBitstrings.length; i++) {
    const witnessBitstring = witnessBitstrings[i];
    const witness = witnesses[i];
    if (witness.length !== 32) {
      throw new Error(`Invalid witness length ${witness.length}`);
    }
    levels[witnessBitstring.length][witnessBitstring] = LeafNode.fromRoot(witness);
  }

  for (let i = maxLevel; i > 1; i--) {
    const level = levels[i];
    const parentLevel = levels[i - 1];
    for (const bitstring of Object.keys(level)) {
      const node = level[bitstring];
      // if the node doesn't exist, we've already processed its sibling
      if (!node) {
        continue;
      }

      const isLeft = bitstring.at(-1) === "0";
      const parentBitstring = bitstring.substring(0, bitstring.length - 1);
      const siblingBitstring = parentBitstring + (isLeft ? "1" : "0");

      const siblingNode = level[siblingBitstring];
      if (!siblingNode) {
        throw new Error(`Sibling not found: ${siblingBitstring}`);
      }

      // store the parent node
      const parentNode = isLeft ? new BranchNode(node, siblingNode) : new BranchNode(siblingNode, node);
      const existingParent = parentLevel[parentBitstring];
      if (existingParent && !rootsEqual(existingParent.root, parentNode.root)) {
        throw new Error(`Leaf for gindex ${BigInt(`0b${parentBitstring}`)} does not match its descendants`);
      }
      parentLevel[parentBitstring] = parentNode;

      // delete the used nodes
      delete level[bitstring];
      delete level[siblingBitstring];
    }
  }

  const root = levels[1]["1"];
  if (!root) {
    throw new Error("Internal consistency error: no root found");
  }
  return root;
}

function rootsEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
