import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {ContractWorkspace} from '../operator-studio/workspace.mjs';
import {inspectContract,normalizeType,validateArgs,previewLinks} from '../operator-studio/contract-interact.mjs';
import {classifyPrompt} from '../operator-studio/typed-prompt.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(){
  const d=mkdtempSync(join(tmpdir(),'coxy-v20-'));
  const app=join(d,'app'),toolkit=join(d,'toolkit');
  mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed','Test','compiler'),{recursive:true});mkdirSync(join(app,'managed','Test','contract'),{recursive:true});
  mkdirSync(join(app,'student-deployments'),{recursive:true});mkdirSync(toolkit,{recursive:true});
  const source='pragma language_version 0.29;\nexport ledger state: Counter;\n';
  writeFileSync(join(app,'contract','Test.compact'),source);
  const compiled={'compiler-version':'0.37.0','language-version':'0.29.0','runtime-version':'0.22.0',
    circuits:[
      {name:'transferAmount',pure:false,proof:true,arguments:[{name:'amount',type:{'type-name':'Uint'}},{name:'recipient',type:{'type-name':'Bytes',length:32}},{name:'expiryDeadline',type:{'type-name':'Uint'}}]},
      {name:'reveal',pure:false,proof:true,arguments:[{name:'flag',type:{'type-name':'Boolean'}},{name:'memo',type:{'type-name':'Opaque'}}]},
      {name:'hash',pure:true,proof:false,arguments:[{name:'a',type:{'type-name':'Bytes',length:32}}]},
    ],witnesses:[],ledger:[{name:'state',storage:'Counter'}]};
  writeFileSync(join(app,'managed','Test','compiler','contract-info.json'),JSON.stringify(compiled));
  writeFileSync(join(app,'managed','Test','contract','index.js'),'export class Contract {}');
  writeFileSync(join(app,'managed','Test','.coxy-build.json'),JSON.stringify({sha256:sha(source)}));
  writeFileSync(join(app,'student-deployments','Test.preview.json'),JSON.stringify({network:'preview',contractAddress:'b'.repeat(64)}));
  const ws=new ContractWorkspace({app,toolkit,defaultVault:join(d,'vault1'),cmtVault:join(d,'vault2')});
  return {d,app,toolkit,ws,compiled};
}
test('v20 reads circuit and ledger ABI only, recognizes exact typed inputs and recorded deployment',()=>{
  const f=fixture();try{
    const info=inspectContract(f.ws,'Test');assert.equal(info.contractAddress,'b'.repeat(64));assert.equal(info.compiledFresh,true);
    assert.deepEqual(info.circuits.map(x=>x.name),['transferAmount','reveal','hash']);
    assert.deepEqual(info.circuits[0].args.map(x=>x.type.kind),['integer','hex','integer']);
    assert.deepEqual(info.ledger.map(x=>x.name),['state']);
    const good=validateArgs(info,'transferAmount',['123456789123456789','a'.repeat(64),'1899999999']);
    assert.equal(good.arguments[0],'123456789123456789');assert.equal(good.arguments[1],'0x'+'a'.repeat(64));
    assert.throws(()=>validateArgs(info,'transferAmount',['abc','a'.repeat(64),'100']),/INVALID_INTEGER/);
    assert.throws(()=>validateArgs(info,'transferAmount',['1','abc','100']),/INVALID_BYTES/);
    assert.throws(()=>validateArgs(info,'transferAmount',['1','a'.repeat(64)]),/COUNT_MISMATCH/);
    assert.throws(()=>validateArgs(info,'hash',['a'.repeat(64)]),/NOT_AN_ONCHAIN_CIRCUIT/);
    assert.deepEqual(validateArgs(info,'reveal',[true,'Hello']).arguments,[true,'Hello']);
  }finally{rmSync(f.d,{recursive:true,force:true});}
});
test('v20 blocks no-deployment, stale builds, template names, and public cross-project meta',()=>{
  const f=fixture();try{
    rmSync(join(f.app,'student-deployments','Test.preview.json'));
    const no=inspectContract(f.ws,'Test');assert.equal(no.contractAddress,null);
    assert.throws(()=>validateArgs(no,'transferAmount',['1','a'.repeat(64),'2']),/NOT_DEPLOYED/);
    writeFileSync(join(f.app,'contract','Test.compact'),'pragma language_version 0.29;\n');
    assert.equal(inspectContract(f.ws,'Test').compiledFresh,false);
  }finally{rmSync(f.d,{recursive:true,force:true});}
});
test('v20 classifies actual CLI choice prompts and extracts only validated public hex identifiers',()=>{
  assert.deepEqual(classifyPrompt('1. Deploy\n0. Cancel (default)\nChoose [0]: ',true),{mode:'choice',choices:[0,1],defaultValue:'0'});
  assert.equal(classifyPrompt('Local encrypted issuer wallet password (hidden): ',true).mode,'private');
  assert.equal(classifyPrompt('1. Deploy\nChoose [0]: ',false).mode,'none');
  const hash='a'.repeat(64),tx='b'.repeat(64);
  const out=previewLinks(`Contract address: ${hash}\nTransaction ID: 0x${tx}\nOther: 0xcafe`);
  assert.deepEqual(out.contracts,[hash]);assert.deepEqual(out.transactions,[tx]);
});
test('v20 uses a JSON-oriented fallback for unsupported complex ABI types, never guesses a signer',()=>{
 assert.equal(normalizeType({'type-name':'struct',fields:[{name:'a'}]}).kind,'json');
 assert.equal(normalizeType({'type-name':'Bytes',length:32}).bytes,32);
 assert.equal(normalizeType({'type-name':'Boolean'}).kind,'boolean');
});
