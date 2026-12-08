// One-time operator-only import from the original local SQLite store.
// Run on the ORIGINAL Codespace after the old registration server has stopped.
// Keep the connection URL in a temporary environment variable, never in arguments or git.
import {DatabaseSync} from "node:sqlite";
import {readFileSync,lstatSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {buildMigration} from "./postgres-export.mjs";
import {createHash} from "node:crypto";
let db,pool,client,stage="preflight";
try{
 if(process.env.CODESPACE_NAME!=="effective-eureka-v6wqxr445v5hw76p")throw Error("Wrong Codespace");
 const processes=execFileSync("ps",["-eo","comm,args"],{encoding:"utf8"});
 if(processes.split("\n").some(s=>/^\s*node\s/.test(s)&&/registration-preview\.mjs\s+serve(?:\s|$)/.test(s)))throw Error("Original registration server still running");
 const url=new URL(process.env.BEYOND_MIGRATION_URL||"");
 if(!["postgres:","postgresql:"].includes(url.protocol)||!/^ep-young-art-bhiz9zv6(?:-pooler)?\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname)||!url.username||!url.password)throw Error("Unexpected Neon endpoint");
 for(const k of ["sslcert","sslkey","sslrootcert","uselibpqcompat"])url.searchParams.delete(k);
 url.searchParams.set("sslmode","verify-full");
 const dir=join(homedir(),".beyond-known-pi-testnet"),config=join(dir,"invitations.json"),dbpath=join(dir,"candidates.sqlite");
 for(const p of [dir,config,dbpath]){const st=lstatSync(p);if(st.isSymbolicLink()||(p!==dbpath&&(st.mode&0o077)!==0))throw Error("Private source required");}
 const invites=JSON.parse(readFileSync(config,"utf8"));
 db=new DatabaseSync(dbpath,{readOnly:true});
 const rows=db.prepare("SELECT uid,claimed_wallet,consented_at FROM pending_candidates ORDER BY claimed_wallet").all();
 if(rows.length<1)throw Error("Expected existing registration missing");
 const sql=buildMigration(invites,rows);
 stage="database connection";
 const {default:pg}=await import("pg");
 pool=new pg.Pool({connectionString:url.toString(),max:1,connectionTimeoutMillis:15000,statement_timeout:20000});
 client=await pool.connect();
 stage="atomic import";
 await client.query(sql);
 stage="verification";
 const a=await client.query("SELECT wallet,slot,code_hash FROM beyond_rewards.invitations ORDER BY slot");
 const b=await client.query("SELECT uid,claimed_wallet,to_char(consented_at,'YYYY-MM-DD HH24:MI:SS') AS consented_at FROM beyond_rewards.pending_candidates ORDER BY claimed_wallet");
 const equal=a.rows.length===5&&a.rows.every((r,i)=>r.wallet===invites[i].wallet&&r.slot===i+1&&r.code_hash===createHash("sha256").update(invites[i].code).digest("hex"))&&b.rows.length===rows.length&&b.rows.every((r,i)=>r.uid===rows[i].uid&&r.claimed_wallet===rows[i].claimed_wallet&&r.consented_at===rows[i].consented_at);
 if(!equal)throw Error("Imported records differ");
 console.log("MIGRATION VERIFIED | Invitations: 5/5 | Registrations: "+rows.length+"/5 | Original database retained | Payments disabled");
}catch(e){
 if(client)await client.query("ROLLBACK").catch(()=>{});
 console.error("Migration stopped at "+stage+". No original records changed. If import reached the database, check counts before retrying.");
 process.exitCode=1;
}finally{client?.release();if(pool)await pool.end().catch(()=>{});db?.close();}
