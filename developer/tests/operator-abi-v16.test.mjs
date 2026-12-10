import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {inspectIssuerAbi,IssuerProfiles} from '../operator-studio/issuer-profile.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'coxy-abi-v16-'));
  const app=join(root,'workspace');
  mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed/Test/compiler'),{recursive:true});
  mkdirSync(join(app,'managed/Test/contract'),{recursive:true});mkdirSync(join(app,'managed/Test/keys'),{recursive:true});mkdirSync(join(app,'managed/Test/zkir'),{recursive:true});
  const text='pragma language_version 0.29;\n';
  writeFileSync(join(app,'contract/Test.compact'),text);
  const build=join(app,'managed/Test');
  const info={'compiler-version':'0.37.0','language-version':'0.29.0','runtime-version':'0.22.0',
    witnesses:['issuerMinterSecret','issuerNonceSeed'].map(name=>({name,'result type':{'type-name':'Bytes',length:32}})),
    circuits:[{name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret','type':{'type-name':'Bytes',length:32}}]},{name:'mintToIssuer',pure:false,proof:true,arguments:[{name:'amount'},{name:'nonceIndex'}]}]};
  writeFileSync(join(build,'compiler/contract-info.json'),JSON.stringify(info));
  writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');
  writeFileSync(join(build,'contract/index.js'),'export class Contract {}');
  for(const file of ['keys/mintToIssuer.prover','keys/mintToIssuer.verifier','zkir/mintToIssuer.zkir'])writeFileSync(join(build,file),'mock file');
  writeFileSync(join(build,'.coxy-build.json'),JSON.stringify({sha256:sha(text)}));
  const w=new ContractWorkspace({app,toolkit:root,defaultVault:join(root,'v1'),cmtVault:join(root,'v2')});
  return {root,app,w,build,info,clean:()=>rmSync(root,{recursive:true,force:true})};
}
test('v16 exact ABI compatibility shows clear positive status without wallet data',()=>{
  const f=fixture();try{const a=inspectIssuerAbi(f.w,'Test');assert.equal(a.compatible,true);assert.match(a.detail,/separate approval/);}
  finally{f.clean();}
});
test('v16 incompatible issuer reports exact witness/argument or version instead of vague unknown',()=>{
  const f=fixture();try{
    f.info.witnesses[0]['result type'].length=31;
    writeFileSync(join(f.build,'compiler/contract-info.json'),JSON.stringify(f.info));
    let a=inspectIssuerAbi(f.w,'Test');assert.equal(a.compatible,false);assert.match(a.detail,/issuerMinterSecret.*Bytes\[31\]/);
    f.info.witnesses[0]['result type'].length=32;
    f.info.circuits[1].arguments=[{name:'amount'},{name:'wrongNonce'}];
    writeFileSync(join(f.build,'compiler/contract-info.json'),JSON.stringify(f.info));
    a=inspectIssuerAbi(f.w,'Test');assert.equal(a.compatible,false);assert.match(a.detail,/wrongNonce/);
    f.info.circuits[1].arguments=[{name:'amount'},{name:'nonceIndex'}];f.info['runtime-version']='0.21.0';
    writeFileSync(join(f.build,'compiler/contract-info.json'),JSON.stringify(f.info));
    a=inspectIssuerAbi(f.w,'Test');assert.equal(a.compatible,false);assert.match(a.detail,/0.22.0.*0.21.0/);
    const ip=new IssuerProfiles({workspace:f.w,home:f.root,app:f.app,toolkit:f.root});
    assert.equal(ip.status('Test').deployReady,false);assert.match(ip.status('Test').abiDetail,/0.22.0/);
  }finally{f.clean();}
});
test('v16 browser surfaces public ABI mismatches and retains a disabled guard',()=>{
  const root=new URL('../operator-studio/',import.meta.url);
  const ui=readFileSync(new URL('studio.mjs',root),'utf8');
  const html=readFileSync(new URL('index.html',root),'utf8');
  assert.match(ui,/profile\.abiReason/);assert.match(ui,/profile\.abiDetail/);
  assert.match(ui,/\$\('deploy'\)\.disabled=active\|\|!eligible/);
  assert.match(html,/id="abiDiagnostics"/);assert.match(html,/Copy public compatibility report/);
  assert.doesNotMatch(ui,/deploy'\)\.disabled=false/);
});
