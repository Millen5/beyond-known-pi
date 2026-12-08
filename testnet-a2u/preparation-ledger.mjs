// Isolated Testnet preparation ledger. No signing, broadcasting or network calls.
import {DatabaseSync} from "node:sqlite";
import {readFileSync,statSync} from "node:fs";
import {isAbsolute,dirname} from "node:path";
export function openPreparationLedger(path,{allowlist,source}){
 const valid=w=>typeof w==="string"&&/^G[A-Z2-7]{55}$/.test(w);
 if(!isAbsolute(path)||path===":memory:"||(statSync(dirname(path)).mode&0o077)!==0)throw Error("Private absolute database directory required");
 if(!valid(source)||!Array.isArray(allowlist)||allowlist.length!==5||new Set(allowlist).size!==5||allowlist.some(w=>!valid(w)||w===source))throw Error("Invalid campaign configuration");
 const db=new DatabaseSync(path);
 db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
 db.exec(readFileSync(new URL("./ledger.sql",import.meta.url),"utf8"));
 const allowed=new Set(allowlist);
 const transition=(uid,from,to)=>{const r=db.prepare("UPDATE reward_claims SET state=? WHERE uid=? AND state=?").run(to,uid,from);if(r.changes!==1)throw Error("Invalid state transition");};
 return {
 reserve(plan){
  if(!plan||typeof plan.uid!=="string"||!plan.uid.trim()||plan.source!==source||!allowed.has(plan.wallet)||plan.network!=="Pi Testnet"||plan.amount!==1)throw Error("Invalid Testnet plan");
  db.exec("BEGIN IMMEDIATE");
  try{
   const used=new Set(db.prepare("SELECT slot FROM reward_claims").all().map(r=>r.slot));
   const slot=[1,2,3,4,5].find(n=>!used.has(n));
   if(!slot)throw Error("Campaign full");
   db.prepare("INSERT INTO reward_claims(slot,uid,wallet) VALUES(?,?,?)").run(slot,plan.uid,plan.wallet);
   db.exec("COMMIT");
  }catch(e){db.exec("ROLLBACK");throw e;}
 },
 markCreating(uid){transition(uid,"reserved","creating");},
 recordPaymentId(uid,id){if(typeof id!=="string"||!id||Buffer.byteLength(id)>28)throw Error("Invalid payment ID");if(db.prepare("UPDATE reward_claims SET payment_id=?,state='created' WHERE uid=? AND state='creating'").run(id,uid).changes!==1)throw Error("Invalid state transition");},
 markReconcile(uid){if(db.prepare("UPDATE reward_claims SET state='reconcile' WHERE uid=? AND state IN ('creating','created')").run(uid).changes!==1)throw Error("Invalid state transition");},
 summary(){return db.prepare("SELECT state,count(*) AS count FROM reward_claims GROUP BY state ORDER BY state").all();},
 close(){db.close();}
 };
}
