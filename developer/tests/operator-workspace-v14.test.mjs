import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
const fixture=()=>{
 const root=mkdtempSync(join(tmpdir(),'coxy-v14-workspace-'));
 const app=join(root,'app');mkdirSync(app);mkdirSync(join(app,'contract'));mkdirSync(join(app,'managed'));
 const x=new ContractWorkspace({app,toolkit:root,defaultVault:join(root,'wallet'),cmtVault:join(root,'cmt')});
 return {root,app,x,cleanup:()=>rmSync(root,{force:true,recursive:true})};
};
test('v14 creates valid scratch contract, preserves source and denies duplicate name',()=>{
 const f=fixture();try{
  const p=f.x.create({name:'MyContract'});
  assert.equal(p.kind,'custom');assert.equal(p.compiled,false);
  assert.match(f.x.read('MyContract').source,/pragma language_version 0.29/);
  assert.throws(()=>f.x.create({name:'MyContract'}),/CONTRACT_NAME_ALREADY_EXISTS/);
  assert.throws(()=>f.x.create({name:'../../tmp',source:'pragma language_version 0.29;'}),/INVALID_CONTRACT_NAME/);
  assert.throws(()=>f.x.create({name:'Other',source:'pragma language_version 0.28;'}),/COMPACT_LANGUAGE_0_29_REQUIRED/);
 }finally{f.cleanup();}
});
test('v14 source conflict refuses stale edits, template edit becomes custom',()=>{
 const f=fixture();try{
  f.x.create({name:'mine',source:'pragma language_version 0.29;\n'});
  const a=f.x.read('mine');
  f.x.save({name:'mine',source:'pragma language_version 0.29;\n// changed\n',expectedSha256:a.sourceSha256});
  assert.throws(()=>f.x.save({name:'mine',source:'pragma language_version 0.29;',expectedSha256:a.sourceSha256}),/SOURCE_CHANGED/);
  assert.match(f.x.read('mine').source,/changed/);
 }finally{f.cleanup();}
});
test('v14 protects deployed issuer and unresolved contracts from edits',()=>{
 const f=fixture();try{
  f.x.create({name:'issuer'});
  const sha=f.x.summary('issuer').sourceSha256;
  writeFileSync(join(f.app,'issuer-public.json'),JSON.stringify({artifactName:'issuer',contractAddress:'f'.repeat(64)}));
  assert.equal(f.x.summary('issuer').lock,'EXISTING_CMT_ISSUER_PROTECTED');
  assert.throws(()=>f.x.save({name:'issuer',source:'pragma language_version 0.29;',expectedSha256:sha}),/PROTECTED/);
  assert.throws(()=>f.x.beginCustomCompile('issuer'),/PROTECTED/);
 }finally{f.cleanup();}
});
test('v14 rejects symlinked source file rather than following it',()=>{
 const f=fixture();try{
  const secret=join(f.root,'private-file');writeFileSync(secret,'pragma language_version 0.29;');
  symlinkSync(secret,join(f.app,'contract','linked.compact'));
  assert.throws(()=>f.x.read('linked'),/SYMLINK_NOT_ALLOWED/);
 }finally{f.cleanup();}
});
test('v14 successful compile stages artifacts and source hash, does not claim deploy',()=>{
 const f=fixture();try{
  f.x.create({name:'fixture'});
  const j=f.x.beginCustomCompile('fixture');
  mkdirSync(join(j.stage,'compiler'),{recursive:true});mkdirSync(join(j.stage,'contract'));
  writeFileSync(join(j.stage,'compiler','contract-info.json'),JSON.stringify({'runtime-version':'0.22.0','compiler-version':'0.37.0','language-version':'0.29.0','circuits':[{'name':'storeMessage'}],'witnesses':[]}));
  writeFileSync(join(j.stage,'compiler','contract-manifest.json'),'{}');
  writeFileSync(join(j.stage,'contract','index.js'),'export class Contract{}');
  const p=f.x.finishCustomCompile(j);
  assert.equal(p.compiledFresh,true);assert.equal(p.deploySafe,false);
  assert.equal(p.deployKind,'custom-adapter');assert.deepEqual(p.circuits,['storeMessage']);
  assert.equal(existsSync(join(f.app,'managed','fixture','.coxy-studio-build.json')),true);
 }finally{f.cleanup();}
});
test('v14 refuses stale compile output after source changes, preserves originals',()=>{
 const f=fixture();try{
  f.x.create({name:'fixture'});
  const j=f.x.beginCustomCompile('fixture');
  const sha=f.x.summary('fixture').sourceSha256;
  f.x.save({name:'fixture',source:'pragma language_version 0.29;\n// new source',expectedSha256:sha});
  assert.throws(()=>f.x.finishCustomCompile(j),/SOURCE_CHANGED_DURING_COMPILE/);
  assert.equal(existsSync(join(f.app,'managed','fixture')),false);
 }finally{f.cleanup();}
});
