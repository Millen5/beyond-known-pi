// Manual, sequential, fixed-amount TESTNET-only payment executor.
import {Horizon,Keypair,TransactionBuilder,Asset,Operation,Memo,StrKey} from "@stellar/stellar-sdk";
import {timingSafeEqual} from "node:crypto";
import {APP_WALLET,publicFromSeed} from "./operator-preflight.mjs";
const NETWORK="Pi Testnet",CHAIN="https://api.testnet.minepi.com",PI="https://api.minepi.com/v2";
const CAMPAIGN="beyond-a2u-test-v1",AMOUNT="1.0000000", MAX_FEE=1000000; // 0.1 Test-Pi maximum fee per transaction
const paymentIdValid=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,28}$/.test(id);
const hashValid=h=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h);
class Stop extends Error{constructor(code){super(code);this.code=code;}}
const deny=code=>{throw new Stop(code);};
function checkPlan(p){if(!p||!Number.isInteger(p.slot)||p.slot<1||p.slot>5||typeof p.uid!=="string"||!p.uid||!StrKey.isValidEd25519PublicKey(p.wallet)||p.wallet===APP_WALLET||p.source!==APP_WALLET||p.network!==NETWORK||Number(p.amount)!==1)deny("INVALID_PLAN");}
function identityMatches(p,plan){return p&&p.network===NETWORK&&p.direction==="app_to_user"&&p.user_uid===plan.uid&&p.from_address===APP_WALLET&&p.to_address===plan.wallet&&typeof p.amount==="number"&&p.amount===1&&paymentIdValid(p.identifier);}
export function assertOpenPayment(p,plan,id){if(!identityMatches(p,plan)||p.identifier!==id||p.transaction!==null||!p.status||p.status.cancelled!==false||p.status.user_cancelled!==false||p.status.developer_completed!==false||p.status.transaction_verified!==false)deny("PI_PAYMENT_MISMATCH");}
export function assertCompletedPayment(p,plan,id,txid){if(!identityMatches(p,plan)||p.identifier!==id||p.status?.developer_completed!==true||p.status?.transaction_verified!==true||p.status?.cancelled!==false||p.status?.user_cancelled!==false||p.transaction?.txid!==txid||p.transaction?.verified!==true)deny("PI_COMPLETION_UNVERIFIED");}
export function createPiClient(key,fetcher=fetch){
 if(typeof key!=="string"||!key.trim()||/[\r\n]/.test(key))deny("PI_API_KEY_REQUIRED");
 const call=async(method,path,body)=>{
  let r;try{r=await fetcher(PI+path,{method,headers:{Authorization:"Key "+key,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},redirect:"error",signal:AbortSignal.timeout(15000),...(body?{body:JSON.stringify(body)}:{})});}catch{deny("PI_REQUEST_UNCERTAIN");}
  if(!r.ok)deny("PI_HTTP_"+r.status);try{return await r.json();}catch{deny("PI_RESPONSE_INVALID");}
 };
 return {
  async incomplete(){const d=await call("GET","/payments/incomplete_server_payments");if(!Array.isArray(d.incomplete_server_payments))deny("PI_RESPONSE_INVALID");return d.incomplete_server_payments;},
  create(plan){return call("POST","/payments",{payment:{uid:plan.uid,amount:1,memo:"Beyond Rewards Testnet",metadata:{campaign:CAMPAIGN,slot:plan.slot}}});},
  get(id){if(!paymentIdValid(id))deny("INVALID_PAYMENT_ID");return call("GET","/payments/"+encodeURIComponent(id));},
  cancel(id){if(!paymentIdValid(id))deny("INVALID_PAYMENT_ID");return call("POST","/payments/"+encodeURIComponent(id)+"/cancel",{});},
  complete(id,txid){if(!paymentIdValid(id)||!hashValid(txid))deny("INVALID_PAYMENT_REFERENCE");return call("POST","/payments/"+encodeURIComponent(id)+"/complete",{txid});}
 };
}
export function buildTestnetTransaction(plan,id,from,fee){
 checkPlan(plan);if(!paymentIdValid(id)||!Number.isInteger(fee)||fee<1||fee>MAX_FEE)deny("INVALID_TRANSACTION_INPUT");
 const tx=new TransactionBuilder(from,{fee:String(fee),networkPassphrase:NETWORK}).addOperation(Operation.payment({destination:plan.wallet,asset:Asset.native(),amount:AMOUNT})).addMemo(Memo.text(id)).setTimeout(180).build();
 if(tx.source!==APP_WALLET||tx.operations.length!==1||tx.operations[0].destination!==plan.wallet||tx.operations[0].amount!==AMOUNT||!tx.operations[0].asset.isNative()||Buffer.from(tx.memo.value).toString("utf8")!==id||Number(tx.fee)>MAX_FEE)deny("SIGNED_TRANSACTION_MISMATCH");
 return tx;
}
export function transactionHash(tx){return Buffer.from(tx.hash()).toString("hex");}
export function createChainClient(seed,server=new Horizon.Server(CHAIN,{timeout:15000})){
 if(publicFromSeed(seed)!==APP_WALLET)deny("WALLET_KEY_MISMATCH");const key=Keypair.fromSecret(seed);if(key.publicKey()!==APP_WALLET)deny("WALLET_KEY_MISMATCH");
 return {
  async readiness(plan){const [from,to,fee]=await Promise.all([server.loadAccount(APP_WALLET),server.loadAccount(plan.wallet),server.fetchBaseFee()]);if(from.accountId()!==APP_WALLET||to.accountId()!==plan.wallet||!Number.isInteger(fee)||fee<1||fee>MAX_FEE)deny("CHAIN_ACCOUNT_OR_FEE_INVALID");return {from,fee};},
  async sign(plan,id){const {from,fee}=await this.readiness(plan);const tx=buildTestnetTransaction(plan,id,from,fee);
   tx.sign(key);const hash=transactionHash(tx);if(!hashValid(hash))deny("INVALID_TX_HASH");return {tx,hash};},
  async submit(signed){const r=await server.submitTransaction(signed.tx);if(r.hash!==signed.hash||r.successful!==true)deny("CHAIN_SUBMISSION_UNVERIFIED");return r.hash;},
  async confirm(plan,id,txid){const t=await server.transactions().transaction(txid).call();if(t.hash!==txid||t.successful!==true||t.source_account!==APP_WALLET||t.memo!==id||t.operation_count!==1||Number(t.fee_charged)>MAX_FEE)deny("CHAIN_TX_MISMATCH");
   const ops=await server.operations().forTransaction(txid).call();const o=ops.records?.[0];if(ops.records?.length!==1||o?.type!=="payment"||o.from!==APP_WALLET||o.to!==plan.wallet||o.asset_type!=="native"||Number(o.amount)!==1)deny("CHAIN_OPERATION_MISMATCH");return true;}
 };
}
export function createPgLedger(pool){
 const table="beyond_rewards.a2u_testnet_ledger";
 return {
  async preview(slot){const r=await pool.query("SELECT l.slot,l.uid,l.wallet,l.source,l.network,l.amount,l.state FROM "+table+" l JOIN beyond_rewards.invitations i ON i.slot=l.slot AND i.wallet=l.wallet JOIN beyond_rewards.pending_candidates p ON p.uid=l.uid AND p.claimed_wallet=l.wallet AND p.payment_scopes_granted_at IS NOT NULL WHERE l.slot=$1",[slot]);const p=r.rows[0];if(r.rowCount!==1||p.state!=="pending")deny("SLOT_NOT_PENDING");checkPlan(p);return p;},
  async reserve(plan){const c=await pool.connect();try{await c.query("BEGIN");await c.query("SELECT pg_advisory_xact_lock(753120561)");
   const r=await c.query("SELECT slot,uid,wallet,source,network,amount,state FROM "+table+" ORDER BY slot FOR UPDATE");if(r.rowCount!==5||r.rows.some(p=>p.slot<plan.slot?p.state!=="completed":p.state!=="pending"))deny("CAMPAIGN_SEQUENCE_BLOCKED");const p=r.rows[plan.slot-1];checkPlan(p);if(p.uid!==plan.uid||p.wallet!==plan.wallet)deny("CAMPAIGN_CHANGED");
   const match=await c.query("SELECT 1 FROM beyond_rewards.invitations i JOIN beyond_rewards.pending_candidates p ON p.claimed_wallet=i.wallet WHERE i.slot=$1 AND i.wallet=$2 AND p.uid=$3 AND p.payment_scopes_granted_at IS NOT NULL",[plan.slot,plan.wallet,plan.uid]);if(match.rowCount!==1)deny("CAMPAIGN_CHANGED");
   if((await c.query("UPDATE "+table+" SET state='creating',updated_at=now() WHERE slot=$1 AND state='pending'",[plan.slot])).rowCount!==1)deny("SLOT_ALREADY_RESERVED");await c.query("COMMIT");
  }catch(e){await c.query("ROLLBACK").catch(()=>{});throw e;}finally{c.release();}},
  async recordId(slot,id){if(!paymentIdValid(id))deny("INVALID_PAYMENT_ID");if((await pool.query("UPDATE "+table+" SET state='created',payment_id=$2,updated_at=now() WHERE slot=$1 AND state='creating'",[slot,id])).rowCount!==1)deny("LEDGER_ID_FAILED");},
  async recordSigned(slot,hash){if(!hashValid(hash))deny("INVALID_TX_HASH");if((await pool.query("UPDATE "+table+" SET state='signed',txid=$2,updated_at=now() WHERE slot=$1 AND state='created'",[slot,hash])).rowCount!==1)deny("LEDGER_SIGN_FAILED");},
  async markSubmitted(slot){if((await pool.query("UPDATE "+table+" SET state='submitted',updated_at=now() WHERE slot=$1 AND state='signed'",[slot])).rowCount!==1)deny("LEDGER_SUBMIT_FAILED");},
  async markCompleted(slot){if((await pool.query("UPDATE "+table+" SET state='completed',updated_at=now() WHERE slot=$1 AND state='submitted'",[slot])).rowCount!==1)deny("LEDGER_COMPLETE_FAILED");},
  async block(slot,code){await pool.query("UPDATE "+table+" SET state='blocked',failure_stage=$2,updated_at=now() WHERE slot=$1 AND state IN ('creating','created','signed','submitted')",[slot,code]);},
  async summary(){const r=await pool.query("SELECT slot,state,amount,txid,failure_stage FROM "+table+" ORDER BY slot");return r.rows;}
 };
}
export async function executeOne({slot,ledger,pi,chain,approved}){
 if(approved!==true||!Number.isInteger(slot)||slot<1||slot>5)deny("EXPLICIT_APPROVAL_REQUIRED");
 let reserved=false,stage="READINESS",paymentId=null,txid=null;
 try{
  const plan=await ledger.preview(slot);checkPlan(plan);
  if((await pi.incomplete()).length!==0)deny("INCOMPLETE_PI_PAYMENT");
  await chain.readiness(plan);
  await ledger.reserve(plan);reserved=true;
  stage="CREATE";const raw=await pi.create(plan);
  paymentId=raw?.identifier;if(!paymentIdValid(paymentId))deny("PI_PAYMENT_ID_MISSING");
  await ledger.recordId(slot,paymentId);
  assertOpenPayment(raw,plan,paymentId);
  stage="REFETCH";assertOpenPayment(await pi.get(paymentId),plan,paymentId);
  stage="SIGN";const signed=await chain.sign(plan,paymentId);txid=signed.hash;await ledger.recordSigned(slot,txid);
  stage="SUBMIT";if(await chain.submit(signed)!==txid)deny("CHAIN_HASH_MISMATCH");await ledger.markSubmitted(slot);
  stage="VERIFY_CHAIN";await chain.confirm(plan,paymentId,txid);
  stage="COMPLETE";await pi.complete(paymentId,txid);
  stage="VERIFY_PI";assertCompletedPayment(await pi.get(paymentId),plan,paymentId,txid);
  await ledger.markCompleted(slot);return {slot,state:"completed",amount:1,network:NETWORK,txid};
 }catch(e){const code=e instanceof Stop?e.code:stage+"_FAILED";if(reserved)await ledger.block(slot,code).catch(()=>{});return {slot,state:reserved?"blocked":"not_started",code,txid:hashValid(txid)?txid:null};}
}
export function createExecutionHandler({origin,pool,config=process.env,createPi=createPiClient,createChain=createChainClient,makeLedger=createPgLedger}){
 let active=false;let fails=0,lastFail=0;
 return async(req,res,path)=>{
  if(path!=="/api/operator/pay-one")return false;
  const reply=(status,data)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(data));return true;};
  if(req.method!=="POST"||req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return reply(403,{error:"Denied"});
  if(Date.now()-lastFail>60000)fails=0;if(fails>=8)return reply(429,{error:"Try later"});
  const token=config.PI_A2U_EXECUTION_TOKEN,auth=req.headers.authorization;
  if(typeof token!=="string"||! /^[a-f0-9]{64}$/.test(token)||typeof auth!=="string"||! /^Bearer [a-f0-9]{64}$/.test(auth)||!timingSafeEqual(Buffer.from(token),Buffer.from(auth.slice(7)))){fails++;lastFail=Date.now();return reply(403,{error:"Denied"});}
  if(active)return reply(409,{error:"Payment operation already active"});active=true;
  try{
   let str="";for await(const b of req){str+=b.toString();if(Buffer.byteLength(str)>256)return reply(413,{error:"Too large"});}
   const body=JSON.parse(str);
   if(!Number.isInteger(body.slot)||body.slot<1||body.slot>5||body.confirm!=="SEND 1 TEST-PI"||body.network!==NETWORK)return reply(400,{error:"Explicit Testnet approval required"});
   const result=await executeOne({slot:body.slot,approved:true,ledger:makeLedger(pool),pi:createPi(config.PI_A2U_API_KEY),chain:createChain(config.PI_A2U_WALLET_SEED)});
   return reply(result.state==="completed"?200:409,result);
  }catch{return reply(503,{error:"Payment operation unavailable; inspect ledger before retrying"});}
  finally{active=false;}
 };
}
