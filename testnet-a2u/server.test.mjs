import test from "node:test";import assert from "node:assert/strict";import {createRegistrationServer} from "./server.mjs";import {openRegistrationStore} from "./registration-store.mjs";import {mkdtempSync,rmSync} from "node:fs";import {tmpdir} from "node:os";import {join} from "node:path";
test("registration store prevents duplicates and unknown wallets",()=>{const dir=mkdtempSync(join(tmpdir(),"beyond-"));const wallets=["A","B","C","D","E"].map(c=>"G"+c.repeat(55));let s;try{s=openRegistrationStore(join(dir,"db.sqlite"),wallets);s.register({uid:"u1",wallet:wallets[0]});s.register({uid:"u1",wallet:wallets[0]});assert.equal(s.count(),1);assert.throws(()=>s.register({uid:"u2",wallet:wallets[0]}));assert.throws(()=>s.register({uid:"u3",wallet:"G"+"F".repeat(55)}));}finally{s?.close();rmSync(dir,{recursive:true,force:true});}});
test("default server exposes no payment or live enrollment",async()=>{const s=createRegistrationServer({origin:"http://localhost",store:null});await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;try{assert.equal((await (await fetch(url+"/health")).json()).paymentsEnabled,false);assert.equal((await fetch(url+"/api/register",{method:"POST"})).status,503);assert.equal((await fetch(url+"/api/pay",{method:"POST"})).status,404);assert.equal((await fetch(url)).status,200);}finally{await new Promise(r=>s.close(r));}});

test("sandbox query parameters resolve to preview; unknown paths remain blocked",async()=>{const s=createRegistrationServer({origin:"http://localhost",store:null});await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;try{const page=await fetch(url+"/?sandbox=true&test=1");assert.equal(page.status,200);assert.match(await page.text(),/Beyond Rewards/);assert.equal((await fetch(url+"/health?test=1")).status,200);assert.equal((await fetch(url+"/api/register?test=1",{method:"POST"})).status,503);assert.equal((await fetch(url+"/unknown?test=1")).status,404);}finally{await new Promise(r=>s.close(r));}});

test("identity probe is opt-in, origin restricted and does not persist identity",async()=>{
 const origin="https://preview.example";let calls=0;
 const s=createRegistrationServer({origin,store:{register(){throw Error("Unexpected persistence")}},identityProbe:true,verify:async({accessToken,consent})=>{calls++;if(accessToken!=="mock"||consent!==true)throw Error("Invalid");return {uid:"mock-user",wallet:"G"+"A".repeat(55)};}});
 await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;
 const post=(path,source,body)=>fetch(url+path,{method:"POST",headers:{origin:source,"content-type":"application/json"},body:JSON.stringify(body)});
 try{
 const health=await(await fetch(url+"/health")).json();assert.equal(health.identityProbeEnabled,true);assert.equal(health.enrollmentEnabled,false);assert.equal(health.paymentsEnabled,false);
 assert.equal((await post("/api/verify-identity","https://other.example",{accessToken:"mock",consent:true})).status,403);assert.equal(calls,0);
 const valid=await post("/api/verify-identity",origin,{accessToken:"mock",consent:true});assert.equal(valid.status,200);assert.deepEqual(await valid.json(),{verified:true,walletPresent:true,persisted:false});
 assert.equal((await post("/api/verify-identity",origin,{accessToken:"invalid",consent:true})).status,400);
 assert.equal((await post("/api/register",origin,{accessToken:"mock",consent:true})).status,503);
 assert.equal((await post("/api/pay",origin,{})).status,404);
 }finally{await new Promise(r=>s.close(r));}
});

test("explicit localhost proxy exception applies only to identity probe",async()=>{
 const origin="https://preview.example",proxy="http://localhost:8080";let calls=0;
 const s=createRegistrationServer({origin,identityProbe:true,probeProxyOrigin:proxy,liveEnrollment:true,store:{register(){throw Error("Unexpected write")}},verify:async()=>{calls++;return {uid:"mock",wallet:"G"+"A".repeat(55)};}});
 await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;
 const post=(path,source)=>fetch(url+path,{method:"POST",headers:{origin:source,"content-type":"application/json"},body:JSON.stringify({accessToken:"mock",consent:true})});
 try{assert.equal((await post("/api/verify-identity",proxy)).status,200);assert.equal((await post("/api/verify-identity","http://localhost:8081")).status,403);assert.equal((await post("/api/verify-identity","null")).status,403);assert.equal((await post("/api/register",proxy)).status,403);assert.equal(calls,1);}finally{await new Promise(r=>s.close(r));}
});

