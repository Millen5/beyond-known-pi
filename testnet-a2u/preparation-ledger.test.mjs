import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {openPreparationLedger} from "./preparation-ledger.mjs";
import {preparePayment} from "./a2u-adapter.mjs";
const source="G"+"A".repeat(55),allowlist=["B","C","D","E","F"].map(c=>"G"+c.repeat(55));
const plan=(i)=>({uid:"mock-"+i,source,wallet:allowlist[i],network:"Pi Testnet",amount:1});
test("mock A2U preparation is persistent, duplicate safe, and never submits",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"beyond-ledger-"));let ledger;
 try{
  const path=join(dir,"claims.sqlite");ledger=openPreparationLedger(path,{source,allowlist});
  let created=0;const p=plan(0);
  const sdk={createPayment:async()=>{created++;return "mock-payment"},getPayment:async()=>({identifier:"mock-payment",network:"Pi Testnet",direction:"app_to_user",user_uid:p.uid,from_address:source,to_address:p.wallet,amount:1})};
  await preparePayment({sdk,ledger,plan:p,approved:true});
  ledger.close();ledger=openPreparationLedger(path,{source,allowlist});
  await assert.rejects(()=>preparePayment({sdk,ledger,plan:p,approved:true}));
  assert.equal(created,1);
  assert.equal(ledger.summary()[0].state,"created");
  const bad=plan(1);
  await assert.rejects(()=>preparePayment({sdk:{createPayment:async()=>{throw Error("timeout")}},ledger,plan:bad,approved:true}));
  assert.ok(ledger.summary().some(r=>r.state==="reconcile"&&r.count===1));
  for(let i=2;i<5;i++)ledger.reserve(plan(i));
  assert.equal(ledger.summary().reduce((n,r)=>n+r.count,0),5);
  assert.throws(()=>ledger.reserve({...plan(0),uid:"sixth"}));
 }finally{ledger?.close();rmSync(dir,{recursive:true,force:true});}
});
test("rejects unapproved wallet, source and non-Testnet before reservation",()=>{
 const dir=mkdtempSync(join(tmpdir(),"beyond-ledger-"));let ledger;
 try{ledger=openPreparationLedger(join(dir,"claims.sqlite"),{source,allowlist});for(const p of [{...plan(0),network:"Pi Network"},{...plan(0),wallet:source},{...plan(0),source:allowlist[1]}])assert.throws(()=>ledger.reserve(p));assert.equal(ledger.summary().length,0);}finally{ledger?.close();rmSync(dir,{recursive:true,force:true});}
});
