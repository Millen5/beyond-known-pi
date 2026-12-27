import http from "node:http";
import {readFileSync} from "node:fs";
import {verifyEnrollment,verifyIdentity,enrollmentReasons} from "./enrollment.mjs";
import {openRegistrationStore} from "./registration-store.mjs";
export function createRegistrationServer({store,origin,verify=verifyEnrollment,probeVerify=verify===verifyEnrollment?verifyIdentity:verify,liveEnrollment=false,identityProbe=false,probeProxyOrigin=null,pendingStore=null,pendingEnrollment=false,pendingVerify=verifyIdentity,pendingProxyOrigin=null,pageOverride=null,validationKey=null,operatorHandler=null}){
 if(pendingEnrollment&&(!pendingStore||typeof pendingStore.registerPending!=="function"||new URL(origin).protocol!=="https:"))throw Error("Pending enrollment requires private store and HTTPS origin");
 const page=pageOverride??readFileSync(new URL("./rewards.html",import.meta.url));
 const allowedOrigin=new URL(origin).origin;
 let active=0;
 return http.createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
  const reply=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(body));};
  let pathname;
  try { pathname=new URL(req.url,"http://localhost").pathname; } catch { return reply(400,{error:"Invalid URL"}); }
  if(operatorHandler&&await operatorHandler(req,res,pathname))return;
  if(req.method==="GET"&&pathname==="/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(page);}
  if(req.method==="GET"&&pathname==="/validation-key.txt"&&typeof validationKey==="string"&&validationKey.length>0){res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8"});return res.end(validationKey);}
  if(req.method==="GET"&&pathname==="/health")return reply(200,{ok:true,mode:"registration-only",enrollmentEnabled:liveEnrollment,identityProbeEnabled:identityProbe,pendingEnrollmentEnabled:pendingEnrollment,paymentsEnabled:false});
  const probing=pathname==="/api/verify-identity";
  const pending=pathname==="/api/register-pending";
  const authorizing=pathname==="/api/authorize-payment";
  if(req.method!=="POST"||(!probing&&!pending&&!authorizing&&pathname!=="/api/register"))return reply(404,{error:"Not found"});
  if(probing?!identityProbe:(pending||authorizing)?!pendingEnrollment:!liveEnrollment)return reply(503,{error:"Enrollment not enabled"});
  const originAccepted=req.headers.origin===allowedOrigin||(probing&&identityProbe&&probeProxyOrigin!==null&&req.headers.origin===probeProxyOrigin);
  const pendingProxyAccepted=pending&&pendingEnrollment&&pendingProxyOrigin!==null&&req.headers.origin===pendingProxyOrigin&&req.headers["x-beyond-registration"]==="v1";
  if(!(originAccepted||pendingProxyAccepted)||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||"")){
   const reason=!(originAccepted||pendingProxyAccepted)?(req.headers.origin===undefined?"ORIGIN_MISSING":req.headers.origin==="null"?"ORIGIN_NULL":"ORIGIN_MISMATCH"):"CONTENT_TYPE_INVALID";
   if(probing){
    const safeOrigin=(value)=>{try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.origin:"invalid";}catch{return value==="null"?"null":"missing-or-invalid";}};
    console.info("Identity probe rejected: "+reason+" | received="+safeOrigin(req.headers.origin)+" | expected="+safeOrigin(allowedOrigin));
   }
   return reply(403,{error:"Request rejected",...(probing?{reason}:{})});
  }
  if(active>=3)return reply(429,{error:"Try later"});
  active++;
  try{
   let body="";for await(const chunk of req){body+=chunk.toString();if(Buffer.byteLength(body)>12000){reply(413,{error:"Request too large"});return;}}
   const input=JSON.parse(body);
   if(authorizing){
    if(typeof pendingStore.authorizePayment!=="function")return reply(503,{error:"Authorization unavailable"});
    const identity=await pendingVerify({accessToken:input.accessToken,consent:input.consent});
    if(identity.walletScopeGranted!==true||identity.paymentsScopeGranted!==true)return reply(403,{error:"Pi payment or wallet permission not granted"});
    if(input.consent!==true)throw Error("Consent required");
    const result=await pendingStore.authorizePayment({verifiedUid:identity.uid,consent:true});
    if(result.authorized!==true)throw Error("Authorization rejected");
    return reply(200,{authorized:true,paymentEnabled:false});
   }
   if(pending){
    const identity=await pendingVerify({accessToken:input.accessToken,consent:input.consent});
    const result=await pendingStore.registerPending({verifiedUid:identity.uid,claimedWallet:input.claimedWallet,invite:input.invite,consent:input.consent,scopesGranted:identity.walletScopeGranted===true&&identity.paymentsScopeGranted===true});
    if(result.registeredPending!==true)throw Error("Pending intake rejected");
    return reply(200,{registeredPending:true,walletVerified:false,paymentEnabled:false});
   }
   const identity=await (probing?probeVerify:verify)(input);
   if(probing)return reply(200,{verified:true,walletPresent:!!identity.wallet,persisted:false});
   store.register(identity);return reply(200,{registered:true});
  }catch(e){const reason=enrollmentReasons.includes(e?.message)?e.message:"INVALID_REQUEST";return reply(400,{error:"Registration could not be verified",...(probing?{reason}:{})});}
  finally{active--;}
 });
}
// Default local preview: registration disabled until trusted Testnet app context is validated.
// No payment endpoint, signer or payment secret is used.
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const port=Number(process.env.PORT||8080);
 const origin=process.env.BEYOND_PREVIEW_ORIGIN||"http://localhost:"+port;
 const identityProbe=process.env.BEYOND_IDENTITY_PROBE==="1"&&new URL(origin).protocol==="https:";
 const probeProxyOrigin=identityProbe&&process.env.BEYOND_PROBE_LOCAL_PROXY==="1"&&port===8080&&new URL(origin).hostname===process.env.CODESPACE_NAME+"-8080.app.github.dev"?"http://localhost:8080":null;
 const server=createRegistrationServer({origin,store:null,identityProbe,probeProxyOrigin});
 server.requestTimeout=15000;server.headersTimeout=10000;
 server.listen(port,"127.0.0.1",()=>console.log("Preview; enrollment and payments disabled. Identity probe: "+identityProbe));
}
