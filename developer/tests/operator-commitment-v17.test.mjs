import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {inspectIssuerAbi, IssuerProfiles} from '../operator-studio/issuer-profile.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'coxy-derive-v17-'));
  const app=join(root,'app');const name='Test';
  for(const path of ['contract','managed/Test/compiler','managed/Test/contract','managed/Test/keys','managed/Test/zkir'])mkdirSync(join(app,path),{recursive:true});
  const source='pragma language_version 0.29;\n// public test-only source for ABI checks\n';
  writeFileSync(join(app,'contract/Test.compact'),source);
  const build=join(app,'managed/Test');
  const info={'compiler-version':'0.37.0','language-version':'0.29.0','runtime-version':'0.22.0',
    witnesses:['issuerMinterSecret','issuerNonceSeed'].map(name=>({name,'result type':{'type-name':'Bytes',length:32}})),
    circuits:[{name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret',type:{'type-name':'Bytes',length:32}}]},
      {name:'mintToIssuer',pure:false,proof:true,arguments:[{name:'amount'},{name:'nonceIndex'}]}]};
  const save=()=>writeFileSync(join(build,'compiler/contract-info.json'),JSON.stringify(info));save();
  writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');
  writeFileSync(join(build,'contract/index.js'),'export class Contract {}');
  for(const path of ['keys/mintToIssuer.prover','keys/mintToIssuer.verifier','zkir/mintToIssuer.zkir'])writeFileSync(join(build,path),'fixture placeholder');
  writeFileSync(join(build,'.coxy-build.json'),JSON.stringify({sha256:sha(source)}));
  const workspace=new ContractWorkspace({app,toolkit:root,defaultVault:join(root,'default'),cmtVault:join(root,'cmt')});
  return {root,app,name,workspace,build,info,save,cleanup:()=>rmSync(root,{recursive:true,force:true})};
}
test('v17 recognizes original deriveIssuerCommitment and mintToIssuer ABI; no deployment occurs',()=>{
  const f=fixture();try{
    const report=inspectIssuerAbi(f.workspace,'Test');
    assert.equal(report.compatible,true);assert.equal(report.reason,'SUPPORTED_CMT_STYLE_ISSUER_ABI');
    assert.match(report.detail,/not an audit/);
    const profile=new IssuerProfiles({workspace:f.workspace,home:f.root,app:f.app,toolkit:f.root}).status('Test');
    assert.equal(profile.compatible,true);assert.equal(profile.deployReady,false);assert.equal(profile.prepared,false);
  }finally{f.cleanup();}
});
test('v17 rejects absent commitment (previous false-positive deliver) and wrong derive signature',()=>{
  const f=fixture();try{
    f.info.circuits[0]={name:'deliverIssuerCommitment'};f.save();
    let report=inspectIssuerAbi(f.workspace,'Test');
    assert.equal(report.compatible,false);assert.equal(report.reason,'ISSUER_COMMITMENT_CIRCUIT_ABSENT');
    f.info.circuits[0]={name:'deriveIssuerCommitment',pure:false,proof:true,arguments:[{name:'secret'}]};f.save();
    report=inspectIssuerAbi(f.workspace,'Test');assert.equal(report.compatible,false);
    assert.equal(report.reason,'ISSUER_COMMITMENT_CIRCUIT_ABI_NOT_SUPPORTED');
    f.info.circuits[0]={name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'wrong'}]};f.save();
    report=inspectIssuerAbi(f.workspace,'Test');assert.equal(report.compatible,false);
    assert.match(report.detail,/wrong/);
    f.info.circuits[0]={name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret',type:{'type-name':'Bytes',length:31}}]};f.save();
    report=inspectIssuerAbi(f.workspace,'Test');assert.equal(report.compatible,false);
    assert.match(report.detail,/Bytes\[32\]/);
  }finally{f.cleanup();}
});
test('v17 still blocks invalid private witnesses and stale source',()=>{
  const f=fixture();try{
    f.info.witnesses[0]['result type'].length=16;f.save();
    assert.equal(inspectIssuerAbi(f.workspace,'Test').compatible,false);
    f.info.witnesses[0]['result type'].length=32;f.save();
    writeFileSync(join(f.app,'contract/Test.compact'),'pragma language_version 0.29;\n// modified\n');
    assert.equal(inspectIssuerAbi(f.workspace,'Test').reason,'COMPILE_CURRENT_SOURCE_BEFORE_DEPLOY');
  }finally{f.cleanup();}
});
