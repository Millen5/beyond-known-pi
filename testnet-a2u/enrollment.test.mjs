import test from "node:test";import assert from "node:assert/strict";import {verifyEnrollment} from "./enrollment.mjs";
const wallet="G"+"A".repeat(55);
const ok=async()=>({ok:true,json:async()=>({uid:"u",wallet_address:wallet})});
test("consented identity",async()=>assert.deepEqual(await verifyEnrollment({accessToken:"mock",consent:true},ok),{uid:"u",wallet}));
test("no consent",async()=>assert.rejects(()=>verifyEnrollment({accessToken:"mock"},ok)));
test("missing wallet scope",async()=>assert.rejects(()=>verifyEnrollment({accessToken:"mock",consent:true},async()=>({ok:true,json:async()=>({uid:"u"})}))));

test("safe failure diagnostics",async()=>{const input={accessToken:"mock",consent:true};for(const [response,reason] of [[{ok:false,status:401},"PI_API_TOKEN_REJECTED"],[{ok:true,json:async()=>({uid:"u"})},"PI_WALLET_MISSING"],[{ok:true,json:async()=>({uid:"u",wallet_address:"bad"})},"PI_WALLET_INVALID"]])await assert.rejects(()=>verifyEnrollment(input,async()=>response),{message:reason});});
