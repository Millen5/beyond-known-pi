import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {openCandidateStore} from "./candidate-store.mjs";
const source="G"+"A".repeat(55),wallets=["B","C","D","E","F"].map(c=>"G"+c.repeat(55));
const tokens=wallets.map((_,i)=>"mock-invite-"+String(i).repeat(32));
const invites=wallets.map((wallet,i)=>({wallet,hash:createHash("sha256").update(tokens[i]).digest("hex")}));
const claim=i=>({verifiedUid:"mock-uid-"+i,claimedWallet:wallets[i],invite:tokens[i],consent:true});
test("pending intake remains unverified, private and idempotent after restart",()=>{
 const dir=mkdtempSync(join(tmpdir(),"beyond-candidate-"));let s;
 try{
 const path=join(dir,"candidates.sqlite");
 s=openCandidateStore(path,{source,invites});
 assert.deepEqual(s.registerPending(claim(0)),{registeredPending:true,walletVerified:false,paymentEnabled:false});
 s.close();s=openCandidateStore(path,{source,invites});
 s.registerPending(claim(0));assert.equal(s.count(),1);
 assert.throws(()=>s.registerPending({...claim(0),verifiedUid:"different-uid"}));
 assert.throws(()=>s.registerPending({...claim(1),verifiedUid:claim(0).verifiedUid}));
 assert.throws(()=>s.registerPending({...claim(1),invite:tokens[0]}));
 assert.throws(()=>s.registerPending({...claim(1),consent:false}));
 assert.throws(()=>s.registerPending({...claim(1),verifiedUid:""}));
 for(let i=1;i<5;i++)s.registerPending(claim(i));
 assert.equal(s.count(),5);
 }finally{s?.close();rmSync(dir,{recursive:true,force:true});}
});
test("rejects duplicate invitations and app wallet as candidate",()=>{
 const dir=mkdtempSync(join(tmpdir(),"beyond-candidate-"));
 try{const p=join(dir,"c.sqlite");assert.throws(()=>openCandidateStore(p,{source,invites:[...invites.slice(0,4),{...invites[4],hash:invites[0].hash}]}));assert.throws(()=>openCandidateStore(p,{source,invites:[...invites.slice(0,4),{...invites[4],wallet:source}]}));}finally{rmSync(dir,{recursive:true,force:true});}
});
