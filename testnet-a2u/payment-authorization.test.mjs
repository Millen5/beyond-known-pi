import {test} from "node:test";
import assert from "node:assert/strict";
import {createRenderRegistrationServer,RENDER_ORIGIN,registrationPage} from "./render-preview.mjs";
import {verifyIdentity} from "./enrollment.mjs";
test("Wallet and payments scopes are verified from Pi's server credentials, not client claims",async()=>{
 const identity=await verifyIdentity({accessToken:"mock",consent:true},async()=>({ok:true,json:async()=>({uid:"test",credentials:{scopes:["username","wallet_address","payments"]}})}));
 assert.equal(identity.walletScopeGranted,true);assert.equal(identity.paymentsScopeGranted,true);assert.equal(identity.wallet,null);
 assert.match(registrationPage,/\["username","payments","wallet_address"\]/);
 assert.match(registrationPage,/api\/authorize-payment/);
});
test("Fresh consent, verified scopes and the existing registered identity are required",async()=>{
 let recorded=0;
 const server=createRenderRegistrationServer({pendingStore:{registerPending(){throw Error("Must not create registration");},async authorizePayment({verifiedUid,consent}){assert.equal(verifiedUid,"existing");assert.equal(consent,true);recorded++;return {authorized:true};}},pendingVerify:async({accessToken,consent})=>({uid:accessToken==="other"?"unknown":"existing",walletScopeGranted:accessToken!=="missing",paymentsScopeGranted:accessToken!=="missing"})});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 try{
 const base="http://127.0.0.1:"+server.address().port;
 const post=(accessToken,consent,origin=RENDER_ORIGIN)=>fetch(base+"/api/authorize-payment",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({accessToken,consent,walletScopeGranted:true,paymentsScopeGranted:true})});
 assert.equal((await post("missing",true)).status,403);
 assert.equal((await post("ok",false)).status,400);
 assert.equal((await post("ok",true,"https://other.test")).status,403);
 assert.equal((await post("other",true)).status,400);
 assert.equal(recorded,0);
 const r=await post("ok",true);assert.equal(r.status,200);assert.deepEqual(await r.json(),{authorized:true,paymentEnabled:false});assert.equal(recorded,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
