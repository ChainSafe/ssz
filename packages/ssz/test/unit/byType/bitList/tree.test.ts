import {BitArray, BitListType} from "../../../../src/index.ts";
import {runViewTestMutation} from "../runViewTestMutation.ts";

runViewTestMutation({
  type: new BitListType(8),
  mutations: [
    {
      id: "mergeOrWith",
      valueBefore: BitArray.fromBoolArray([true, false, false]),
      valueAfter: BitArray.fromBoolArray([true, true, false]),
      fn: (tv) => {
        tv.mergeOrWith(BitArray.fromBoolArray([false, true, false]));
      },
    },
  ],
});
