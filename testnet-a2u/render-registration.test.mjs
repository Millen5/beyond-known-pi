import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {createRenderRegistrationServer,registrationPage,RENDER_ORIGIN} from "./render-preview.mjs";
const wallet="G"+"A".repeat(55),invite="a".repeat(48);
test("Render form and server enforce identity and origin, retain payment lockout",async()=>{
 let writes=0,verifications=0;
 const server=createRenderRegistrationServer({pendingStore:{async registerPending(x){assert.deepEqual(x,{verifiedUid:"test-uid",claimedWallet:wallet,invite,consent:true});writes++;return {registeredPending:true};}},pendingVerify:async({accessToken,consent})=>{verifications++;if(accessToken!=="mock-valid-token"||consent!==true)throw Error("PI_API_TOKEN_REJECTED");return {uid:"test-uid"};},validationKey:"public-test-key"});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const base="http://127.0.0.1:"+server.address().port;
 try{
  let r=await fetch(base+"/");assert.equal(r.status,200);const page=await r.text();assert.match(page,/Testnet public wallet address/);assert.match(page,/Private invitation code/);assert.match(page,/sandbox:false/);
  r=await fetch(base+"/health");const h=await r.json();assert.equal(h.pendingEnrollmentEnabled,true);assert.equal(h.paymentsEnabled,false);
  r=await fetch(base+"/validation-key.txt");assert.equal(await r.text(),"public-test-key");
  const post=(origin,body,path="/api/register-pending")=>fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify(body)});
  const payload={accessToken:"mock-valid-token",consent:true,claimedWallet:wallet,invite};
  assert.equal((await post("https://example.test",payload)).status,403);assert.equal(writes,0);assert.equal(verifications,0);
  assert.equal((await post(RENDER_ORIGIN,{...payload,accessToken:"invalid"})).status,400);assert.equal(writes,0);
  r=await post(RENDER_ORIGIN,payload);assert.equal(r.status,200);assert.deepEqual(await r.json(),{registeredPending:true,walletVerified:false,paymentEnabled:false});assert.equal(writes,1);
  assert.equal((await post(RENDER_ORIGIN,payload,"/api/create-payment")).status,404);
  assert.equal((await post(RENDER_ORIGIN,payload,"/api/register")).status,503);
 }finally{await new Promise(r=>server.close(r));}
});
async function formTest(testOnly=false){
 const elements={};
 for(const id of ["register","consent","signin","status","claimedWallet","invite","fields","intro","consentText","privacy"]){elements[id]={value:"",textContent:"",disabled:false,checked:false,dataset:{},hidden:false,addEventListener(type,fn){this[type]=fn;},focus(){}};}
 let script,posted=0;
 const context={URLSearchParams,location:{search:testOnly?"?test=1":""},document:{getElementById(id){return elements[id];},createElement(){return {};},head:{appendChild(el){script=el;}}},window:{Pi:{init(config){assert.equal(config.sandbox,false);},authenticate(scopes){assert.equal(scopes[0],"username");return Promise.resolve({user:{uid:"mock"},accessToken:"mock-token"});}}},setTimeout,clearTimeout,AbortController,fetch:async(path,opts)=>{assert.equal(path,"/api/register-pending");let data=JSON.parse(opts.body);assert.equal(data.claimedWallet,wallet);assert.equal(data.invite,invite);assert.equal(data.consent,true);posted++;return {ok:true,json:async()=>({registeredPending:true,paymentEnabled:false})}}};
 vm.runInNewContext(registrationPage.match(/<script>([\s\S]+)<\/script>/)[1],context);
 assert.equal(script.src,"https://sdk.minepi.com/pi-sdk.js");await script.onload();
 elements.consent.checked=true;elements.consent.change();assert.equal(elements.signin.disabled,false);
 if(!testOnly){await elements.register.submit({preventDefault(){}});assert.match(elements.status.textContent,/56-character/);assert.equal(posted,0);elements.claimedWallet.value=wallet;elements.invite.value=invite;}
 await elements.register.submit({preventDefault(){}});
 assert.equal(posted,testOnly?0:1);
 assert.match(elements.status.textContent,testOnly?/Pi sign-in succeeded/:/Registration received successfully/);
 assert.equal(elements.signin.disabled,true);
}
test("Browser flow accepts validated wallet and invite only after Pi authentication",()=>formTest(false));
test("Operator test mode performs Pi login without saving identity or participant registration",()=>formTest(true));
