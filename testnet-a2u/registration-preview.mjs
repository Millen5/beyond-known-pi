// Operator-only commands. Keep configuration outside the repository.
import {mkdirSync,readFileSync,writeFileSync,statSync,lstatSync,existsSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {randomBytes,createHash} from "node:crypto";
import {openCandidateStore} from "./candidate-store.mjs";
import {createRegistrationServer} from "./server.mjs";
const source="GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL";
const dir=join(homedir(),".beyond-known-pi-testnet"),file=join(dir,"invitations.json");
const valid=w=>typeof w==="string"&&/^G[A-Z2-7]{55}$/.test(w);
const hash=s=>createHash("sha256").update(s).digest("hex");
function privateDir(){mkdirSync(dir,{recursive:true,mode:0o700});const st=lstatSync(dir);if(!st.isDirectory()||(st.mode&0o077)!==0)throw Error("Private directory required");}
function config(){privateDir();const st=lstatSync(file);if(!st.isFile()||(st.mode&0o077)!==0)throw Error("Private configuration required");return JSON.parse(readFileSync(file,"utf8"));}
function storeFor(rows){return openCandidateStore(join(dir,"candidates.sqlite"),{source,invites:rows.map(({wallet,code})=>({wallet,hash:hash(code)}))});}
const [action,...args]=process.argv.slice(2);
try{
 if(action==="init"){
  if(args.length!==5||new Set(args).size!==5||args.some(w=>!valid(w)||w===source))throw Error("Exactly five distinct recipient addresses required");
  privateDir();
  if(existsSync(file)){
   const rows=config();if(rows.map(r=>r.wallet).join(",")!==args.join(","))throw Error("Existing campaign differs; do not overwrite");
   console.log("Existing invitation configuration retained.");
  }else{
   writeFileSync(file,JSON.stringify(args.map(wallet=>({wallet,code:randomBytes(24).toString("hex")}))),{mode:0o600,flag:"wx"});
   console.log("Five private invitations initialized.");
  }
 }else if(action==="show"){
  const i=Number(args[0]);if(!Number.isInteger(i)||i<1||i>5)throw Error("Use show with number 1-5");
  const row=config()[i-1];console.log("Recipient "+i+" | "+row.wallet);console.log("Private invitation: "+row.code);
 }else if(action==="status"){
  const s=storeFor(config());try{console.log("Pending participants: "+s.count()+"/5");}finally{s.close();}
 }else if(action==="serve"){
  if(process.env.PI_TESTNET_WALLET_SECRET||process.env.PI_TESTNET_API_KEY)throw Error("Launch public registration without payment credentials");
  const name=process.env.CODESPACE_NAME;if(!name||!/^[a-z0-9-]+$/.test(name))throw Error("Expected Codespace");
  const origin="https://"+name+"-8080.app.github.dev";
  const store=storeFor(config());
  const server=createRegistrationServer({origin,pendingEnrollment:true,pendingStore:store,pendingProxyOrigin:"http://localhost:8080"});
  server.requestTimeout=15000;server.headersTimeout=10000;
  server.on("error",()=>{console.error("Cannot start registration server; check port 8080");store.close();process.exitCode=1;});
  server.listen(8080,"127.0.0.1",()=>console.log("Pending registration active. Payments disabled."));
 }else throw Error("Use init, show, status or serve");
}catch(e){console.error("Registration command failed: "+e.message);process.exitCode=1;}
