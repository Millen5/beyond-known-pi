import {test} from "node:test";
import assert from "node:assert/strict";
import {cancelBlocked} from "./a2u-cancellation.mjs";
import {APP_WALLET} from "./operator-preflight.mjs";
const plan={slot:1,payment_id:"example",uid:"uid",wallet:"claimed",source:APP_WALLET,network:"Pi Testnet",amount:"1.0000000",state:"blocked",failure_stage:"PI_PAYMENT_MISMATCH",txid:null};
function fixture(change={}){
 let cancelled=false,calls=0;
 const payment=()=>({identifier:"example",user_uid:"uid",from_address:APP_WALLET,to_address:"different",direction:"app_to_user",network:"Pi Testnet",amount:1,transaction:null,status:{cancelled,user_cancelled:false,developer_completed:false,transaction_verified:false},...change});
 return {pi:{get:async()=>payment(),incomplete:async()=>cancelled?[]:[payment()],cancel:async()=>{calls++;cancelled=true;}},calls:()=>calls};
}
test("Cancels only the specific unsent Testnet payment and verifies it is gone from incomplete list",async()=>{const f=fixture();const r=await cancelBlocked({plan,pi:f.pi,id:"example"});assert.equal(r.state,"cancelled");assert.equal(r.incompleteCount,0);assert.equal(f.calls(),1);await cancelBlocked({plan,pi:f.pi,id:"example"});assert.equal(f.calls(),1);});
for(const [field,value] of [["network","Pi Network"],["transaction",{txid:"already sent"}],["amount",2],["user_uid","other"]])test("Refuses unsafe cancellation with different "+field,async()=>{const f=fixture({[field]:value});await assert.rejects(cancelBlocked({plan,pi:f.pi,id:"example"}));assert.equal(f.calls(),0);});
test("Refuses wrong slot or transaction hash",async()=>{const f=fixture();await assert.rejects(cancelBlocked({plan:{...plan,slot:2},pi:f.pi,id:"example"}));await assert.rejects(cancelBlocked({plan:{...plan,txid:"sent"},pi:f.pi,id:"example"}));assert.equal(f.calls(),0);});
