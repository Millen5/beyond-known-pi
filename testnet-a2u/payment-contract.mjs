// Testnet payment validation. No network mutations or signing.
export function validateA2U(payment, {uid, source, wallet}) {
 if (!payment || payment.network !== "Pi Testnet" || payment.direction !== "app_to_user") throw new Error("Not a Testnet A2U payment");
 if (!uid || payment.user_uid !== uid || !source || payment.from_address !== source || !wallet || payment.to_address !== wallet) throw new Error("Payment identity mismatch");
 if (Number(payment.amount) !== 1 || typeof payment.identifier !== "string" || !payment.identifier || Buffer.byteLength(payment.identifier)>28) throw new Error("Invalid payment amount or identifier");
 if (payment.status?.cancelled || payment.status?.user_cancelled || payment.status?.developer_completed || payment.transaction) throw new Error("Reconciliation required");
 return Object.freeze({id:payment.identifier,uid,source,wallet,amount:"1",network:"Pi Testnet"});
}
export function paymentRequest(uid) {
 if(typeof uid !== "string" || !uid.trim()) throw new Error("Verified UID required");
 return {uid,amount:1,memo:"Beyond Rewards Testnet",metadata:{campaign:"beyond-a2u-test-v1"}};
}
