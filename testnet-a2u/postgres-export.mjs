// Creates a private SQL snapshot for transfer into a dedicated PostgreSQL database.
// Does not connect to the internet, modify SQLite, or print UIDs/invitation codes.
import {DatabaseSync} from "node:sqlite";
import {readFileSync,writeFileSync,lstatSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {randomBytes,createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const source="GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL";
const hash=s=>createHash("sha256").update(s).digest("hex");
const sqlText=s=>"convert_from(decode('"+Buffer.from(s,"utf8").toString("hex")+"','hex'),'UTF8')";
export function buildMigration(invitations,rows){
 if(!Array.isArray(invitations)||invitations.length!==5||new Set(invitations.map(r=>r.wallet)).size!==5||new Set(invitations.map(r=>r.code)).size!==5||invitations.some(r=>typeof r.wallet!=="string"||!/^G[A-Z2-7]{55}$/.test(r.wallet)||r.wallet===source||typeof r.code!=="string"||r.code.length<32||r.code.length>256))throw Error("Invalid invitation configuration");
 const wallets=new Set(invitations.map(r=>r.wallet));
 if(!Array.isArray(rows)||rows.length>5||new Set(rows.map(r=>r.uid)).size!==rows.length||new Set(rows.map(r=>r.claimed_wallet)).size!==rows.length||rows.some(r=>typeof r.uid!=="string"||!r.uid.trim()||r.uid.length>256||!wallets.has(r.claimed_wallet)||typeof r.consented_at!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.consented_at)))throw Error("Invalid candidate snapshot");
 const sql=["BEGIN;",readFileSync(new URL("./postgres-schema.sql",import.meta.url),"utf8"),"LOCK TABLE beyond_rewards.invitations, beyond_rewards.pending_candidates IN ACCESS EXCLUSIVE MODE;","DO $$ BEGIN IF EXISTS (SELECT 1 FROM beyond_rewards.invitations) OR EXISTS (SELECT 1 FROM beyond_rewards.pending_candidates) THEN RAISE EXCEPTION 'Target is not empty; import stopped'; END IF; END $$;"];
 invitations.forEach((r,i)=>sql.push("INSERT INTO beyond_rewards.invitations(wallet,slot,code_hash) VALUES ("+sqlText(r.wallet)+","+(i+1)+","+sqlText(hash(r.code))+");"));
 rows.forEach(r=>sql.push("INSERT INTO beyond_rewards.pending_candidates(uid,claimed_wallet,consented_at) VALUES ("+sqlText(r.uid)+","+sqlText(r.claimed_wallet)+","+sqlText(r.consented_at)+"::timestamp);"));
 sql.push("COMMIT;");
 return sql.join("\n")+"\n";
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 let db;
 try{
 const dir=join(homedir(),".beyond-known-pi-testnet"),config=join(dir,"invitations.json"),dbpath=join(dir,"candidates.sqlite");
 if(process.argv[2]!=="--offline-snapshot")throw Error("Stop registration before final snapshot; use --offline-snapshot only after stopping it");
 for(const path of [dir,config,dbpath]){const st=lstatSync(path);if(st.isSymbolicLink()||(st.mode&0o077)!==0&&path!==dbpath)throw Error("Private source required");}
 const invites=JSON.parse(readFileSync(config,"utf8"));db=new DatabaseSync(dbpath,{readOnly:true});
 const rows=db.prepare("SELECT uid,claimed_wallet,consented_at FROM pending_candidates ORDER BY claimed_wallet").all();
 const name="migration-"+randomBytes(8).toString("hex")+".sql";
 writeFileSync(join(dir,name),buildMigration(invites,rows),{mode:0o600,flag:"wx"});
 console.log("Private snapshot created: "+name+" | Registrations: "+rows.length+"/5. Do not share the SQL file in chat.");
 }catch(e){console.error("Snapshot failed; no source records changed.");process.exitCode=1;}finally{db?.close();}
}
