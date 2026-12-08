import test from "node:test";
import assert from "node:assert/strict";
import {verifyPioneer} from "./pi-auth.mjs";
test("verifies identity using official endpoint",async()=>{
 const result=await verifyPioneer("mock",async(url,opts)=>{
  assert.equal(url,"https://api.minepi.com/v2/me");
  assert.equal(opts.headers.Authorization,"Bearer mock");
  return {ok:true,json:async()=>({uid:"u1",username:"tester",wallet:"untrusted"})};
 });
 assert.deepEqual(result,{uid:"u1",username:"tester"});
});
test("rejects invalid token",async()=>assert.rejects(()=>verifyPioneer("")));
test("rejects failed auth",async()=>assert.rejects(()=>verifyPioneer("mock",async()=>({ok:false}))));
test("rejects missing UID",async()=>assert.rejects(()=>verifyPioneer("mock",async()=>({ok:true,json:async()=>({username:"tester"})}))));
