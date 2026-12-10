/**
 * Isolated, local-only deployment profile for the exact Coxy issuer-like Compact ABI.
 * The profile copies public developer artifacts and code only; it NEVER copies a
 * wallet, encrypted vault, seed, witness value, private-state database, or key store.
 * Local deploy runs the original issuer CLI, with a NEW per-contract app/vault.
 * Unrecognized witness signatures continue to require a reviewed custom adapter.
 */
import {
  existsSync, lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync,
  copyFileSync, chmodSync,
} from 'node:fs';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';

const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const plainFile=p=>existsSync(p)&&lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink();
const plainDir=p=>existsSync(p)&&lstatSync(p).isDirectory()&&!lstatSync(p).isSymbolicLink();
const fail=code=>{throw new Error(code);};
const REQUIRED_WITNESSES=new Set(['issuerMinterSecret','issuerNonceSeed']);
function containsPlain(path){
  if(plainFile(path))return;
  if(!plainDir(path))fail('ISSUER_PROFILE_UNSAFE_OR_MISSING_BUILD_PATH');
  for(const d of readdirSync(path,{withFileTypes:true})){
    if(!d.isFile()&&!d.isDirectory())fail('ISSUER_PROFILE_SYMLINK_OR_SPECIAL_FILE_DENIED');
    containsPlain(join(path,d.name));
  }
}
function copyTree(src,dst){
  if(plainFile(src)){
    copyFileSync(src,dst,0);chmodSync(dst,0o600);return;
  }
  if(!plainDir(src))fail('ISSUER_PROFILE_UNSAFE_COPY_SOURCE');
  mkdirSync(dst,{mode:0o700});
  for(const entry of readdirSync(src,{withFileTypes:true})){
    if(!entry.isDirectory()&&!entry.isFile())fail('ISSUER_PROFILE_SYMLINK_OR_SPECIAL_FILE_DENIED');
    copyTree(join(src,entry.name),join(dst,entry.name));
  }
}
function checkWitness(w){
  const t=w?.['result type'];
  return REQUIRED_WITNESSES.has(w?.name)&&t?.['type-name']==='Bytes'&&t?.length===32;
}
export function inspectIssuerAbi(workspace,name){
  // PUBLIC compiler metadata only. Never serialize a witness value, wallet, or private state.
  const s=workspace.summary(name);
  const blocked=(reason,detail='')=>({compatible:false,reason,detail,sourceSha256:s.sourceSha256});
  if(!s.compiledFresh||s.lock)return blocked(s.lock||'COMPILE_CURRENT_SOURCE_BEFORE_DEPLOY',
    s.lock?'A deployment record or unresolved operation protects this contract.':'Source hash does not match the compiled artifacts.');
  const build=workspace.paths(name).build;
  const metaFile=join(build,'compiler','contract-info.json');
  const manifest=join(build,'compiler','contract-manifest.json');
  if(!plainFile(metaFile)||!plainFile(manifest))return blocked('ISSUER_COMPILED_METADATA_MISSING',
    'Expected compiler/contract-info.json and compiler/contract-manifest.json.');
  let info;try{info=JSON.parse(readFileSync(metaFile,'utf8'));}catch{return blocked('ISSUER_COMPILER_METADATA_INVALID','Public compiler metadata is not valid JSON.');}
  const versions=['compiler-version','language-version','runtime-version'];
  const expected=['0.37.0','0.29.0','0.22.0'];
  for(let i=0;i<versions.length;i++)if(info[versions[i]]!==expected[i])
    return blocked('ISSUER_PREVIEW_LEDGER9_TOOLCHAIN_MISMATCH',
      `${versions[i]}: expected ${expected[i]}, observed ${String(info[versions[i]]??'(missing)').slice(0,55)}. Use a compatible original toolkit; do not overwrite deployed artifacts.`);
  const witnesses=Array.isArray(info.witnesses)?info.witnesses:[];
  if(witnesses.length!==2)return blocked('ISSUER_PRIVATE_WITNESS_ABI_NOT_SUPPORTED',
    `Expected exactly 2 private witnesses; observed ${witnesses.length}.`);
  const actualNames=witnesses.map(w=>String(w?.name??'')).sort();
  const required=[...REQUIRED_WITNESSES].sort();
  if(JSON.stringify(actualNames)!==JSON.stringify(required))
    return blocked('ISSUER_PRIVATE_WITNESS_ABI_NOT_SUPPORTED',
      `Expected ${required.join(', ')}; observed ${actualNames.join(', ')||'none'}.`);
  for(const w of witnesses)if(!checkWitness(w)){
    const type=w?.['result type'];
    return blocked('ISSUER_PRIVATE_WITNESS_ABI_NOT_SUPPORTED',
      `${w.name}: expected Bytes[32], observed ${String(type?.['type-name']??'(missing)').slice(0,40)}[${String(type?.length??'?').slice(0,15)}].`);
  }
  const circuits=Array.isArray(info.circuits)?info.circuits:[];
  const mint=circuits.find(c=>c.name==='mintToIssuer');
  if(!mint)return blocked('ISSUER_MINT_CIRCUIT_ABI_NOT_SUPPORTED','mintToIssuer circuit not found in generated compiler metadata.');
  if(mint.pure||mint.proof!==true)return blocked('ISSUER_MINT_CIRCUIT_ABI_NOT_SUPPORTED',
    `mintToIssuer needs a nonpure provable circuit; observed pure=${String(mint.pure??'(missing)')}, proof=${String(mint.proof??'(missing)')}.`);
  const args=Array.isArray(mint.arguments)?mint.arguments.map(a=>String(a?.name??'')):[];
  if(args.length!==2||args[0]!=='amount'||args[1]!=='nonceIndex')
    return blocked('ISSUER_MINT_CIRCUIT_ABI_NOT_SUPPORTED',
      `Expected mintToIssuer(amount, nonceIndex), observed mintToIssuer(${args.join(', ')}).`);
  // The actual Coxy issuer source has a pure deriveIssuerCommitment(secret)
  // helper. It is called from constructor() and mintToIssuer(); it is NOT a
  // state-changing deliverIssuerCommitment entry point. Do not fabricate one.
  const commitment=circuits.find(c=>c.name==='deriveIssuerCommitment');
  if(!commitment)return blocked('ISSUER_COMMITMENT_CIRCUIT_ABSENT',
    'Expected deriveIssuerCommitment(secret: Bytes[32]) from the original Coxy issuer source; no matching circuit was compiled.');
  if(commitment.pure===false||commitment.proof===true)return blocked('ISSUER_COMMITMENT_CIRCUIT_ABI_NOT_SUPPORTED',
    `deriveIssuerCommitment must be pure and non-proving; observed pure=${String(commitment.pure??'(not declared)')}, proof=${String(commitment.proof??'(not declared)')}.`);
  const commitmentArgs=Array.isArray(commitment.arguments)?commitment.arguments:[];
  if(commitmentArgs.length!==1||commitmentArgs[0]?.name!=='secret')return blocked('ISSUER_COMMITMENT_CIRCUIT_ABI_NOT_SUPPORTED',
    `Expected deriveIssuerCommitment(secret), observed deriveIssuerCommitment(${commitmentArgs.map(a=>String(a?.name??'?')).join(', ')}).`);
  const secretType=commitmentArgs[0]?.type ?? commitmentArgs[0]?.['argument type'];
  if(secretType && (secretType['type-name']!=='Bytes'||secretType.length!==32))
    return blocked('ISSUER_COMMITMENT_CIRCUIT_ABI_NOT_SUPPORTED',
      'Expected deriveIssuerCommitment secret input of type Bytes[32]; compiled metadata reports another type.');
  for(const f of ['contract/index.js','keys/mintToIssuer.prover','keys/mintToIssuer.verifier','zkir/mintToIssuer.zkir']){
    if(!plainFile(join(build,f)))return blocked('ISSUER_COMPILED_ASSET_MISSING',`Missing required public compiler artifact: ${f}.`);
  }
  return {compatible:true,reason:'SUPPORTED_CMT_STYLE_ISSUER_ABI',
    detail:'CMT-style public circuit/witness interface recognized (deriveIssuerCommitment and mintToIssuer). Local issuer artifact preflight, a NEW isolated wallet, funded DUST, and separate approval are still required; ABI recognition is not an audit.',
    sourceSha256:s.sourceSha256};
}
export class IssuerProfiles{
  constructor({workspace,home,app,toolkit}){
    this.workspace=workspace;this.app=resolve(app);this.toolkit=resolve(toolkit);
    this.root=join(this.app,'.coxy-studio-isolated-issuers');
    this.vaultRoot=join(resolve(home),'.local','share','coxy-midnight-issuer','studio-projects');
  }
  paths(name){
    this.workspace.paths(name); // only accepts strict alphanumeric identifier
    const dir=join(this.root,name);
    return {dir,vault:join(this.vaultRoot,name),record:join(dir,'.coxy-isolated-issuer.json')};
  }
  status(name){
    const p=this.paths(name);
    const abi=inspectIssuerAbi(this.workspace,name);
    const prepared=plainFile(p.record);
    let manifest=null;
    if(prepared){try{manifest=JSON.parse(readFileSync(p.record,'utf8'));}catch{}}
    const source=this.workspace.paths(name).source;
    const compiled=this.workspace.paths(name).build;
    const lockedIssuer=plainFile(join(p.dir,'issuer-public.json'));
    const vaultPresent=plainFile(join(p.vault,'wallet.enc.json'));
    const pending=existsSync(join(p.vault,`${name}.deploy.pending`));
    const matching=prepared&&manifest?.schema==='coxy-isolated-issuer-1'&&manifest?.name===name&&
      plainFile(source)&&manifest.sourceSha256===sha(source)&&
      plainFile(join(compiled,'contract/index.js'))&&manifest.contractJsSha256===sha(join(compiled,'contract/index.js'))&&
      plainFile(join(compiled,'keys/mintToIssuer.verifier'))&&manifest.verifierSha256===sha(join(compiled,'keys/mintToIssuer.verifier'))&&
      plainFile(join(p.dir,'contract',`${name}.compact`))&&manifest.sourceSha256===sha(join(p.dir,'contract',`${name}.compact`))&&
      plainFile(join(p.dir,'managed',name,'contract/index.js'))&&manifest.contractJsSha256===sha(join(p.dir,'managed',name,'contract/index.js'));
    return {name,compatible:abi.compatible,abiReason:abi.reason,abiDetail:abi.detail||'',prepared,matching:!!matching,
      walletReadyForCheck:vaultPresent,deploymentRecorded:lockedIssuer,pending,
      // Public-only, fixed paths; no wallet or other secrets are served.
      folder:p.dir,vaultFolder:p.vault,
      deployReady:abi.compatible&&prepared&&matching&&vaultPresent&&!lockedIssuer&&!pending};
  }
  prepare(name){
    const abi=inspectIssuerAbi(this.workspace,name);
    if(!abi.compatible)fail(abi.reason);
    const p=this.paths(name);
    if(existsSync(p.dir))fail('ISSUER_PROFILE_ALREADY_PREPARED_DO_NOT_OVERWRITE');
    if(existsSync(p.vault)&&!plainDir(p.vault))fail('UNSAFE_ISSUER_VAULT_PATH');
    if(!plainDir(join(this.app,'modules')))fail('ORIGINAL_ISSUER_RUNTIME_MODULES_MISSING');
    containsPlain(this.workspace.paths(name).build);
    if(!plainDir(this.root)){
      if(existsSync(this.root))fail('ISSUER_PROFILE_ROOT_NOT_SAFE');
      mkdirSync(this.root,{mode:0o700});
    }
    mkdirSync(p.dir,{mode:0o700});
    try{
      mkdirSync(join(p.dir,'contract'),{mode:0o700});
      mkdirSync(join(p.dir,'managed'),{mode:0o700});
      // Clone exact public source + binary build; original project is never modified.
      const source=this.workspace.paths(name).source;
      copyFileSync(source,join(p.dir,'contract',name+'.compact'));
      chmodSync(join(p.dir,'contract',name+'.compact'),0o600);
      copyTree(this.workspace.paths(name).build,join(p.dir,'managed',name));
      // Copy code modules, NOT user private state, passwords, config, or runtime vault.
      mkdirSync(join(p.dir,'modules'),{mode:0o700});
      const original=join(this.app,'modules');
      for(const x of readdirSync(original,{withFileTypes:true})){
        if(!x.isFile()||!/^[-a-zA-Z0-9_.]+\.(?:mjs|js)$/.test(x.name))continue;
        const src=join(original,x.name);
        if(!plainFile(src))fail('UNSAFE_RUNTIME_MODULE');
        copyFileSync(src,join(p.dir,'modules',x.name));chmodSync(join(p.dir,'modules',x.name),0o600);
      }
      for(const required of ['issuer-main.mjs','issuer-vault.mjs','issuer-engine.mjs','issuer-spec.mjs']){
        if(!plainFile(join(p.dir,'modules',required)))fail('ORIGINAL_ISSUER_MODULE_MISSING');
      }
      const build=this.workspace.paths(name).build;
      const receipt={schema:'coxy-isolated-issuer-1',name,network:'preview',sourceSha256:abi.sourceSha256,
        contractJsSha256:sha(join(build,'contract/index.js')),verifierSha256:sha(join(build,'keys/mintToIssuer.verifier')),
        createdAt:new Date().toISOString(),note:'Public developer artifacts and source only; wallet and private state remain separate'};
      writeFileSync(p.record,JSON.stringify(receipt)+'\n',{mode:0o600,flag:'wx'});
    }catch(e){
      // Intentionally do not delete a partially prepared directory: safely inspect before proceeding.
      throw e;
    }
    return this.status(name);
  }
}
