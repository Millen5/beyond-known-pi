import test from "node:test";
import assert from "node:assert/strict";
import {createReadOnlyClient} from "./pi-readonly.mjs";
test("only reads incomplete payments",async()=>{const c=createReadOnlyClient({apiKey:"mock",fetcher:async(url,o)=>{assert.equal(url,"https://api.minepi.com/v2/payments/incomplete_server_payments");assert.equal(o.method,"GET");assert.equal(o.headers.Authorization,"Key mock");return {ok:true,json:async()=>({incomplete_server_payments:[]})}}});assert.deepEqual(await c.incompletePayments(),{count:0,networkVerified:false})});
test("reject mainnet",async()=>assert.rejects(()=>createReadOnlyClient({apiKey:"mock",fetcher:async()=>({ok:true,json:async()=>({incomplete_server_payments:[{network:"Pi Network"}]})})}).incompletePayments()));
test("reject invalid key response",async()=>assert.rejects(()=>createReadOnlyClient({apiKey:"mock",fetcher:async()=>({ok:false,status:401})}).incompletePayments()));
test("reject malformed response",async()=>assert.rejects(()=>createReadOnlyClient({apiKey:"mock",fetcher:async()=>({ok:true,json:async()=>({})})}).incompletePayments()));
