// Public migration preview: read-only database check, no authentication or payments.
import http from "node:http";
const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beyond Rewards Testnet</title><style>body{font:16px system-ui;background:#141329;color:#fff;padding:24px}main{max-width:480px;margin:8vh auto;border:1px solid #605678;border-radius:20px;padding:26px}h1{color:#e2c78a}small{color:#c7c1d7}</style></head><body><main><small>BEYOND THE KNOWN · TESTNET ONLY</small><h1>Beyond Rewards</h1><p>Registration is not yet available on this address. Existing registrations remain in the original database.</p><p>No sign-in, wallet passphrase or payment is requested.</p></main></body></html>';
const server=http.createServer((req,res)=>{
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
 const path=new URL(req.url,"http://localhost").pathname;
 if(req.method==="GET"&&path==="/health"){res.writeHead(200,{"Content-Type":"application/json"});return res.end(JSON.stringify({ok:true,mode:"migration-preview",pendingEnrollmentEnabled:false,paymentsEnabled:false}));}
 if(req.method==="GET"&&path==="/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(page);}
 res.writeHead(404);res.end("Not found");
});
server.listen(Number(process.env.PORT||10000),"0.0.0.0",()=>console.log("Migration preview online; registration and payments disabled."));

// Read-only database probe. Never print the connection string or raw driver errors.
async function probeDatabase(){
 let pool;
 try{
  const url=new URL(process.env.DATABASE_URL||"");
  if(!["postgres:","postgresql:"].includes(url.protocol)||!/^ep-young-art-bhiz9zv6(?:-pooler)?\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname)||!url.username||!url.password)throw Error("Unexpected database endpoint");
  url.searchParams.delete("sslcert");url.searchParams.delete("sslkey");url.searchParams.delete("sslrootcert");url.searchParams.delete("uselibpqcompat");url.searchParams.set("sslmode","verify-full");
  const {default:pg}=await import("pg");
  pool=new pg.Pool({connectionString:url.toString(),max:1,connectionTimeoutMillis:10000,query_timeout:10000});
  const client=await pool.connect();
  try{
   await client.query("BEGIN READ ONLY");
   await client.query("SELECT 1");
   const r=await client.query("SELECT to_regclass('beyond_rewards.invitations') IS NOT NULL AS invitations, to_regclass('beyond_rewards.pending_candidates') IS NOT NULL AS candidates");
   const ready=r.rows[0].invitations&&r.rows[0].candidates;
   if(ready){
    const n=await client.query("SELECT (SELECT count(*) FROM beyond_rewards.invitations)::int AS invitations,(SELECT count(*) FROM beyond_rewards.pending_candidates)::int AS registrations");
    console.log("Database connected; invitations="+n.rows[0].invitations+" registrations="+n.rows[0].registrations);
   }else console.log("Database connected; migration schema pending.");
   await client.query("ROLLBACK");
  }finally{client.release();}
 }catch(e){console.warn("Database connection probe failed; verify driver, endpoint and credentials (details suppressed).");}
 finally{if(pool)await pool.end().catch(()=>{});}
}

void probeDatabase();
process.on("SIGTERM",()=>server.close(()=>process.exit(0)));
