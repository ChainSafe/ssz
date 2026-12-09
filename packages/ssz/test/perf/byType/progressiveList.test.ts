import {bench, describe} from "@chainsafe/benchmark";
import {
  ByteVectorType,
  ContainerType,
  ProgressiveListBasicType,
  ProgressiveListCompositeType,
  UintNumberType,
} from "../../../src/index.ts";

const uint64 = new UintNumberType(8);
const element = new ContainerType({index: uint64, data: new ByteVectorType(64)});
const compositeType = new ProgressiveListCompositeType(element);
const basicType = new ProgressiveListBasicType(uint64);

for (const length of [1_000, 100_000]) {
  describe(`ProgressiveList sliceTo - ${length} elements`, () => {
    const composite = compositeType.toViewDU(
      Array.from({length}, (_, i) => ({index: i, data: new Uint8Array(64).fill(i & 0xff)}))
    );
    composite.hashTreeRoot();
    const basic = basicType.toViewDU(Array.from({length}, (_, i) => i));
    basic.hashTreeRoot();

    bench(`composite sliceTo(n - 2) + root n=${length}`, () => {
      composite.sliceTo(length - 2).hashTreeRoot();
    });

    bench(`basic sliceTo(n - 2) + root n=${length}`, () => {
      basic.sliceTo(length - 2).hashTreeRoot();
    });
  });
}
