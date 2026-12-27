// PostgreSQL-backed pending registrations. Inject a restricted PostgreSQL query client.
// No payment operation, signing secret, or wallet-ownership claim is exposed.
import {createHash} from "node:crypto";
const digest=code=>createHash("sha256").update(code,"utf8").digest("hex");
export function createPostgresCandidateStore(client){
 if(typeof client?.query!=="function")throw Error("PostgreSQL query client required");
 return {
  async ready(){
   const r=await client.query("SELECT count(*)::int AS count FROM beyond_rewards.invitations");
   if(r.rows?.[0]?.count!==5)throw Error("Five imported invitations required");
   await client.query("SELECT count(*)::int AS count FROM beyond_rewards.pending_candidates");
  },
  async registerPending({verifiedUid,claimedWallet,invite,consent,scopesGranted=false}={}){
   if(consent!==true||typeof verifiedUid!=="string"||!verifiedUid.trim()||verifiedUid.length>256||typeof claimedWallet!=="string"||!/^G[A-Z2-7]{55}$/.test(claimedWallet)||typeof invite!=="string"||invite.length<32||invite.length>256)throw Error("Invitation or identity rejected");
   const result=await client.query(
    `INSERT INTO beyond_rewards.pending_candidates AS p(uid,claimed_wallet,consented_at,payment_scopes_granted_at)
      SELECT $1,i.wallet,(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),CASE WHEN $4::boolean THEN now() ELSE NULL END
      FROM beyond_rewards.invitations i WHERE i.wallet=$2 AND i.code_hash=$3
      ON CONFLICT (uid) DO UPDATE SET claimed_wallet=EXCLUDED.claimed_wallet,payment_scopes_granted_at=COALESCE(EXCLUDED.payment_scopes_granted_at,p.payment_scopes_granted_at)
      WHERE p.claimed_wallet=EXCLUDED.claimed_wallet RETURNING uid`,
    [verifiedUid,claimedWallet,digest(invite),scopesGranted===true]);
   if(result.rowCount!==1)throw Error("Invitation or identity rejected");
   return {registeredPending:true,walletVerified:false,paymentEnabled:false};
  },
  async authorizePayment({verifiedUid,consent}={}){
   if(consent!==true||typeof verifiedUid!=="string"||!verifiedUid||verifiedUid.length>256)throw Error("Authorization rejected");
   const result=await client.query("UPDATE beyond_rewards.pending_candidates p SET payment_scopes_granted_at=now() FROM beyond_rewards.invitations i WHERE p.uid=$1 AND p.claimed_wallet=i.wallet RETURNING 1",[verifiedUid]);
   if(result.rowCount!==1)throw Error("Registered identity required");
   return {authorized:true};
  },
  async count(){
   const r=await client.query("SELECT count(*)::int AS count FROM beyond_rewards.pending_candidates");
   return r.rows[0].count;
  }
 };
}