test("pending intake is opt-in, verifies UID independently and never enables payment",async()=>{
 const origin="https://preview.example",proxy="http://localhost:8080";let calls=0;const captured=[];
 const store={registerPending(input){captured.push(input);return {registeredPending:true}}};
 assert.throws(()=>createRegistrationServer({origin,pendingEnrollment:true}));
 const s=createRegistrationServer({origin,identityProbe:true,probeProxyOrigin:proxy,pendingStore:store,pendingEnrollment:true,pendingVerify:async({accessToken,consent})=>{calls++;if(accessToken!=="mock"||consent!==true)throw Error("Rejected");return {uid:"verified-mock"};}});
 await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;
 const input={uid:"untrusted",accessToken:"mock",consent:true,claimedWallet:"G"+"B".repeat(55),invite:"mock-invite-"+"x".repeat(32)};
 const post=(path,source,body=input)=>fetch(url+path,{method:"POST",headers:{origin:source,"content-type":"application/json"},body:JSON.stringify(body)});
 try{
 const health=await(await fetch(url+"/health")).json();assert.equal(health.pendingEnrollmentEnabled,true);assert.equal(health.paymentsEnabled,false);assert.equal(health.enrollmentEnabled,false);
 assert.equal((await post("/api/register-pending",proxy)).status,403);assert.equal(calls,0);
 assert.equal((await post("/api/register-pending",origin,{...input,accessToken:"invalid"})).status,400);assert.equal(captured.length,0);
 const response=await post("/api/register-pending",origin);assert.equal(response.status,200);assert.deepEqual(await response.json(),{registeredPending:true,walletVerified:false,paymentEnabled:false});assert.deepEqual(captured,[{verifiedUid:"verified-mock",claimedWallet:input.claimedWallet,invite:input.invite,consent:true}]);
 assert.equal((await post("/api/register",origin)).status,503);assert.equal((await post("/api/pay",origin)).status,404);
 }finally{await new Promise(r=>s.close(r));}
});
test("pending route is disabled by default",async()=>{
 const s=createRegistrationServer({origin:"https://preview.example"});await new Promise(r=>s.listen(0,"127.0.0.1",r));try{assert.equal((await fetch("http://127.0.0.1:"+s.address().port+"/api/register-pending",{method:"POST"})).status,503);}finally{await new Promise(r=>s.close(r));}
});

test("pending proxy requires explicit opt-in and custom header; payment remains unavailable",async()=>{
 const origin="https://preview.example",proxy="http://localhost:8080";let writes=0;
 const s=createRegistrationServer({origin,pendingEnrollment:true,pendingProxyOrigin:proxy,pendingStore:{registerPending(){writes++;return {registeredPending:true}}},pendingVerify:async()=>({uid:"mock"})});
 await new Promise(r=>s.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+s.address().port;
 const post=(p,o,custom)=>fetch(url+p,{method:"POST",headers:{origin:o,"content-type":"application/json",...(custom?{"x-beyond-registration":"v1"}:{})},body:JSON.stringify({accessToken:"mock",consent:true,claimedWallet:"mock",invite:"mock"})});
 try{assert.equal((await post("/api/register-pending",proxy,false)).status,403);assert.equal((await post("/api/register-pending","https://other.example",true)).status,403);assert.equal((await post("/api/register-pending",proxy,true)).status,200);assert.equal(writes,1);assert.equal((await post("/api/register",proxy,true)).status,503);assert.equal((await post("/api/pay",proxy,true)).status,404);assert.equal((await fetch(url+"/api/register-pending",{method:"OPTIONS",headers:{origin:"https://other.example","access-control-request-method":"POST","access-control-request-headers":"x-beyond-registration"}})).headers.get("access-control-allow-origin"),null);}finally{await new Promise(r=>s.close(r));}
});
