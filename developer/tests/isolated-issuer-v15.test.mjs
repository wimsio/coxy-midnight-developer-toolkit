import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {IssuerProfiles,inspectIssuerAbi} from '../operator-studio/issuer-profile.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'coxy-v15-issuer-'));
  const app=join(root,'app');mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed'));
  mkdirSync(join(app,'modules'));
  for(const f of ['issuer-main.mjs','issuer-vault.mjs','issuer-engine.mjs','issuer-spec.mjs'])
    writeFileSync(join(app,'modules',f),`// local trusted runtime module ${f}`);
  const name='Demo';const source='pragma language_version 0.29;\n// issuer-compatible test fixture\n';
  writeFileSync(join(app,'contract',name+'.compact'),source);
  writeFileSync(join(app,'contract',name+'.template.json'),'{}'); // deliberate mislabeled template
  const build=join(app,'managed',name);
  for(const d of ['compiler','contract','keys','zkir'])mkdirSync(join(build,d),{recursive:true});
  writeFileSync(join(build,'contract/index.js'),'export class Contract{}');
  writeFileSync(join(build,'compiler/contract-info.json'),JSON.stringify({
    'compiler-version':'0.37.0','language-version':'0.29.0','runtime-version':'0.22.0',
    circuits:[{name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret','type':{'type-name':'Bytes',length:32}}]},{name:'mintToIssuer',pure:false,proof:true,
      arguments:[{name:'amount'},{name:'nonceIndex'}]}],
    witnesses:['issuerMinterSecret','issuerNonceSeed'].map(name=>({name,'result type':{'type-name':'Bytes',length:32}})),
  }));
  writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');
  writeFileSync(join(build,'keys/mintToIssuer.prover'),'not-real-prover');
  writeFileSync(join(build,'keys/mintToIssuer.verifier'),'not-real-verifier');
  writeFileSync(join(build,'zkir/mintToIssuer.zkir'),'not-real-zkir');
  writeFileSync(join(build,'.coxy-build.json'),JSON.stringify({sha256:sha(source),name}));
  const workspace=new ContractWorkspace({app,toolkit:root,defaultVault:join(root,'normal'),cmtVault:join(root,'existing-cmt')});
  const profiles=new IssuerProfiles({workspace,app,toolkit:root,home:root});
  return {root,app,name,build,workspace,profiles,cleanup:()=>rmSync(root,{recursive:true,force:true})};
}
test('v15 mislabelled Hello build with CMT witnesses deploys only via isolated issuer compatibility',()=>{
  const f=fixture();try{
    const p=f.workspace.summary(f.name);
    assert.equal(p.kind,'template');assert.equal(p.deploySafe,false);
    assert.equal(inspectIssuerAbi(f.workspace,f.name).compatible,true);
    const prepared=f.profiles.prepare(f.name);
    assert.equal(prepared.prepared,true);assert.equal(prepared.matching,true);
    assert.equal(prepared.walletReadyForCheck,false);assert.equal(prepared.deployReady,false);
    assert.equal(existsSync(join(f.app,'issuer-public.json')),false);
    assert.equal(existsSync(join(prepared.folder,'issuer-public.json')),false);
    assert.equal(existsSync(join(prepared.folder,'contract',f.name+'.compact')),true);
    assert.equal(existsSync(join(prepared.folder,'modules','issuer-vault.mjs')),true);
    assert.equal(existsSync(join(prepared.folder,'wallet.enc.json')),false);
    assert.equal(existsSync(join(prepared.vaultFolder,'wallet.enc.json')),false);
    assert.throws(()=>f.profiles.prepare(f.name),/ISSUER_PROFILE_ALREADY_PREPARED/);
    mkdirSync(prepared.vaultFolder,{recursive:true});
    writeFileSync(join(prepared.vaultFolder,'wallet.enc.json'),'dummy fixture existence only');
    assert.equal(f.profiles.status(f.name).deployReady,true);
    writeFileSync(join(prepared.vaultFolder,f.name+'.deploy.pending'),'pending fixture');
    assert.equal(f.profiles.status(f.name).deployReady,false);
    rmSync(join(prepared.vaultFolder,f.name+'.deploy.pending'));
    writeFileSync(join(prepared.folder,'issuer-public.json'),JSON.stringify({contractAddress:'a'.repeat(64)}));
    assert.equal(f.workspace.summary(f.name).lock,'ISOLATED_ISSUER_DEPLOYMENT_ALREADY_RECORDED');
    assert.equal(f.profiles.status(f.name).deployReady,false);
  }finally{f.cleanup();}
});
test('v15 unknown/incorrect witness interfaces stay blocked without trusted custom adapter',()=>{
  const f=fixture();try{
    const file=join(f.build,'compiler','contract-info.json');
    const info=JSON.parse(readFileSync(file,'utf8'));
    info.witnesses[0]['result type'].length=31;
    writeFileSync(file,JSON.stringify(info));
    assert.equal(inspectIssuerAbi(f.workspace,f.name).compatible,false);
    assert.throws(()=>f.profiles.prepare(f.name),/ISSUER_PRIVATE_WITNESS_ABI_NOT_SUPPORTED/);
  }finally{f.cleanup();}
});
test('v15 prepared profile rejects stale source, preventing wrong compiled project deployment',()=>{
  const f=fixture();try{
    const p=f.profiles.prepare(f.name);
    assert.equal(p.matching,true);
    const src=f.workspace.paths(f.name).source;
    writeFileSync(src,readFileSync(src,'utf8')+'\n// changed after preparation');
    assert.equal(f.profiles.status(f.name).deployReady,false);
    assert.equal(f.profiles.status(f.name).matching,false);
  }finally{f.cleanup();}
});
