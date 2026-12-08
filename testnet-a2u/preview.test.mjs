import test from "node:test";
import assert from "node:assert/strict";
import {previewReward,inspectPaymentResponse} from "./preview.mjs";
const args={token:"mock",recipientWallet:"b",verifiedWallet:"b",claims:[],approved:true,source:"a",fetcher:async()=>({ok:true,json:async()=>({uid:"u",username:"tester"})})};
test("mock end-to-end preview",async()=>{const p=await previewReward(args);assert.equal(p.mode,"preview_only");assert.equal(p.request.amount,1);assert.equal(inspectPaymentResponse({network:"Pi Testnet",direction:"app_to_user",user_uid:"u",from_address:"a",to_address:"b",amount:1,identifier:"p1"},p).id,"p1")});
test("reject mismatched wallet",async()=>assert.rejects(()=>previewReward({...args,verifiedWallet:"other"})));
test("reject duplicate claim",async()=>assert.rejects(()=>previewReward({...args,claims:[{uid:"u",wallet:"b"}]})));
