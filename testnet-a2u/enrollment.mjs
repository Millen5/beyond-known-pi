// Safe diagnostic codes only. Never log tokens or API response bodies.
export const enrollmentReasons=["CONSENT_OR_TOKEN_MISSING","PI_API_UNREACHABLE","PI_API_TOKEN_REJECTED","PI_API_HTTP_ERROR","PI_API_INVALID_JSON","PI_UID_MISSING","PI_WALLET_MISSING","PI_WALLET_INVALID"];
export async function verifyIdentity({accessToken,consent}={},fetcher=fetch){
 if(consent!==true||typeof accessToken!=="string"||!accessToken.trim()||accessToken.length>8192)throw Error("CONSENT_OR_TOKEN_MISSING");
 let r;
 try{r=await fetcher("https://api.minepi.com/v2/me",{headers:{Authorization:"Bearer "+accessToken},redirect:"error",signal:AbortSignal.timeout(10000)});}catch{throw Error("PI_API_UNREACHABLE");}
 if(!r.ok)throw Error([401,403].includes(r.status)?"PI_API_TOKEN_REJECTED":"PI_API_HTTP_ERROR");
 let u;try{u=await r.json();}catch{throw Error("PI_API_INVALID_JSON");}
 if(typeof u?.uid!=="string"||!u.uid)throw Error("PI_UID_MISSING");
 return {uid:u.uid,wallet:typeof u.wallet_address==="string"&&/^G[A-Z2-7]{55}$/.test(u.wallet_address)?u.wallet_address:null,walletScopeGranted:Array.isArray(u.credentials?.scopes)&&u.credentials.scopes.includes("wallet_address"),paymentsScopeGranted:Array.isArray(u.credentials?.scopes)&&u.credentials.scopes.includes("payments"),walletInvalid:u.wallet_address!=null&&u.wallet_address!==""&&!(typeof u.wallet_address==="string"&&/^G[A-Z2-7]{55}$/.test(u.wallet_address))};
}
export async function verifyEnrollment(input,fetcher=fetch){
 const identity=await verifyIdentity(input,fetcher);
 if(identity.walletInvalid)throw Error("PI_WALLET_INVALID");
 if(typeof identity.wallet!=="string"||!identity.wallet)throw Error("PI_WALLET_MISSING");
 return {uid:identity.uid,wallet:identity.wallet};
}
// App context and network must be verified separately before registration or payment.
