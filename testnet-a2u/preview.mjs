// Offline orchestration only. No real payment creation, signing or submission.
import {planReward,NETWORK} from "./policy.mjs";
import {verifyPioneer} from "./pi-auth.mjs";
import {validateA2U,paymentRequest} from "./payment-contract.mjs";
export async function previewReward({token,recipientWallet,verifiedWallet,claims,approved,source,fetcher}) {
 const identity=await verifyPioneer(token,fetcher);
 if (typeof verifiedWallet!=="string" || recipientWallet!==verifiedWallet) throw new Error("Wallet verification required");
 const plan=planReward({user:{uid:identity.uid,wallet:verifiedWallet,verified:true},paymentNetwork:NETWORK,claims,approved,expectedWallet:source});
 return {mode:"preview_only",plan,request:paymentRequest(plan.uid)};
}
export function inspectPaymentResponse(payment,preview) {
 if(preview?.mode!=="preview_only") throw new Error("Preview required");
 return validateA2U(payment,{uid:preview.plan.uid,source:preview.plan.source,wallet:preview.plan.wallet});
}
// verifiedWallet must come from trusted server-side verification, never request input.
// This module is not an HTTP endpoint and cannot initiate payments.
