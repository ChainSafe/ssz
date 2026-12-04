import {BitArray, OptionalType, ProfileType} from "../../../../src/index.ts";
import {uint16NumType} from "../../../utils/primitiveTypes.ts";
import {runTypeTestInvalid} from "../runTypeTestInvalid.ts";

runTypeTestInvalid({
  type: new ProfileType(
    {a: new OptionalType(uint16NumType), b: uint16NumType},
    BitArray.fromBoolArray([true, true, false, false])
  ),
  values: [
    // Valid: 0x0101000700 = {a: 1, b: 7}
    {id: "Optional bit beyond optional fields", serialized: "0x0301000700", error: "Invalid optional fields"},
    {id: "Optional bit in last padding position", serialized: "0x8101000700", error: "Invalid optional fields"},
  ],
});
