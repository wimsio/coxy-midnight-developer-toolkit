/**
 * Local-only Compact workspace. Source is handled on the owner's loopback host.
 * No contracts, wallet data, witness material, or proving keys are uploaded to cPanel.
 */
import {
  existsSync, lstatSync, readFileSync, writeFileSync, readdirSync, mkdirSync,
  renameSync, rmSync, mkdtempSync, statSync, openSync, readSync, closeSync, constants,
} from 'node:fs';
import {join, resolve, basename} from 'node:path';
import {createHash, randomBytes} from 'node:crypto';

export const NAME=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
export const MAX_SOURCE=160_000;
const hex=source=>createHash('sha256').update(source).digest('hex');
const fail=code=>{throw new Error(code);};
function file(path){return existsSync(path)&&lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink();}
function dir(path){return existsSync(path)&&lstatSync(path).isDirectory()&&!lstatSync(path).isSymbolicLink();}
function publicFileUnder(app,path){
  if(!path.startsWith(app+'/'))return false;
  let current=app;
  const pieces=path.slice(app.length+1).split('/');
  for(const segment of pieces.slice(0,-1)){
    current=join(current,segment);
    if(!dir(current))return false; // symlinked intermediate folders are forbidden
  }
  return file(path);
}

function checkName(name){if(typeof name!=='string'||!NAME.test(name))fail('INVALID_CONTRACT_NAME');return name;}
function validateSource(source){
  if(typeof source!=='string'||!source.trim()||Buffer.byteLength(source)>MAX_SOURCE||source.includes('\0'))fail('INVALID_OR_TOO_LARGE_COMPACT_SOURCE');
  if(!/^\s*pragma\s+language_version\s+0\.29\s*;/m.test(source))fail('COMPACT_LANGUAGE_0_29_REQUIRED_FOR_PREVIEW');
  return source.replace(/\r\n/g,'\n');
}
function safeMeta(path){if(!file(path))return null;try{return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}}
function writeMetaAtomic(path,meta){
  if(existsSync(path)&&(!file(path)))fail('UNSAFE_PROJECT_METADATA_FILE');
  const tmp=path+'.tmp-'+randomBytes(7).toString('hex');
  writeFileSync(tmp,JSON.stringify(meta)+'\n',{flag:'wx',mode:0o600});
  renameSync(tmp,path);
}
function secureDir(path){
  if(existsSync(path)&&!dir(path))fail('UNSAFE_WORKSPACE_DIRECTORY');
  if(!existsSync(path))mkdirSync(path,{mode:0o700,recursive:false});
}
function safePath(app,path){
  if(!path.startsWith(app+'/'))fail('WORKSPACE_PATH_OUTSIDE_ROOT');
  const parts=path.slice(app.length+1).split('/');let p=app;
  for(const segment of parts.slice(0,-1)){p=join(p,segment);if(existsSync(p)&&!dir(p))fail('UNSAFE_WORKSPACE_PATH');}
  if(existsSync(path)&&lstatSync(path).isSymbolicLink())fail('SYMLINK_NOT_ALLOWED');
  return path;
}
const starter='pragma language_version 0.29;\n\n// Add your public ledger state and exported circuits here.\n// Do not put private keys, passwords, or seed phrases into source code.\n';
export class ContractWorkspace {
  constructor({app,toolkit,defaultVault,cmtVault}){
    this.app=resolve(app);this.toolkit=resolve(toolkit);this.defaultVault=resolve(defaultVault);this.cmtVault=resolve(cmtVault);
    if(!dir(this.app)||!dir(join(this.app,'contract'))||!dir(join(this.app,'managed')))fail('COMPACT_WORKSPACE_NOT_FOUND');
    this.contractDir=join(this.app,'contract');this.managedDir=join(this.app,'managed');
    this.projectsDir=join(this.app,'.coxy-studio-projects');
    this.backupsDir=join(this.app,'.coxy-studio-backups');
  }
  paths(name){
    checkName(name);
    return {source:safePath(this.app,join(this.contractDir,name+'.compact')),
      template:safePath(this.app,join(this.contractDir,name+'.template.json')),
      build:safePath(this.app,join(this.managedDir,name)),
      record:join(this.projectsDir,name+'.json')};
  }
  locked(name){
    const {source,build}=this.paths(name);
    const issuer=safeMeta(join(this.app,'issuer-public.json'));
    if(issuer?.artifactName===name)return 'EXISTING_CMT_ISSUER_PROTECTED';
    if(existsSync(join(this.app,'student-deployments',name+'.preview.json')))return 'DEPLOYMENT_ALREADY_RECORDED';
    if(existsSync(join(this.defaultVault,name+'.deploy.pending'))||existsSync(join(this.cmtVault,name+'.deploy.pending')))return 'PENDING_DEPLOYMENT_GUARD';
    if(dir(build)&&file(join(build,'.coxy-deployed.json')))return 'DEPLOYMENT_ALREADY_RECORDED';
    if(existsSync(join(this.app,'.coxy-studio-isolated-issuers',name,'issuer-public.json')))return 'ISOLATED_ISSUER_DEPLOYMENT_ALREADY_RECORDED';
    return null;
  }
  metadata(name){
    const {record,template}=this.paths(name);
    const m=safeMeta(record);
    if(m?.kind==='custom'||m?.kind==='template')return m;
    if(file(template))return {kind:'template',template:'original-toolkit',created:'existing'};
    return {kind:'custom',created:'existing'};
  }
  summary(name){
    const {source,build}=this.paths(name);if(!file(source))fail('CONTRACT_NOT_FOUND');
    const meta=this.metadata(name);
    const current=hex(readFileSync(source));
    const buildJson=dir(build)?safeMeta(join(build,'.coxy-build.json')):null;
    const studioJson=dir(build)?safeMeta(join(build,'.coxy-studio-build.json')):null;
    const compilation=dir(build)&&file(join(build,'compiler/contract-info.json'))&&file(join(build,'contract/index.js'));
    const manifestHash=buildJson?.sha256??studioJson?.sourceSha256;
    const fresh=compilation&&typeof manifestHash==='string'&&manifestHash===current;
    const compiler=compilation?safeMeta(join(build,'compiler/contract-info.json')):null;
    const witnessNames=Array.isArray(compiler?.witnesses)?compiler.witnesses.map(v=>String(v.name||'')).filter(Boolean):[];
    const circuits=Array.isArray(compiler?.circuits)?compiler.circuits.map(v=>String(v.name||'')).filter(Boolean):[];
    const locked=this.locked(name);
    const hasToolkitManifest=!!buildJson;
    const deployKind=(meta.kind==='template'&&hasToolkitManifest&&fresh&&witnessNames.length===0)?'toolkit-template':'custom-adapter';
    return {name,kind:meta.kind,template:meta.template||null,sourceSha256:current,compiled:compilation,
      compiledFresh:!!fresh,buildType:hasToolkitManifest?'original-toolkit':studioJson?'studio-compact':'unknown',
      circuits,witnessNames,lock:locked,deployKind,editable:!locked,
      // A generic contract can be deployed only through an installed, trusted private adapter.
      deploySafe:!locked&&fresh&&compilation&&witnessNames.length===0&&deployKind==='toolkit-template'};
  }
  list(){return readdirSync(this.contractDir,{withFileTypes:true})
    .filter(e=>e.isFile()&&e.name.endsWith('.compact')&&NAME.test(e.name.slice(0,-8)))
    .map(e=>this.summary(e.name.slice(0,-8))).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,250);}
  read(name){const s=this.summary(name);return {...s,source:readFileSync(this.paths(name).source,'utf8')};}
  // A STRICT public-project file browser. Never list/read wallets, keys, zkir proof data,
  // private witnesses, pending guards or arbitrary filesystem paths through the HTTP API.
  publicTree(){
    const rows=[];
    for(const p of this.list()){
      const name=p.name;
      rows.push({name,kind:'source',path:`contract/${name}.compact`,project:name,readOnly:!!p.lock});
      const paths=this.paths(name);
      const publicPaths={
        'template':join(this.contractDir,`${name}.template.json`),
        'compiler-info':join(paths.build,'compiler/contract-info.json'),
        'compiler-manifest':join(paths.build,'compiler/contract-manifest.json'),
        'generated-js':join(paths.build,'contract/index.js'),
        'build-manifest':join(paths.build,'.coxy-build.json'),
        'studio-build':join(paths.build,'.coxy-studio-build.json'),
      };
      const publicDisplay={
        'template':`contract/${name}.template.json`,
        'compiler-info':`managed/${name}/compiler/contract-info.json`,
        'compiler-manifest':`managed/${name}/compiler/contract-manifest.json`,
        'generated-js':`managed/${name}/contract/index.js`,
        'build-manifest':`managed/${name}/.coxy-build.json`,
        'studio-build':`managed/${name}/.coxy-studio-build.json`,
      };
      for(const [kind,filename] of Object.entries(publicPaths)){
        if(publicFileUnder(this.app,filename))rows.push({name,kind,path:publicDisplay[kind],project:name,readOnly:true});
      }
    }
    return rows.slice(0,1800);
  }
  publicFile(name,kind){
    checkName(name);
    // Explicit allowlist: generated public contract code and compiler metadata ONLY.
    const p=this.paths(name);
    const allowed={
      'template':join(this.contractDir,`${name}.template.json`),
      'compiler-info':join(p.build,'compiler/contract-info.json'),
      'compiler-manifest':join(p.build,'compiler/contract-manifest.json'),
      'generated-js':join(p.build,'contract/index.js'),
      'build-manifest':join(p.build,'.coxy-build.json'),
      'studio-build':join(p.build,'.coxy-studio-build.json'),
    };
    if(!Object.hasOwn(allowed,kind))fail('PUBLIC_FILE_KIND_NOT_ALLOWED');
    const path=allowed[kind];
    if(!publicFileUnder(this.app,path))fail('PUBLIC_FILE_NOT_FOUND_OR_NOT_REGULAR');
    const max=180_000;
    const size=statSync(path).size;
    const limit=Math.min(size,max);
    const bytes=Buffer.alloc(limit);
    const handle=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
    let read=0;
    try{while(read<limit){const n=readSync(handle,bytes,read,limit-read,read);if(n===0)break;read+=n;}}
    finally{closeSync(handle);}
    return {name,kind,content:bytes.subarray(0,read).toString('utf8'),truncated:size>max,size,
      warning:size>max?'READ_ONLY_PREVIEW_TRUNCATED_NO_FILE_CHANGES':null};
  }

  create({name,source}){
    const p=this.paths(name);if(existsSync(p.source)||existsSync(p.template)||existsSync(p.build)||this.locked(name))fail('CONTRACT_NAME_ALREADY_EXISTS');
    secureDir(this.projectsDir);
    const text=validateSource(source===undefined?starter:source);
    writeFileSync(p.source,text,{flag:'wx',mode:0o600});
    writeMetaAtomic(p.record,{kind:'custom',created:new Date().toISOString()});
    return this.summary(name);
  }
  save({name,source,expectedSha256}){
    const p=this.paths(name),s=this.summary(name);
    if(s.lock)fail(s.lock);
    if(typeof expectedSha256!=='string'||expectedSha256!==s.sourceSha256)fail('SOURCE_CHANGED_RELOAD_BEFORE_SAVING');
    const text=validateSource(source);
    // Invalidate template deploy compatibility if the original template source is edited.
    if(text!==readFileSync(p.source,'utf8')){
      const tmp=p.source+'.studio-'+randomBytes(6).toString('hex');
      writeFileSync(tmp,text,{flag:'wx',mode:0o600});renameSync(tmp,p.source);
      secureDir(this.projectsDir);
      writeMetaAtomic(p.record,{kind:'custom',editedAt:new Date().toISOString()});
    }
    return this.summary(name);
  }
  markTemplate(name,template){
    const p=this.paths(name);if(!file(p.source)||!file(p.template)||!['hello','counter','vote','escrow','auction'].includes(template))fail('TEMPLATE_CREATION_NOT_COMPLETE');
    secureDir(this.projectsDir);
    writeMetaAtomic(p.record,{kind:'template',template,created:new Date().toISOString()});
    return this.summary(name);
  }
  beginCustomCompile(name){
    const s=this.summary(name);
    if(s.lock)fail(s.lock);
    if(s.kind==='template')fail('USE_ORIGINAL_TOOLKIT_COMPILER_FOR_TEMPLATE');
    if(!file(this.paths(name).source))fail('CONTRACT_NOT_FOUND');
    secureDir(this.backupsDir);
    const temporary=mkdtempSync(join(this.backupsDir,`build-${name}-`));
    const stage=join(temporary,'output');
    return {name,source:this.paths(name).source,stage,temporary,sourceSha256:s.sourceSha256};
  }
  finishCustomCompile(job){
    const {name,sourceSha256,stage,temporary}=job;
    const current=this.summary(name);
    if(current.lock)fail(current.lock);
    if(current.sourceSha256!==sourceSha256)fail('SOURCE_CHANGED_DURING_COMPILE');
    if(!dir(stage)||!file(join(stage,'contract/index.js'))||!file(join(stage,'compiler/contract-info.json'))||!file(join(stage,'compiler/contract-manifest.json')))
      fail('COMPACT_OUTPUT_INCOMPLETE');
    const info=safeMeta(join(stage,'compiler/contract-info.json'));
    if(info?.['runtime-version']!=='0.22.0')fail('COMPACT_RUNTIME_MISMATCH_EXPECTED_0_22_0');
    const p=this.paths(name);
    // Store source linkage without interfering with the original toolkit build format.
    writeFileSync(join(stage,'.coxy-studio-build.json'),JSON.stringify({schema:'coxy-studio-compact-build-1',sourceSha256,
      compiler:info['compiler-version']||null,language:info['language-version']||null,runtime:info['runtime-version']||null,
      createdAt:new Date().toISOString()})+'\n',{flag:'wx',mode:0o600});
    if(existsSync(p.build)){
      if(!dir(p.build))fail('UNSAFE_COMPILED_BUILD_PATH');
      const backup=join(this.backupsDir,`${name}-${new Date().toISOString().replaceAll(/[:.]/g,'-')}-${randomBytes(3).toString('hex')}`);
      renameSync(p.build,backup);
    }
    renameSync(stage,p.build);
    rmSync(temporary,{recursive:true,force:true});
    return this.summary(name);
  }
}
