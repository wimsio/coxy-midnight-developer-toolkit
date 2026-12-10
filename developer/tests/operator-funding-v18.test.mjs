import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readPublicFundingSnapshot,validateFundingAddress,lookupPublicFundingTransaction} from '../operator-studio/funding-view.mjs';
const addr='mn_addr_preview1pcexkd0cn32g67j0qawuplqwh0fu4s0ytjerfxcz7h8rs9zp7u4q0rq2lf';
const dust='mn_dust-addr_preview1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
function fixture(fn){const root=mkdtempSync(join(tmpdir(),'coxy-public-funding-'));try{return fn(root);}finally{rmSync(root,{recursive:true,force:true});}}
test('v18 recognizes only public Preview NIGHT and DUST receiver prefixes',()=>{
  assert.equal(validateFundingAddress(addr),true);
  assert.equal(validateFundingAddress(dust,'dust'),true);
  assert.equal(validateFundingAddress(addr,'dust'),false);
  assert.equal(validateFundingAddress('mn_addr_mainnet1abc'),false);
  assert.equal(validateFundingAddress('mn_shield-addr_preview1qqqqqqqqqqqqqqqqqqqqqqqqqqq'),false);
});
test('v18 reads only allowlisted public fields from wallet sync checkpoint',()=>fixture(root=>{
  const wallet=join(root,'wallet-sync-state.json');
  writeFileSync(wallet,JSON.stringify({network:'preview',address:addr,dustAddress:dust,
    password:'DO_NOT_SHOW_THIS',seed:'DO_NOT_SHOW_THIS',nested:{privateKey:'DO_NOT_SHOW_THIS'}}));
  const result=readPublicFundingSnapshot(root);
  assert.equal(result.nightAddress,addr);assert.equal(result.dustAddress,dust);
  assert.ok(!JSON.stringify(result).includes('DO_NOT_SHOW_THIS'));
}));
test('v18 does not follow symlink to a private checkpoint',()=>fixture(root=>{
  const other=join(root,'private-file');writeFileSync(other,'SECRET_MATERIAL');
  symlinkSync(other,join(root,'wallet-sync-state.json'));
  const result=readPublicFundingSnapshot(root);
  assert.equal(result.snapshotAvailable,false);
  assert.ok(!JSON.stringify(result).includes('SECRET_MATERIAL'));
}));
test('v18 missing, malformed or wrong-network checkpoint fails closed',()=>fixture(root=>{
  assert.equal(readPublicFundingSnapshot(root).nightAddress,null);
  writeFileSync(join(root,'wallet-sync-state.json'),JSON.stringify({network:'preprod',address:addr}));
  assert.equal(readPublicFundingSnapshot(root).nightAddress,null);
  writeFileSync(join(root,'wallet-sync-state.json'),'broken');
  assert.equal(readPublicFundingSnapshot(root).nightAddress,null);
}));
test('v18 public receipt request validates input and reports SUCCESS without claiming wallet credit',async()=>{
  const hash='a'.repeat(64);
  await assert.rejects(lookupPublicFundingTransaction('wallet secret'),/PREVIEW_TRANSACTION_HASH_REQUIRED/);
  let called=0;
  const mock=async(_url,request)=>{
    called++;
    const query=JSON.parse(request.body).query;
    assert.ok(query.includes(hash));
    return {ok:true,json:async()=>({data:{transactions:[{hash,transactionResult:{status:'SUCCESS'},block:{height:471211}}]}})};
  };
  const out=await lookupPublicFundingTransaction(hash,mock);
  assert.equal(called,1);assert.equal(out.status,'SUCCESS');
  assert.match(out.note,/not proof.*wallet received/i);
});
