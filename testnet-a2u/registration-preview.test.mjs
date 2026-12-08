import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {openCandidateStore} from "./candidate-store.mjs";
const script=fileURLToPath(new URL("./registration-preview.mjs",import.meta.url));
const source="GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL";
const wallets=["A","B","C","D","E","F","H"].map(c=>"G"+c.repeat(55));
test("offline roster replacement preserves existing registrations and retained codes",()=>{
 const home=mkdtempSync(join(tmpdir(),"beyond-replace-"));let store;
 const run=(action,...args)=>spawnSync(process.execPath,[script,action,...args],{env:{...process.env,HOME:home},encoding:"utf8"});
 const dir=join(home,".beyond-known-pi-testnet"),file=join(dir,"invitations.json");
 const read=()=>JSON.parse(readFileSync(file,"utf8"));
 try{
 assert.equal(run("init",...wallets.slice(0,5)).status,0);
 const old=read();
 store=openCandidateStore(join(dir,"candidates.sqlite"),{source,invites:old.map(r=>({wallet:r.wallet,hash:createHash("sha256").update(r.code).digest("hex")}))});
 store.registerPending({verifiedUid:"mock-user",claimedWallet:old[0].wallet,invite:old[0].code,consent:true});store.close();store=null;
 assert.notEqual(run("replace",...wallets.slice(1,6)).status,0);assert.deepEqual(read(),old);
 const next=[wallets[0],wallets[2],wallets[5],wallets[1],wallets[6]];
 assert.equal(run("replace",...next).status,0);
 const rows=read();assert.deepEqual(rows.map(r=>r.wallet),next);assert.equal(rows[0].code,old[0].code);assert.equal(rows[1].code,old[2].code);assert.equal(rows[3].code,old[1].code);
 assert.match(run("status").stdout,/Pending participants: 1\/5/);
 assert.equal(run("replace",...next).status,0);assert.deepEqual(read(),rows);
 }finally{store?.close();rmSync(home,{recursive:true,force:true});}
});
