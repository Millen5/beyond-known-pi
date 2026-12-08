// Identity enrollment handler; no payments, secrets or token persistence.
export async function verifyEnrollment({accessToken,consent},fetcher=fetch){
 if(consent!==true||typeof accessToken!=="string"||!accessToken.trim()||accessToken.length>8192)throw Error("Consent and token required");
 const r=await fetcher("https://api.minepi.com/v2/me",{headers:{Authorization:"Bearer "+accessToken},redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Identity verification failed");
 const u=await r.json();
 if(typeof u.uid!=="string"||!u.uid||typeof u.wallet_address!=="string"||!/^G[A-Z2-7]{55}$/.test(u.wallet_address))throw Error("Wallet scope or identity missing");
 return {uid:u.uid,wallet:u.wallet_address};
}
// Caller must validate Testnet app context, allowlist, wallet ownership/network,
// enforce request limits and persist registration in durable private storage.
// No HTTP route is enabled until those deployment prerequisites are met.
