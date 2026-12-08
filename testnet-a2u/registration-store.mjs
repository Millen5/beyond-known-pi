import {DatabaseSync} from "node:sqlite";
export function openRegistrationStore(path,allowlist){
 if(typeof path!=="string"||!path||path===":memory:")throw Error("Durable private path required");
 if(!Array.isArray(allowlist)||allowlist.length!==5||new Set(allowlist).size!==5||allowlist.some(w=>!/^G[A-Z2-7]{55}$/.test(w)))throw Error("Five distinct configured wallets required");
 const allowed=new Set(allowlist);
 const db=new DatabaseSync(path);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS volunteers(uid TEXT PRIMARY KEY NOT NULL,wallet TEXT UNIQUE NOT NULL,consented_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);");
 const count=db.prepare("SELECT count(*) AS n FROM volunteers");
 return {
 register({uid,wallet}){
  if(typeof uid!=="string"||!uid||!allowed.has(wallet))throw Error("Participant not approved");
  db.exec("BEGIN IMMEDIATE");
  try{
   const existing=db.prepare("SELECT wallet FROM volunteers WHERE uid=?").get(uid);
   if(existing){if(existing.wallet!==wallet)throw Error("Identity conflict");}
   else {
    if(count.get().n>=5)throw Error("Campaign full");
    db.prepare("INSERT INTO volunteers(uid,wallet) VALUES(?,?)").run(uid,wallet);
   }
   db.exec("COMMIT");return {registered:true};
  }catch(e){db.exec("ROLLBACK");throw e;}
 },
 count(){return count.get().n;},
 close(){db.close();}
 };
}
// Supply only server-verified identity, wallet and consent. Keep database outside public web root.
// This store neither authenticates users nor submits payments.
