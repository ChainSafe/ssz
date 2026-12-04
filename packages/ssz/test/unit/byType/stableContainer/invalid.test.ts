import {OptionalType, StableContainerType} from "../../../../src/index.ts";
import {byteType, uint16NumType} from "../../../utils/primitiveTypes.ts";
import {runTypeTestInvalid} from "../runTypeTestInvalid.ts";

const optionalUint16 = new OptionalType(uint16NumType);

runTypeTestInvalid({
  type: new StableContainerType({side: optionalUint16, color: byteType, radius: optionalUint16}, 4),
  values: [
    // Valid: 0x03420001 = {side: 0x42, color: 1, radius: null}
    {id: "Active bit for undefined field", serialized: "0x0b420001", error: "Invalid active fields"},
    {id: "Active bit beyond maxFields", serialized: "0x83420001", error: "Invalid active fields"},
  ],
});

runTypeTestInvalid({
  type: new StableContainerType({side: optionalUint16, color: byteType, radius: optionalUint16}, 16),
  values: [
    // Valid: 0x0300420001 = {side: 0x42, color: 1, radius: null}
    {id: "Active bit for undefined field", serialized: "0x0301420001", error: "Invalid active fields"},
  ],
});
