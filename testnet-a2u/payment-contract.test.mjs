import test from "node:test";
import assert from "node:assert/strict";
import {validateA2U,paymentRequest} from "./payment-contract.mjs";
const p={network:"Pi Testnet",direction:"app_to_user",user_uid:"u",from_address:"a",to_address:"b",amount:1,identifier:"payment1"};
const expected={uid:"u",source:"a",wallet:"b"};
test("accept expected payment",()=>assert.equal(validateA2U(p,expected).id,"payment1"));
for(const change of [{network:"Pi Network"},{direction:"user_to_app"},{user_uid:"other"},{from_address:"other"},{to_address:"other"},{amount:2},{transaction:{txid:"existing"}},{status:{cancelled:true}}]) test("reject "+JSON.stringify(change),()=>assert.throws(()=>validateA2U({...p,...change},expected)));
test("fixed reward",()=>assert.equal(paymentRequest("u").amount,1));
