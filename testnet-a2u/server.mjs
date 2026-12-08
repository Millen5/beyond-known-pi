import http from "node:http";
import {readFileSync} from "node:fs";
import {verifyEnrollment} from "./enrollment.mjs";
import {openRegistrationStore} from "./registration-store.mjs";
export function createRegistrationServer({store,origin,verify=verifyEnrollment,liveEnrollment=false}){
 const page=readFileSync(new URL("./rewards.html",import.meta.url));
 const allowedOrigin=new URL(origin).origin;
 let active=0;
 return http.createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
  const reply=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(body));};
  let pathname;
  try { pathname=new URL(req.url,"http://localhost").pathname; } catch { return reply(400,{error:"Invalid URL"}); }
  if(req.method==="GET"&&pathname==="/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(page);}
  if(req.method==="GET"&&pathname==="/health")return reply(200,{ok:true,mode:"registration-only",enrollmentEnabled:liveEnrollment,paymentsEnabled:false});
  if(req.method!=="POST"||pathname!=="/api/register")return reply(404,{error:"Not found"});
  if(!liveEnrollment)return reply(503,{error:"Enrollment not enabled"});
  if(req.headers.origin!==allowedOrigin||!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return reply(403,{error:"Request rejected"});
  if(active>=3)return reply(429,{error:"Try later"});
  active++;
  try{
   let body="";for await(const chunk of req){body+=chunk.toString();if(Buffer.byteLength(body)>12000){reply(413,{error:"Request too large"});return;}}
   const identity=await verify(JSON.parse(body));
   store.register(identity);return reply(200,{registered:true});
  }catch{return reply(400,{error:"Registration could not be verified"});}
  finally{active--;}
 });
}
// Default local preview: registration disabled until trusted Testnet app context is validated.
// No payment endpoint, signer or payment secret is used.
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const port=Number(process.env.PORT||8080);
 const server=createRegistrationServer({origin:"http://localhost:"+port,store:null});
 server.requestTimeout=15000;server.headersTimeout=10000;
 server.listen(port,"127.0.0.1",()=>console.log("Local preview only; enrollment and payments disabled."));
}
