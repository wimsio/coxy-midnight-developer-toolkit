import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,chmodSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const ROOT=resolve(import.meta.dirname,'../operator-studio');

async function waitFor(check,{tries=60,delay=100}={}){
  let last;for(let i=0;i<tries;i++){last=await check();if(last)return last;await sleep(delay);}throw Error('TIMED_OUT_WAITING_FOR_LOCAL_OPERATOR');
}
test('Studio: pair; custom import/edit/compile; block unsupported deployment; template deploy with approval',async()=>{
 const d=mkdtempSync(join(tmpdir(),'coxy-studio-v14-'));
 const toolkit=join(d,'toolkit'),app=join(d,'app'),port=21000+Math.floor(Math.random()*3500);
 mkdirSync(toolkit,{recursive:true});mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed'),{recursive:true});
 const mockCli=join(toolkit,'coxy-issuer.sh');
 writeFileSync(mockCli,`#!/bin/bash
set -e
APP="$COXY_ISSUER_APP_DIR"
cmd="$1"
case "$cmd" in
 new)
   name="$2"; tpl="$4"
   printf 'pragma language_version 0.29;\\nexport ledger message: Opaque<"string">;\\n' > "$APP/contract/$name.compact"
   printf '{"template":"%s"}\\n' "$tpl" > "$APP/contract/$name.template.json"
   echo 'Created template' ;;
 compile)
   name="$2"; build="$APP/managed/$name"
   mkdir -p "$build/compiler" "$build/contract"
   echo '{"runtime-version":"0.22.0","witnesses":[],"circuits":[{"name":"storeMessage"}]}' > "$build/compiler/contract-info.json"
   echo '{}' > "$build/compiler/contract-manifest.json"
   echo 'export class Contract {}' > "$build/contract/index.js"
   hash=$(sha256sum "$APP/contract/$name.compact" | cut -d' ' -f1)
   printf '{"sha256":"%s"}\\n' "$hash" > "$build/.coxy-build.json"
   echo 'COMPILE PASS' ;;
 deploy)
   echo "DEPLOY $2 on Preview"
   printf 'Local encrypted issuer wallet password (hidden): '
   stty -echo; IFS= read -r secret; stty echo; echo ''
   printf '1. Deploy Preview\\n0. Cancel (default)\\nChoose [0]: '
   IFS= read -r approve
   echo "approved=$approve" ;;
 artifacts) echo "ARTIFACTS_OK $2";;
 contract-state) echo "CONTRACT_STATE_PUBLIC_OK $2";;
 contract-call) echo "INTERACT_PUBLIC_OK $2";;
 *) echo 'Unexpected mock command' >&2; exit 1;;
esac
`);chmodSync(mockCli,0o700);
 const compactBin=join(d,'compact');
 writeFileSync(compactBin,`#!/bin/bash
[ "$1" = "compile" ] || exit 8
mkdir -p "$3/compiler" "$3/contract" "$3/keys" "$3/zkir"
echo '{"compiler-version":"0.37.0","language-version":"0.29.0","runtime-version":"0.22.0","witnesses":[],"circuits":[{"name":"hello"}]}' > "$3/compiler/contract-info.json"
echo '{}' > "$3/compiler/contract-manifest.json"
echo 'export class Contract {}' > "$3/contract/index.js"
echo 'mock compile success'
`);chmodSync(compactBin,0o700);
 const child=spawn(process.execPath,[join(ROOT,'server.mjs')],{
   env:{...process.env,COXY_STUDIO_TOOLKIT_ROOT:toolkit,COXY_STUDIO_APP_DIR:app,
     COXY_STUDIO_COMPACT_BIN:compactBin,COXY_STUDIO_PORT:String(port),COXY_STUDIO_TEST_PAIR_CODE:'mock-test-code'},
   stdio:['ignore','pipe','pipe'],
 });
 const base=`http://127.0.0.1:${port}`;
 let serverOut='';child.stdout.on('data',x=>serverOut+=x.toString());child.stderr.on('data',x=>serverOut+=x.toString());
 const request=async(path,{method='GET',body,csrf='',cookie='',origin=base}={})=>{
   const h={Origin:origin,Host:`127.0.0.1:${port}`};
   if(body)h['Content-Type']='application/json';
   if(csrf)h['X-Coxy-CSRF']=csrf;
   if(cookie)h['Cookie']=cookie;
   const res=await fetch(base+path,{method,headers:h,body:body?JSON.stringify(body):undefined});
   return {res,data:await res.json(),cookie:res.headers.get('set-cookie')};
 };
 try{
   await waitFor(()=>serverOut.includes('LOCAL OPERATOR STUDIO'),{tries:80});
   let r=await request('/api/summary');assert.equal(r.res.status,401);
   r=await request('/api/pair',{method:'POST',body:{code:'mock-test-code'},origin:'https://bad.example'});assert.equal(r.res.status,403);
   r=await request('/api/pair',{method:'POST',body:{code:'mock-test-code'}});assert.equal(r.res.status,200);
   const cookie=r.cookie.split(';')[0],csrf=r.data.csrf;
   r=await request('/api/project/create',{method:'POST',cookie,body:{mode:'blank',name:'demo'}});assert.equal(r.res.status,403);
   r=await request('/api/project/create',{method:'POST',cookie,csrf,body:{mode:'blank',name:'../bad'}});assert.equal(r.res.status,400);
   r=await request('/api/project/create',{method:'POST',cookie,csrf,body:{mode:'blank',name:'customone'}});assert.equal(r.res.status,201);
   assert.match(readFileSync(join(app,'contract','customone.compact'),'utf8'),/pragma language_version/);
   r=await request('/api/project?name=customone',{cookie});assert.equal(r.res.status,200);
   assert.equal(r.data.kind,'custom');assert.equal(r.data.compiled,false);
   const newSource='pragma language_version 0.29;\nexport ledger count: Counter;\n';
   r=await request('/api/project/save',{method:'POST',cookie,csrf,body:{name:'customone',source:newSource,expectedSha256:r.data.sourceSha256}});
   assert.equal(r.res.status,200);const correctHash=r.data.project.sourceSha256;
   r=await request('/api/project/save',{method:'POST',cookie,csrf,body:{name:'customone',source:newSource,expectedSha256:'f'.repeat(64)}});
   assert.equal(r.res.status,400);assert.match(r.data.error,/SOURCE_CHANGED/);
   r=await request('/api/project/compile',{method:'POST',cookie,csrf,body:{name:'customone'}});assert.equal(r.res.status,202);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.stage==='COMPILE_VERIFIED'?x.data:null;});
   r=await request('/api/summary',{cookie});const custom=r.data.projects.find(p=>p.name==='customone');
   assert.equal(custom.compiledFresh,true);assert.equal(custom.sourceSha256,correctHash);
   assert.equal(custom.deploySafe,false);
   r=await request('/api/start',{method:'POST',cookie,csrf,body:{operation:'deploy',name:'customone'}});
   assert.equal(r.res.status,400);assert.match(r.data.error,/CUSTOM_DEPLOY_ADAPTER_REQUIRED/);
   r=await request('/api/project/create',{method:'POST',cookie,csrf,body:{mode:'template',template:'hello',name:'hellodemo'}});
   assert.equal(r.res.status,202);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.stage==='PROJECT_CREATED'?x.data:null;});
   r=await request('/api/project?name=hellodemo',{cookie});assert.equal(r.data.kind,'template');
   r=await request('/api/project/compile',{method:'POST',cookie,csrf,body:{name:'hellodemo'}});assert.equal(r.res.status,202);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.stage==='COMPILE_FINISHED_VERIFY_ARTIFACTS'?x.data:null;});
   r=await request('/api/contract/interface?name=hellodemo',{cookie});assert.equal(r.res.status,200);assert.equal(r.data.compiledFresh,true);assert.equal(r.data.contractAddress,null);assert.equal(r.data.circuits[0].name,'storeMessage');
   r=await request('/api/contract/action',{method:'POST',cookie,csrf,body:{action:'signed-call',name:'hellodemo',circuit:'storeMessage',args:[]}});
   assert.equal(r.res.status,400);assert.match(r.data.error,/TRUSTED_LOCAL/);
   r=await request('/api/contract/action',{method:'POST',cookie,csrf,body:{action:'artifacts',name:'hellodemo'}});
   assert.equal(r.res.status,202);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.console.includes('ARTIFACTS_OK hellodemo')&&!x.data.active?x.data:null;});
   r=await request('/api/summary',{cookie});const hello=r.data.projects.find(p=>p.name==='hellodemo');
   assert.equal(hello.deploySafe,true);
   r=await request('/api/start',{method:'POST',cookie,csrf,body:{operation:'deploy',name:'hellodemo'}});assert.equal(r.res.status,202);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.console.includes('password (hidden)')?x.data:null;});
   r=await request('/api/input',{method:'POST',cookie,csrf,body:{value:'TEST_PASSWORD_MUST_NOT_BE_LOGGED'}});assert.equal(r.res.status,200);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return x.data.console.includes('Choose [0]')?x.data:null;});
   r=await request('/api/summary',{cookie});assert.equal(r.data.prompt.mode,'choice');assert.deepEqual(r.data.prompt.choices,[0,1]);
   r=await request('/api/input',{method:'POST',cookie,csrf,body:{value:'8'}});assert.equal(r.res.status,400);assert.match(r.data.error,/CLI_CHOICE_NOT_ALLOWED/);
   r=await request('/api/input',{method:'POST',cookie,csrf,body:{value:'0'}});assert.equal(r.res.status,200);
   await waitFor(async()=>{const x=await request('/api/summary',{cookie});return !x.data.active?x.data:null;});
   r=await request('/api/summary',{cookie});assert.match(r.data.console,/approved=0/);assert.doesNotMatch(r.data.console,/TEST_PASSWORD_MUST_NOT_BE_LOGGED/);
   // Protect an already deployed project: no edits and no redeploy.
   writeFileSync(join(app,'issuer-public.json'),JSON.stringify({network:'preview',artifactName:'hellodemo',contractAddress:'a'.repeat(64)}));
   r=await request('/api/start',{method:'POST',cookie,csrf,body:{operation:'deploy',name:'hellodemo'}});assert.equal(r.res.status,400);
   r=await request('/api/project/save',{method:'POST',cookie,csrf,body:{name:'hellodemo',source:newSource,expectedSha256:hello.sourceSha256}});assert.equal(r.res.status,400);
 }finally{child.kill('SIGTERM');rmSync(d,{recursive:true,force:true});}
});
