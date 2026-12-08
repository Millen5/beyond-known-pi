// Pending recipient intake only. A claimed wallet is NOT a verified wallet.
// No payment API, signer or network call is used here.
import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
import {statSync} from "node:fs";
import {isAbsolute,dirname} from "node:path";
const digest=s=>createHash("sha256").update(s,"utf8").digest();
const walletFormat=w=>typeof w==="string"&&/^G[A-Z2-7]{55}$/.test(w);
export function openCandidateStore(path,{invites,source}){
 if(!isAbsolute(path)||(statSync(dirname(path)).mode&0o077)!==0)throw Error("Private database directory required");
 if(!walletFormat(source)||!Array.isArray(invites)||invites.length!==5||new Set(invites.map(i=>i.wallet)).size!==5||new Set(invites.map(i=>i.hash)).size!==5||invites.some(i=>!walletFormat(i.wallet)||i.wallet===source||typeof i.hash!=="string"||!(/^[a-f0-9]{64}$/.test(i.hash))))throw Error("Five distinct private invitations required");
 const allowed=new Map(invites.map(i=>[i.wallet,Buffer.from(i.hash,"hex")]));
 const db=new DatabaseSync(path);
 db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS pending_candidates(uid TEXT PRIMARY KEY NOT NULL,claimed_wallet TEXT UNIQUE NOT NULL,consented_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);");
 return {
  // Invoke only with a UID independently returned by the trusted Pi API.
  // Invitation binds the claim to an operator-approved wallet, not proof of ownership.
  registerPending({verifiedUid,claimedWallet,invite,consent}={}){
   if(consent!==true||typeof verifiedUid!=="string"||!verifiedUid.trim()||verifiedUid.length>256||typeof invite!=="string"||invite.length<32||invite.length>256||!allowed.has(claimedWallet)||!timingSafeEqual(digest(invite),allowed.get(claimedWallet)))throw Error("Invitation or identity rejected");
   db.exec("BEGIN IMMEDIATE");
   try{
    const existing=db.prepare("SELECT claimed_wallet FROM pending_candidates WHERE uid=?").get(verifiedUid);
    if(existing){if(existing.claimed_wallet!==claimedWallet)throw Error("Identity conflict");}
    else{
     if(db.prepare("SELECT count(*) AS n FROM pending_candidates").get().n>=5)throw Error("Campaign full");
     db.prepare("INSERT INTO pending_candidates(uid,claimed_wallet) VALUES(?,?)").run(verifiedUid,claimedWallet);
    }
    db.exec("COMMIT");
    return {registeredPending:true,walletVerified:false,paymentEnabled:false};
   }catch(e){db.exec("ROLLBACK");throw e;}
  },
  count(){return db.prepare("SELECT count(*) AS n FROM pending_candidates").get().n;},
  close(){db.close();}
 };
}
