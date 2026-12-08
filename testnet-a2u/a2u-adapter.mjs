// SDK lifecycle adapter. Deliberately requires an injected SDK and durable ledger.
import {paymentRequest,validateA2U} from "./payment-contract.mjs";
export async function preparePayment({sdk,ledger,plan,approved}) {
 if(approved!==true || plan?.network!=="Pi Testnet" || plan.amount!==1) throw new Error("Testnet approval required");
 // Production adapter must atomically reserve a unique UID and wallet, max 5.
 await ledger.reserve(plan);
 await ledger.markCreating(plan.uid);
 try {
  const id=await sdk.createPayment(paymentRequest(plan.uid));
  if(typeof id!=="string" || !id) throw new Error("Invalid payment ID");
  await ledger.recordPaymentId(plan.uid,id);
  const payment=await sdk.getPayment(id);
  validateA2U(payment,{uid:plan.uid,source:plan.source,wallet:plan.wallet});
  if(payment.identifier!==id) throw new Error("Payment ID mismatch");
  return {id,state:"created",requiresSeparateSubmission:true};
 } catch(e) {
  await ledger.markReconcile(plan.uid);
  throw new Error("Payment preparation failed; reconcile before retry");
 }
}
// No live SDK initialization or transaction submission is exposed here.
// The SDK and ledger must be implemented and authenticated before live use.
