import {bench, describe} from "@chainsafe/benchmark";
import {ByteVectorType} from "../../src/index.ts";

describe("ByteVectorType toJson", () => {
  for (const {id, size, count} of [
    {id: "roots", size: 32, count: 10_000},
    {id: "data column cells", size: 2048, count: 1000},
    {id: "blobs", size: 131072, count: 6},
  ]) {
    const type = new ByteVectorType(size);
    const values = Array.from({length: count}, (_, i) => new Uint8Array(size).map((_, j) => i + j));

    // Include stringify, it has to flatten strings that are built by concatenation
    bench(`toJson + stringify ${count} ${id}`, () => {
      JSON.stringify(values.map((value) => type.toJson(value)));
    });
  }
});
