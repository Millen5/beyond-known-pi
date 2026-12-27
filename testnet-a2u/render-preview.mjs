// Invite-only pending Testnet registration. No payment endpoint or wallet signer.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createRegistrationServer} from "./server.mjs";
import {createExecutionHandler,createPgLedger} from "./a2u-execution.mjs";
import {createCancellationHandler} from "./a2u-cancellation.mjs";
import {createOperatorHandler} from "./operator-preflight.mjs";
import {createPostgresCandidateStore} from "./postgres-candidate-store.mjs";

import {randomBytes,createHash} from "node:crypto";
const firstWalletHash="a321dd998b3a58528f2bbe63d99d206659eeb3408f98cf89eba9e67d8524dd28";
function setupPage(res){
 const nonce=randomBytes(20).toString("hex");
 res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
 res.end(`<!doctype html><html lang="sw"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beyond • Token</title>
 <style nonce="${nonce}">body{font:17px/1.6 system-ui;color:white;background:#101126;margin:10vh auto;padding:20px;max-width:410px}h1,code{color:#efd291}button,input{padding:14px;width:100%;font:inherit;box-sizing:border-box;border-radius:12px;margin:8px 0}button{background:#efd291;color:#141629;font-weight:bold}</style>
 <small>BEYOND THE KNOWN · TESTNET</small><h1>Token ya kutuma</h1>
 <p>Tumia ikiwa token haipo kwenye Render. Itatengenezwa kwenye kifaa hiki pekee. Usimtumie mtu mwingine.</p>
 <code>PI_A2U_EXECUTION_TOKEN</code>
 <button id="make">Tengeneza na unakili</button><input id="fallback" hidden readonly aria-label="Token ya kunakili mwenyewe" autocomplete="off" spellcheck="false"><p role="status" id="msg"></p>
 <script nonce="${nonce}">
 const button=document.getElementById('make'),msg=document.getElementById('msg'),field=document.getElementById('fallback');
 let value='';
 button.onclick=async()=>{
 if(!value)value=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 button.textContent='Nakili token ileile';
 try{await navigator.clipboard.writeText(value);msg.textContent='Imenakiliwa. Bandika kwenye Value ya Render. Usipige picha.'}
 catch{field.hidden=false;field.value=value;field.focus();field.select();msg.textContent='Chagua Copy kisha bandika kwenye Value ya Render. Usipige picha.'}
 };
 </script></html>`);
 return true;
}
const secondWalletHash="9afb3038703b33d43158eae8d7babd1a9bc07e179fdb56bddca6645ba87f9403";
const thirdWalletHash="1e6ec9f860f4f4685939c6b314abb4100bc50ec347e8e85ab7c9eade18c17590";
const recipients=[null,
 ["kwanza","GD7WLF…JCUGT",firstWalletHash],
 ["pili","GBDBJO…D6W6T",secondWalletHash],
 ["tatu","GCHJBG…XY7OR",thirdWalletHash],
 ["nne","GASD2E…YX673","27abd55598968e3d770391ccb818ae4310c2ea9fc48cde9027ecc20636564cd4"],
 ["tano","GAWSJU…RVJ56","566c56fe45ac2eb21b38ba039a333e19cdf745743a39204b2a6324ed5ba3bc46"]
];
export function firstPaymentPage(res,slot=1){
 if(!Number.isInteger(slot)||!recipients[slot])throw Error("Invalid slot");
 const [ordinal,recipient]=recipients[slot];
 const nonce=randomBytes(20).toString("hex");
 res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; connect-src 'self'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
 res.end(`<!doctype html><html lang="sw"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beyond • Pi Testnet</title>
 <style nonce="${nonce}">body{background:#101126;color:#fff;font:17px/1.5 system-ui;margin:8vh auto;padding:20px;max-width:420px}small,h1{color:#efd291}code{overflow-wrap:anywhere;display:block;background:#23253c;padding:14px;border-radius:12px}input,button{font:inherit;padding:14px;border-radius:10px;box-sizing:border-box}input[type=password],button{width:100%;margin:12px 0 20px}button{background:#efd291;color:#11132a;font-weight:bold}button:disabled{opacity:.5}</style>
 <small>BEYOND THE KNOWN · TESTNET</small><h1>Mshiriki wa ${ordinal}</h1>
 <code>${recipient}</code><p>Kiasi <b>1 Test-Pi</b><br>Ada haitazidi 0.1 Test-Pi.</p>
 <label>PI_A2U_EXECUTION_TOKEN<input id="key" type="password" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
 <label><input id="ok" type="checkbox"> Nimethibitisha anwani na kiasi.</label>
 <button disabled id="send">Tuma 1 Test-Pi</button><p role="status" id="status"></p>
 <script nonce="${nonce}">
 const el=id=>document.getElementById(id), key=el('key'), ok=el('ok'), send=el('send'), out=el('status');
 let used=false;
 key.oninput=ok.onchange=()=>{send.disabled=used||!ok.checked||!/^[a-f0-9]{64}$/.test(key.value.trim())};
 send.onclick=async()=>{
 if(used||send.disabled||!confirm('Tuma 1 Test-Pi kwa ${recipient}?'))return;
 used=true;send.disabled=true;const token=key.value.trim();key.value='';ok.checked=false;
 out.textContent='Inakaguliwa…';
 try{
 const response=await fetch('/api/operator/pay-one',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({slot:${slot},network:'Pi Testnet',confirm:'SEND 1 TEST-PI'})});
 const data=await response.json();
 out.textContent=response.ok&&data.state==='completed'?'Seva imethibitisha malipo. Hakiki kwenye blockchain.':'Usirudie. Hali · '+(data.code||response.status);
 }catch{out.textContent='Matokeo hayajajulikana. Usirudie kabla ya ukaguzi.'}
 };
 </script></html>`);
 return true;
}
export const RENDER_ORIGIN="https://beyond-rewards-testnet.onrender.com";
export const registrationPage=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Beyond Rewards – Testnet</title>
<style>
:root{color-scheme:dark;font-family:system-ui,-apple-system,sans-serif;background:#141329;color:#f5f2ff}
*{box-sizing:border-box}body{margin:0;padding:24px;min-height:100vh}main{max-width:480px;margin:4vh auto;padding:24px;border:1px solid #605678;border-radius:20px;background:#18162d}h1{font-size:32px;color:#e2c78a;margin:12px 0 8px}p{line-height:1.5}small,.muted{color:#c7c1d7;font-size:13px;line-height:1.5}fieldset{border:0;padding:0;margin:24px 0 18px;min-width:0}label.field{display:block;font-size:14px;font-weight:650;margin-top:16px}input[type=text],input[type=password]{display:block;width:100%;padding:15px;margin-top:7px;border:1px solid #605678;background:#100f20;color:#fff;border-radius:10px;font:16px system-ui}input:focus{outline:2px solid #e2c78a;outline-offset:2px}label.consent{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.5}input[type=checkbox]{accent-color:#e2c78a;width:20px;height:20px;flex:none}button{display:block;width:100%;padding:16px;border:0;border-radius:10px;background:#e2c78a;color:#17152b;font-size:16px;font-weight:700;margin:20px 0 12px}button:disabled{opacity:.55}#status{padding:12px;border-radius:8px;background:#24213c;overflow-wrap:anywhere;font-size:14px;line-height:1.5}#status[data-kind=error]{border:1px solid #cf817c}#status[data-kind=success]{border:1px solid #70bc9c}[hidden]{display:none!important}
</style></head><body><main>
<small>BEYOND THE KNOWN · PI TESTNET ONLY</small><h1>Beyond Rewards</h1>
<p id="intro">Invitation-only registration for voluntary Pi Testnet testing.</p>
<form id="register" novalidate>
<fieldset id="fields">
<label class="field" for="claimedWallet">Testnet public wallet address</label>
<input id="claimedWallet" name="claimedWallet" type="text" placeholder="Enter your public wallet address" maxlength="56" autocomplete="off" autocapitalize="characters" spellcheck="false">
<label class="field" for="invite">Private invitation code</label>
<input id="invite" name="invite" type="password" placeholder="Enter your invitation code" pattern="[a-f0-9]{48}" maxlength="48" autocomplete="off" autocapitalize="none" spellcheck="false">
</fieldset>
<label class="consent"><input id="consent" type="checkbox"><span id="consentText">I consent to sharing my Pi identity and public Testnet wallet address with the campaign operator for this test.</span></label>
<button id="signin" type="submit" disabled>Sign in with Pi</button>
</form>
<p id="status" role="status" aria-live="polite">Connecting to Pi SDK…</p>
<small id="privacy">Open this page inside Pi Browser. No transfer, wallet passphrase or payment is requested. Registration does not prove wallet ownership.</small>
</main><script>
(function(){
"use strict";
const form=document.getElementById("register"),consent=document.getElementById("consent"),button=document.getElementById("signin"),status=document.getElementById("status");
const walletField=document.getElementById("claimedWallet"),inviteField=document.getElementById("invite");
const testOnly=new URLSearchParams(location.search).get("test")==="1";
const authorizeOnly=!testOnly&&new URLSearchParams(location.search).get("authorize")==="1";
let ready=false,busy=false,finished=false;
function show(message,kind){status.textContent=message;status.dataset.kind=kind||"";}
function sync(){button.disabled=!ready||busy||finished||!consent.checked;}
function timed(promise,ms,label){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label)),ms);})]).finally(()=>clearTimeout(timer));}
if(testOnly){
 document.getElementById("fields").hidden=true;
 document.getElementById("intro").textContent="Operator-only Pi sign-in test. No registration will be stored.";
 document.getElementById("consentText").textContent="I am testing the registered Testnet app.";
 document.getElementById("privacy").textContent="No identity is sent to our backend. No wallet passphrase or payment is requested.";
 button.textContent="Test Pi Sign-In";
}
if(authorizeOnly){
 document.getElementById("fields").hidden=true;
 document.getElementById("intro").textContent="Previously registered? Grant Pi permission to receive a 1 Test-Pi test payment using the same Pi account.";
 document.getElementById("consentText").textContent="I consent to allowing Beyond Rewards to use Pi payment and public wallet permissions solely for this voluntary Testnet receipt.";
 document.getElementById("privacy").textContent="No payment from you is requested. Never enter a wallet passphrase. No invitation code or new registration is required.";
 button.textContent="Authorize Testnet receipt";
}
consent.addEventListener("change",sync);
form.addEventListener("submit",async function(e){
 e.preventDefault();if(!ready||busy||finished||!consent.checked)return;
 const wallet=walletField.value.trim().toUpperCase(),code=inviteField.value.trim().toLowerCase();
 if(!testOnly&&!authorizeOnly&&!/^G[A-Z2-7]{55}$/.test(wallet)){show("Enter your 56-character public Testnet wallet address.","error");walletField.focus();return;}
 if(!testOnly&&!authorizeOnly&&!/^[a-f0-9]{48}$/.test(code)){show("Enter the private invitation code supplied by the operator.","error");inviteField.focus();return;}
 busy=true;sync();show("Waiting for Pi Browser authorization…");
 let stage="Pi authentication";
 try{
  let incomplete=false;
  const auth=await timed(window.Pi.authenticate(testOnly?["username"]:["username","payments","wallet_address"],()=>{incomplete=true;}),75000,"Pi authentication timed out");
  if(incomplete){show("An incomplete payment requires review. Nothing was submitted.","error");return;}
  if(!auth||typeof auth.accessToken!=="string"||!auth.user||!auth.user.uid)throw new Error("Incomplete authentication");
  if(!consent.checked){show("Consent withdrawn. Nothing was submitted.","error");return;}
  if(testOnly){show("Pi sign-in succeeded. No registration was stored.","success");finished=true;return;}
  stage="Registration";
  show("Pi sign-in succeeded. Saving your registration…");
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  let response;
  try{response=await fetch(authorizeOnly?"/api/authorize-payment":"/api/register-pending",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",redirect:"error",signal:controller.signal,body:JSON.stringify(authorizeOnly?{accessToken:auth.accessToken,consent:true}:{accessToken:auth.accessToken,consent:true,claimedWallet:wallet,invite:code})});}
  finally{clearTimeout(timer);}
  if(!response.ok){if(authorizeOnly){show(response.status===403?"Pi did not grant the required wallet/payment permissions. Open Pi Browser and allow both.":"Authorization could not be verified. Use the exact Pi account you registered with and retry.","error");return;}show(response.status===429?"Too many requests. Please wait and retry.":"Registration could not be verified. Check your invitation code and wallet address, then retry.","error");return;}
  const result=await response.json();
  if(authorizeOnly){if(result.authorized!==true||result.paymentEnabled!==false)throw Error("Unexpected response");finished=true;show("Testnet receipt permission confirmed. No payment was sent. You may close this page.","success");return;}
  if(result.registeredPending!==true||result.paymentEnabled!==false)throw new Error("Unexpected response");
  inviteField.value="";finished=true;
  show("Registration received successfully. Wallet verification is pending. No payment was sent.","success");
 }catch(e){
  const timedOut=e&&e.message==="Pi authentication timed out";
  show(timedOut?"Pi Browser did not respond. Reload this page in Pi Browser and retry.":stage==="Pi authentication"?"Pi sign-in failed. Check that you opened the registered Testnet app in Pi Browser.":"Registration did not finish. Check your connection and retry.","error");
  if(timedOut)finished=true;
 }finally{busy=false;sync();}
});
const sdk=document.createElement("script");
sdk.src="https://sdk.minepi.com/pi-sdk.js";
const loadTimer=setTimeout(()=>{if(!ready)show("Pi SDK is not responding. Open this page in Pi Browser and reload.","error");},15000);
sdk.onload=async function(){
 clearTimeout(loadTimer);
 try{
  if(!window.Pi||typeof window.Pi.init!=="function")throw new Error("Pi SDK unavailable");
  await timed(window.Pi.init({version:"2.0",sandbox:false}),12000,"Pi initialization timed out");
  ready=true;show("Ready. "+(testOnly?"Confirm the test and sign in.":authorizeOnly?"Tick the consent box and authorize with the same Pi account.":"Enter your wallet address and invitation code, then sign in."));sync();
 }catch(e){show("Pi SDK initialization failed. Open the registered Testnet URL in Pi Browser and reload.","error");}
};
sdk.onerror=function(){clearTimeout(loadTimer);show("Could not load Pi SDK. Check your connection and reload inside Pi Browser.","error");};
document.head.appendChild(sdk);
})();
</script></body></html>`;

export function createRenderRegistrationServer({pendingStore,pendingVerify,origin=RENDER_ORIGIN,validationKey=null,operatorHandler=null}={}){
 return createRegistrationServer({origin,pendingEnrollment:true,pendingStore,pendingVerify,pageOverride:registrationPage,validationKey,operatorHandler});
}

export async function start(){
 let pool,server;
 try{
  if(process.env.PI_TESTNET_WALLET_SECRET||process.env.PI_TESTNET_API_KEY)throw new Error("Payment credentials must not be present in the registration service");
  const url=new URL(process.env.DATABASE_URL||"");
  if(!["postgres:","postgresql:"].includes(url.protocol)||!/^ep-young-art-bhiz9zv6(?:-pooler)?\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname)||!url.username||!url.password)throw new Error("Unexpected database endpoint");
  for(const key of ["sslcert","sslkey","sslrootcert","uselibpqcompat"])url.searchParams.delete(key);
  url.searchParams.set("sslmode","verify-full");
  const {default:pg}=await import("pg");
  pool=new pg.Pool({connectionString:url.toString(),max:2,connectionTimeoutMillis:10000,query_timeout:10000,idleTimeoutMillis:20000});
  pool.on("error",()=>console.warn("Idle database connection interrupted."));
  const pendingStore=createPostgresCandidateStore(pool);
  await pendingStore.ready();
  const access=await pool.query("SELECT has_table_privilege(current_user,'beyond_rewards.invitations','SELECT') AND has_table_privilege(current_user,'beyond_rewards.pending_candidates','SELECT') AND has_table_privilege(current_user,'beyond_rewards.pending_candidates','INSERT') AND has_table_privilege(current_user,'beyond_rewards.pending_candidates','UPDATE') AS allowed");
  if(access.rows[0]?.allowed!==true)throw new Error("Missing registration privileges");
  console.log("Database ready; invitations=5 registrations="+await pendingStore.count());
  let validationKey=null;
  try{const key=readFileSync(new URL("../validation-key.txt",import.meta.url),"utf8");if(/^[a-fA-F0-9]{128}\s*$/.test(key))validationKey=key;}catch{}
  const readOnly=createOperatorHandler({origin:RENDER_ORIGIN,counts:async()=>({registered:Number(await pendingStore.count()),paymentAuthorized:Number((await pool.query("SELECT count(*)::int AS n FROM beyond_rewards.pending_candidates WHERE payment_scopes_granted_at IS NOT NULL")).rows[0].n),ledger:await createPgLedger(pool).summary()}),blockedPlan:async()=>(await pool.query("SELECT slot,uid,wallet,source,network,amount,payment_id FROM beyond_rewards.a2u_testnet_ledger WHERE state='blocked' AND payment_id IS NOT NULL ORDER BY slot LIMIT 1")).rows[0]});
  const execute=createExecutionHandler({origin:RENDER_ORIGIN,pool,makeLedger(db){
   const ledger=createPgLedger(db);
   return {...ledger,async preview(slot){
    const plan=await ledger.preview(slot);
    if(createHash("sha256").update(plan.wallet).digest("hex")!==recipients[slot][2])throw Error("Recipient changed");
    return plan;
   }};
  }});
  const cancel=createCancellationHandler({origin:RENDER_ORIGIN,pool});
  const operatorHandler=(req,res,path)=>path==="/operator/setup"&&req.method==="GET"?setupPage(res):path==="/operator/fourth"&&req.method==="GET"?firstPaymentPage(res,4):path==="/operator/fifth"&&req.method==="GET"?firstPaymentPage(res,5):path==="/operator/third"&&req.method==="GET"?firstPaymentPage(res,3):path==="/operator/second"&&req.method==="GET"?firstPaymentPage(res,2):path==="/operator/first"&&req.method==="GET"?firstPaymentPage(res):path==="/api/operator/pay-one"?execute(req,res,path):path==="/api/operator/cancel-one"?cancel(req,res,path):readOnly(req,res,path);
  server=createRenderRegistrationServer({pendingStore,validationKey,operatorHandler});
  server.requestTimeout=25000;server.headersTimeout=10000;
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(Number(process.env.PORT||10000),"0.0.0.0",resolve);});
  console.log("Invite-only registration online; payments disabled.");
  const shutdown=()=>server.close(()=>void pool.end().finally(()=>process.exit(0)));
  process.once("SIGTERM",shutdown);process.once("SIGINT",shutdown);
 }catch{
  console.error("Registration startup failed; database readiness, endpoint, or configuration did not pass (details suppressed).");
  if(server?.listening)server.close();
  if(pool)await pool.end().catch(()=>{});
  process.exitCode=1;
 }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)void start();
