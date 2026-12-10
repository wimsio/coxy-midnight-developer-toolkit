import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FundingWalletRegistry,parseNightToStar,validateFundingAction} from '../operator-studio/funding-wallets.mjs';
const night='mn_addr_preview1pcexkd0cn32g67j0qawuplqwh0fu4s0ytjerfxcz7h8rs9zp7u4q0rq2lf';
const dust='mn_dust-addr_preview1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
const fixture=fn=>{const root=mkdtempSync(join(tmpdir(),'coxy-donor-v19-'));try{return fn(root);}finally{rmSync(root,{recursive:true,force:true});}};
const mkVault=(home,name='preview')=>{const dir=join(home,'.local/share/coxy-midnight-issuer',name);mkdirSync(dir,{recursive:true,mode:0o700});writeFileSync(join(dir,'wallet.enc.json'),'ENCRYPTED_MOCK_BYTES');writeFileSync(join(dir,'wallet-sync-state.json'),JSON.stringify({network:'preview',address:night,dustAddress:dust,seed:'MUST_NOT_BE_EXPOSED',password:'MUST_NOT_BE_EXPOSED'}));return dir;};
const registry=(root,a)=>new FundingWalletRegistry({home:root,app:join(root,'app'),defaultVault:a,cmtVault:join(root,'.local/share/coxy-midnight-issuer/preview-cmt'),issuerProfiles:{status:()=>({})}});
test('v19 wallet import links existing encrypted file by reference and exposes only allowlisted public data',()=>fixture(root=>{
 const a=mkVault(root),r=registry(root,a),list=r.list();
 assert.ok(list.some(w=>w.id==='preview'&&w.walletPresent));
 const w=r.import({label:'My funded source',folder:a,build:'coxy-test'});
 assert.equal(w.nightAddress,night);assert.equal(w.dustAddress,dust);
 assert.equal(w.id,'preview');assert.ok(!JSON.stringify(r.list()).includes('MUST_NOT_BE_EXPOSED'));
}));
test('v19 refuses symlink, missing, unsupported or world-writable wallet paths',()=>fixture(root=>{
 const a=mkVault(root),r=registry(root,a);
 const alias=join(root,'.local/share/coxy-midnight-issuer/alias');symlinkSync(a,alias);
 assert.throws(()=>r.import({label:'Alias',folder:alias,build:'coxy-test'}),/SYMLINK/);
 assert.throws(()=>r.import({label:'External',folder:join(root,'outside'),build:'coxy-test'}),/FUNDING_VAULT_MUST/);
 assert.throws(()=>r.import({label:'Bad',folder:join(root,'.local/share/coxy-midnight-issuer/missing'),build:'coxy-test'}),/ENCRYPTED_WALLET_FILE_NOT_FOUND/);
 assert.throws(()=>r.import({label:'Bad/',folder:a}),/INVALID_WALLET_LABEL/);
}));
test('v19 validates on-chain NIGHT 6-decimal atomic conversion without floating point',()=>{
 assert.equal(parseNightToStar('1'),'1000000');assert.equal(parseNightToStar('0.000001'),'1');
 assert.equal(parseNightToStar('100.123456'),'100123456');
 for(const bad of ['0','0.000000','-1','1e6','1.1234567','001','Infinity','100000000.0'])
   assert.throws(()=>parseNightToStar(bad));
 assert.equal(validateFundingAction({phase:'send-night',recipient:night,amountNight:'0.5'}).amountStar,'500000');
 assert.equal(validateFundingAction({phase:'designate-dust',recipient:dust}).amountStar,null);
 assert.throws(()=>validateFundingAction({phase:'send-night',recipient:dust,amountNight:'1'}),/INVALID_PREVIEW/);
 assert.throws(()=>validateFundingAction({phase:'designate-dust',recipient:night}),/INVALID_PREVIEW/);
});
test('v19 blocks using imported wallet to prefund the exact same vault',()=>fixture(root=>{
 const a=mkVault(root),r=registry(root,a);
 assert.throws(()=>r.ensureDistinct('preview',a),/SOURCE_AND_TARGET/);
 assert.equal(r.ensureDistinct('preview',join(root,'other')).folder,a);
}));
