import test from "node:test";
import assert from "node:assert/strict";
import {preparePayment} from "./a2u-adapter.mjs";
const plan={uid:"u",wallet:"b",source:"a",network:"Pi Testnet",amount:1};
function fixture(){const calls=[];return {calls,plan,approved:true,ledger:{reserve:async()=>calls.push("reserve"),markCreating:async()=>calls.push("creating"),recordPaymentId:async()=>calls.push("record"),markReconcile:async()=>calls.push("reconcile")},sdk:{createPayment:async()=>{calls.push("create");return "p1"},getPayment:async()=>({identifier:"p1",network:"Pi Testnet",direction:"app_to_user",user_uid:"u",from_address:"a",to_address:"b",amount:1})}}}
test("reserve before create and record ID before returning",async()=>{const f=fixture();assert.equal((await preparePayment(f)).id,"p1");assert.deepEqual(f.calls,["reserve","creating","create","record"])});
test("reject mainnet before side effects",async()=>{const f=fixture();f.plan={...plan,network:"Pi Network"};await assert.rejects(()=>preparePayment(f));assert.equal(f.calls.length,0)});
test("ambiguous creation must reconcile",async()=>{const f=fixture();f.sdk.createPayment=async()=>{throw Error("timeout")};await assert.rejects(()=>preparePayment(f));assert.equal(f.calls.at(-1),"reconcile")});
