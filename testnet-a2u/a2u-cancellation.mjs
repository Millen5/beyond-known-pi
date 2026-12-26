// Owner-approved cancellation of a single unsent, blocked Pi Testnet payment.
// No signing, new payment or arbitrary recipient mutation is possible.
import {timingSafeEqual} from "node:crypto";
import {createPiClient} from "./a2u-execution.mjs";
import {APP_WALLET} from "./operator-preflight.mjs";
const NETWORK="Pi Testnet";
const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,28}$/.test(id);
const fail=message=>{throw new Error(message);};
function checkPayment(payment,plan){
 if(!payment||payment.identifier!==plan.payment_id||payment.network!==NETWORK||
 payment.direction!=="app_to_user"||payment.user_uid!==plan.uid||payment.from_address!==APP_WALLET||
 payment.amount!==1||payment.transaction!==null||payment.status?.transaction_verified!==false||
 payment.status?.developer_completed!==false||typeof payment.status?.cancelled!=="boolean")fail("PAYMENT_NOT_SAFE_TO_CANCEL");
 // The wrong to_address is precisely the reason this unsent payment is being cancelled.
}
export async function cancelBlocked({plan,pi,id}){
 if(!validId(id)||!plan||plan.slot!==1||plan.payment_id!==id||plan.state!=="blocked"||
 plan.failure_stage!=="PI_PAYMENT_MISMATCH"||plan.txid!==null||plan.source!==APP_WALLET||
 plan.network!==NETWORK||Number(plan.amount)!==1)fail("BLOCKED_PLAN_MISMATCH");
 const before=await pi.get(id);checkPayment(before,plan);
 if(!before.status.cancelled){
  const incomplete=await pi.incomplete();
  if(incomplete.length!==1||incomplete[0].identifier!==id)fail("INCOMPLETE_LIST_MISMATCH");
  checkPayment(incomplete[0],plan);
  if(incomplete[0].status.cancelled!==false||before.status.user_cancelled!==false)fail("PAYMENT_STATUS_MISMATCH");
  await pi.cancel(id);
 }
 const after=await pi.get(id);checkPayment(after,plan);
 if(after.status.cancelled!==true)fail("CANCELLATION_UNVERIFIED");
 const outstanding=await pi.incomplete();
 if(outstanding.some(p=>p.identifier===id))fail("CANCELLED_PAYMENT_STILL_INCOMPLETE");
 return {slot:1,state:"cancelled",network:NETWORK,transactionAbsent:true,incompleteCount:outstanding.length};
}
export function createCancellationHandler({origin,pool,config=process.env,createPi=createPiClient}){
 let active=false;
 return async(req,res,path)=>{
  if(path!=="/api/operator/cancel-one")return false;
  const reply=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(body));return true;};
  if(req.method!=="POST"||req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return reply(403,{error:"Denied"});
  const token=config.PI_A2U_CANCEL_TOKEN,auth=req.headers.authorization,id=config.PI_A2U_CANCEL_ID;
  if(!/^[a-f0-9]{64}$/.test(token||"")||!validId(id)||typeof auth!=="string"||
  !/^Bearer [a-f0-9]{64}$/.test(auth)||!timingSafeEqual(Buffer.from(token),Buffer.from(auth.slice(7))))return reply(403,{error:"Denied"});
  // Cancellation cannot be enabled while the payment execution gate is enabled.
  if(config.PI_A2U_EXECUTION_TOKEN)return reply(409,{error:"Execution gate must be disabled"});
  if(active)return reply(409,{error:"Cancellation already active"});active=true;
  try{
   let body="";for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>256)return reply(413,{error:"Too large"});}
   const approval=JSON.parse(body);
   if(approval.slot!==1||approval.confirm!=="CANCEL UNSENT TESTNET PAYMENT"||approval.network!==NETWORK)return reply(400,{error:"Explicit cancellation approval required"});
   const r=await pool.query("SELECT slot,uid,wallet,source,network,amount,state,payment_id,txid,failure_stage FROM beyond_rewards.a2u_testnet_ledger WHERE slot=1 AND payment_id=$1",[id]);
   if(r.rowCount!==1)return reply(409,{error:"Blocked payment not found"});
   return reply(200,await cancelBlocked({plan:r.rows[0],pi:createPi(config.PI_A2U_API_KEY),id}));
  }catch{return reply(409,{state:"unverified",error:"Inspect cancellation status before retrying"});}
  finally{active=false;}
 };
}
