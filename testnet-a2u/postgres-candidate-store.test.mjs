import test from "node:test";import assert from "node:assert/strict";import {createHash} from "node:crypto";import {createPostgresCandidateStore} from "./postgres-candidate-store.mjs";
const input={verifiedUid:"verified-user",claimedWallet:"G"+"A".repeat(55),invite:"mock-"+"x".repeat(40),consent:true};
test("Postgres intake parameterizes data, hashes code and awaits insert",async()=>{
 let calls=[];const store=createPostgresCandidateStore({query:async(sql,args)=>{calls.push({sql,args});return {rowCount:1}}});
 assert.deepEqual(await store.registerPending(input),{registeredPending:true,walletVerified:false,paymentEnabled:false});
 assert.equal(calls.length,1);assert.deepEqual(calls[0].args,[input.verifiedUid,input.claimedWallet,createHash("sha256").update(input.invite).digest("hex")]);assert.match(calls[0].sql,/ON CONFLICT \(uid\)/);assert.ok(!calls[0].sql.includes(input.invite));
});
test("unapproved invitation, invalid consent or DB rejection never reports registration",async()=>{
 let calls=0;const s=createPostgresCandidateStore({query:async()=>{calls++;return {rowCount:0}}});
 await assert.rejects(()=>s.registerPending({...input,consent:false}));assert.equal(calls,0);
 await assert.rejects(()=>s.registerPending(input));assert.equal(calls,1);
 const failed=createPostgresCandidateStore({query:async()=>{throw Error("database unavailable")}});await assert.rejects(()=>failed.registerPending(input));
});
test("readiness refuses incomplete invitation import",async()=>{
 const s=createPostgresCandidateStore({query:async()=>({rows:[{count:4}]})});await assert.rejects(()=>s.ready());
});
