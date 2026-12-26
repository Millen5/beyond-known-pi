// Owner-only read-only preflight for the fixed Pi Testnet wallet. No payment mutations.
import {createPrivateKey,createPublicKey,timingSafeEqual} from "node:crypto";
export const APP_WALLET="GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL";
const ALPHABET="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function crc(buf){let c=0;for(const b of buf){c^=b<<8;for(let i=0;i<8;i++)c=((c&0x8000)?(c<<1)^0x1021:c<<1)&65535;}return c;}
function decode(str){if(typeof str!=="string"||! /^[A-Z2-7]{56}$/.test(str))throw Error("Invalid key format");let n=0,bits=0;const a=[];for(const ch of str){n=(n<<5)|ALPHABET.indexOf(ch);bits+=5;if(bits>=8){bits-=8;a.push((n>>>bits)&255);}}const b=Buffer.from(a);if(b.length!==35||b.readUInt16LE(33)!==crc(b.subarray(0,33)))throw Error("Invalid key checksum");return b;}
function encode(bytes){let n=0,bits=0,out="";for(const b of bytes){n=(n<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=ALPHABET[(n>>>bits)&31];}}if(bits)out+=ALPHABET[(n<<(5-bits))&31];return out;}
export function publicFromSeed(seed){const b=decode(seed);if(b[0]!==144)throw Error("Not a signing seed");const key=createPrivateKey({key:Buffer.concat([Buffer.from("302e020100300506032b657004220420","hex"),b.subarray(1,33)]),format:"der",type:"pkcs8"});const pub=createPublicKey(key).export({format:"der",type:"spki"}).subarray(-32);const out=Buffer.alloc(35);out[0]=48;pub.copy(out,1);out.writeUInt16LE(crc(out.subarray(0,33)),33);return encode(out);}
// Return only comparisons, never payment identifiers, recipient addresses or user identities.
export function paymentComparison(p,plan){
 return {
  identifierMatches:p?.identifier===plan.payment_id,
  networkMatches:p?.network===plan.network,
  directionMatches:p?.direction==="app_to_user",
  userMatches:p?.user_uid===plan.uid,
  sourceMatches:p?.from_address===plan.source,
  walletMatches:p?.to_address===plan.wallet,
  amountMatches:Number(p?.amount)===Number(plan.amount),
  amountType:typeof p?.amount,
  transactionAbsent:p?.transaction===null,
  statusPresent:!!p?.status,
  cancelledFalse:p?.status?.cancelled===false,
  userCancelledFalse:p?.status?.user_cancelled===false,
  developerCompletedFalse:p?.status?.developer_completed===false,
  transactionVerifiedFalse:p?.status?.transaction_verified===false
 };
}
export async function checkPreflight({config,fetcher=fetch,counts,blockedPlan}){
 let signerMatches=false;try{signerMatches=publicFromSeed(config.PI_A2U_WALLET_SEED)===APP_WALLET;}catch{}
 const registrations=await counts();
 let apiReadable=false,incompleteCount=null,networkEvidence="unconfirmed",diagnostic=null;
 const key=config.PI_A2U_API_KEY;
 if(typeof key==="string"&&key.trim()&&!/[\r\n]/.test(key)){
  try{
   const r=await fetcher("https://api.minepi.com/v2/payments/incomplete_server_payments",{method:"GET",headers:{Authorization:"Key "+key,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)});
   if(r.ok){const d=await r.json();if(Array.isArray(d.incomplete_server_payments)){apiReadable=true;incompleteCount=d.incomplete_server_payments.length;networkEvidence=incompleteCount===0?"empty-no-proof":d.incomplete_server_payments.every(p=>p.network==="Pi Testnet"&&p.from_address===APP_WALLET)?"testnet":"mismatch";
    if(blockedPlan&&incompleteCount>0){
     const plan=await blockedPlan();
     if(plan&&/^[a-zA-Z0-9_-]{1,28}$/.test(plan.payment_id)){
      const item=d.incomplete_server_payments.find(x=>x.identifier===plan.payment_id);
      const detail=await fetcher("https://api.minepi.com/v2/payments/"+encodeURIComponent(plan.payment_id),{method:"GET",headers:{Authorization:"Key "+key,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(10000)});
      diagnostic={slot:plan.slot,incompleteMatches:item?paymentComparison(item,plan):null,detail:detail.ok?paymentComparison(await detail.json(),plan):null,detailStatus:detail.status??null};
     }
    }
   }}
  }catch{}
 }
 return {signerMatches,apiReadable,incompleteCount,networkEvidence,registrations,network:"Pi Testnet",paymentEnabled:false,diagnostic};
}
const html=`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Beyond Rewards | Operator Check</title><style>body{margin:0;background:#141329;color:#f5f2ff;font:16px system-ui;padding:24px}main{max-width:460px;margin:8vh auto;padding:24px;background:#18162d;border:1px solid #605678;border-radius:20px}h1{color:#e2c78a;font-size:28px}p{line-height:1.5}label{display:block;margin-top:25px}input,button{box-sizing:border-box;width:100%;padding:14px;margin-top:12px;border-radius:10px;font:16px system-ui}input{background:#100f20;color:white;border:1px solid #605678}button{border:0;background:#e2c78a;color:#17152b;font-weight:700}button:disabled{opacity:.6}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#24213c;padding:12px;border-radius:8px}</style><main><small>OWNER ONLY · PI TESTNET</small><h1>Payment readiness check</h1><p>Checks the configured app wallet and server API. No payment can be created or sent here.</p><form id="form"><label for="token">Operator access code</label><input id="token" type="password" autocomplete="off" required><button id="go">Run read-only check</button></form><pre id="out" role="status">Awaiting operator access.</pre><small>Never enter a wallet seed or Pi API key on this page.</small></main><script>
document.getElementById("form").addEventListener("submit",async e=>{e.preventDefault();const t=document.getElementById("token"),b=document.getElementById("go"),o=document.getElementById("out");b.disabled=true;o.textContent="Checking…";try{const r=await fetch("/api/operator/preflight",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t.value},body:"{}"});t.value="";if(!r.ok){o.textContent="Check unavailable or authorization failed.";return;}const v=await r.json();o.textContent="Wallet key matches: "+(v.signerMatches?"YES":"NO")+"\\nPi API access: "+(v.apiReadable?"YES":"NO")+"\\nIncomplete payments: "+(v.incompleteCount??"Unknown")+"\\nNetwork evidence: "+v.networkEvidence+"\\nRegistered: "+v.registrations.registered+"/5\\nPayment sending: DISABLED";}catch{o.textContent="Connection failed. Try again.";}finally{b.disabled=false;}});
</script></html>`;
export function createOperatorHandler({origin,config=process.env,fetcher=fetch,counts,blockedPlan}){
 let active=false,lastFailed=0,failureCount=0;
 return async function(req,res,path){
  if(path!=="/operator"&&path!=="/api/operator/preflight")return false;
  const json=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(body));return true;};
  if(path==="/operator"&&req.method==="GET"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","X-Frame-Options":"DENY"});res.end(html);return true;}
  if(path!=="/api/operator/preflight"||req.method!=="POST")return json(404,{error:"Not found"});
  if(req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return json(403,{error:"Denied"});
  if(Date.now()-lastFailed>60000)failureCount=0;
  if(failureCount>=8)return json(429,{error:"Try later"});
  const expected=config.PI_A2U_OPERATOR_TOKEN;
  const supplied=req.headers.authorization;
  let auth=false;if(typeof expected==="string"&&/^[a-f0-9]{64}$/.test(expected)&&typeof supplied==="string"&&/^Bearer [a-f0-9]{64}$/.test(supplied)){auth=timingSafeEqual(Buffer.from(supplied.slice(7)),Buffer.from(expected));}
  if(!auth){lastFailed=Date.now();failureCount++;return json(403,{error:"Denied"});}
  if(active)return json(429,{error:"Try later"});
  active=true;try{return json(200,await checkPreflight({config,fetcher,counts,blockedPlan}));}catch{return json(503,{error:"Check unavailable"});}finally{active=false;}
 };
}
