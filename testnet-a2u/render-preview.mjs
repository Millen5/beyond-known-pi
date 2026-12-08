// Public migration preview: no credentials, no database writes, no authentication, no payments.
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
process.on("SIGTERM",()=>server.close(()=>process.exit(0)));
