import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,chmodSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const ROOT=resolve(import.meta.dirname,'../operator-studio');
const sha=text=>createHash('sha256').update(text).digest('hex');
async function until(check){for(let i=0;i<70;i++){const r=await check();if(r)return r;await sleep(100);}throw Error('TIMED_OUT_WAITING_FOR_STUDIO');}
test('v15 local GUI prepares isolated Demo issuer, preserves original CMT, gates deploy, and exposes sticky terminal UI',async()=>{
 const root=mkdtempSync(join(tmpdir(),'coxy-v15-api-'));
 const app=join(root,'app'),toolkit=join(root,'toolkit'),port=24300+Math.floor(Math.random()*1300);
 mkdirSync(join(app,'contract'),{recursive:true});mkdirSync(join(app,'managed'));mkdirSync(join(app,'modules'));mkdirSync(toolkit);
 const source='pragma language_version 0.29;\n// Demo issuer source\n';
 writeFileSync(join(app,'contract/Demo.compact'),source);writeFileSync(join(app,'contract/Demo.template.json'),'{}');
 for(const file of ['issuer-main.mjs','issuer-engine.mjs','issuer-vault.mjs','issuer-spec.mjs'])writeFileSync(join(app,'modules',file),'// safe module fixture');
 for(const folder of ['compiler','contract','keys','zkir'])mkdirSync(join(app,'managed/Demo',folder),{recursive:true});
 const build=join(app,'managed','Demo');
 writeFileSync(join(build,'compiler/contract-info.json'),JSON.stringify({'runtime-version':'0.22.0','compiler-version':'0.37.0','language-version':'0.29.0',circuits:[{name:'deriveIssuerCommitment',pure:true,proof:false,arguments:[{name:'secret','type':{'type-name':'Bytes',length:32}}]},{name:'mintToIssuer',pure:false,proof:true,arguments:[{name:'amount'},{name:'nonceIndex'}]}],witnesses:['issuerMinterSecret','issuerNonceSeed'].map(name=>({name,'result type':{'type-name':'Bytes',length:32}}))}));
 writeFileSync(join(build,'compiler/contract-manifest.json'),'{}');writeFileSync(join(build,'contract/index.js'),'export class Contract{}');
 writeFileSync(join(build,'keys/mintToIssuer.prover'),'prover placeholder');writeFileSync(join(build,'keys/mintToIssuer.verifier'),'verifier placeholder');writeFileSync(join(build,'zkir/mintToIssuer.zkir'),'zkir placeholder');
 writeFileSync(join(build,'.coxy-build.json'),JSON.stringify({sha256:sha(source)}));
 const cli=join(toolkit,'coxy-issuer.sh');
 writeFileSync(cli,`#!/bin/bash\nset -e\ncase "$1" in\n  wallet-ready) echo 'WALLET READINESS MOCK' ;;\n  deploy)\n   echo 'MOCK: isolated contract deployment started'\n   echo "NETWORK: $COXY_ISSUER_APP_DIR"\n   printf 'Choose [0]: '\n   IFS= read -r answer\n   if [ "$answer" != 1 ]; then echo 'CANCELLED'; exit 12; fi\n   printf '{"network":"preview","artifactName":"Demo","contractAddress":"%s"}\\n' "$(printf 'a%.0s' {1..64})" > "$COXY_ISSUER_APP_DIR/issuer-public.json"\n   echo 'MOCK_DEPLOY_RETURNED' ;;\n  *) echo 'MOCK_UNKNOWN' ;;\nesac\n`);chmodSync(cli,0o700);
 const mockTerm=join(root,'mock-terminal'),termScript=join(root,'private-terminal-command');writeFileSync(mockTerm,`#!/bin/sh\nprintf '%s' "$4" > ${termScript}\nbash -n ${termScript}\n`);chmodSync(mockTerm,0o700);
 const server=spawn(process.execPath,[join(ROOT,'server.mjs')],{env:{...process.env,HOME:root,
  COXY_STUDIO_TOOLKIT_ROOT:toolkit,COXY_STUDIO_APP_DIR:app,COXY_STUDIO_PORT:String(port),
  COXY_STUDIO_TERMINAL_BIN:mockTerm,COXY_STUDIO_TEST_PAIR_CODE:'private-fixture-pair'},stdio:['ignore','pipe','pipe']});
 let stdout='';server.stdout.on('data',x=>stdout+=x.toString());server.stderr.on('data',x=>stdout+=x.toString());
 const base=`http://127.0.0.1:${port}`;
 const call=async(path,{method='GET',body,csrf,cookie}={})=>{
  const headers={Origin:base};if(body)headers['Content-Type']='application/json';if(csrf)headers['X-Coxy-CSRF']=csrf;if(cookie)headers.Cookie=cookie;
  const r=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});return {status:r.status,json:await r.json(),cookie:r.headers.get('set-cookie')};
 };
 try{
  await until(()=>stdout.includes('LOCAL OPERATOR STUDIO'));
  let r=await call('/api/pair',{method:'POST',body:{code:'private-fixture-pair'}});
  assert.equal(r.status,200);const cookie=r.cookie.split(';')[0],csrf=r.json.csrf;
  r=await call('/api/summary',{cookie});const demo=r.json.projects.find(p=>p.name==='Demo');
  assert.equal(demo.issuerProfile.compatible,true);assert.equal(demo.deploySafe,false);assert.equal(demo.issuerProfile.deployReady,false);
  r=await call('/api/start',{method:'POST',csrf,cookie,body:{operation:'deploy',name:'Demo'}});
  assert.equal(r.status,400);assert.match(r.json.error,/PREPARE_ISOLATED/);
  r=await call('/api/issuer-profile/prepare',{method:'POST',csrf,cookie,body:{name:'Demo'}});
  assert.equal(r.status,201);assert.equal(r.json.profile.matching,true);
  assert.equal(existsSync(join(app,'issuer-public.json')),false);
  r=await call('/api/issuer-profile/wallet-init',{method:'POST',csrf,cookie,body:{name:'Demo'}});
  assert.equal(r.status,202);assert.match(r.json.note,/outside this browser/i);
  const vault=r.json.note&&join(root,'.local/share/coxy-midnight-issuer/studio-projects/Demo');
  mkdirSync(vault,{recursive:true});writeFileSync(join(vault,'wallet.enc.json'),'dummy wallet exists, fixture only');
  // A separate PRIVATE terminal receives the recovery command; no recovery output
  // or input must travel through the web operator transcript.
  r=await call('/api/issuer-profile/wallet-recovery',{method:'POST',csrf,cookie,body:{name:'Demo'}});
  assert.equal(r.status,202);assert.match(r.json.note,/private/i);
  r=await call('/api/summary',{cookie});
  assert.equal(r.json.operation?.kind,'wallet-recovery');
  assert.match(r.json.console,/No recovery words.*sent to this browser/);
  await until(()=>existsSync(termScript));
  const privateCommand=readFileSync(termScript,'utf8');
  assert.match(privateCommand,/wallet-recovery/);
  assert.match(privateCommand,/coxy-issuer\.sh/);
  assert.match(privateCommand,/studio-projects/);
  assert.ok(!/WALLET_SEED|private key value|recovery phrase value/i.test(r.json.console));

  r=await call('/api/issuer-profile/readiness',{method:'POST',csrf,cookie,body:{name:'Demo'}});
  assert.equal(r.status,202);
  await until(async()=>{const q=await call('/api/summary',{cookie});return q.json.stage==='WALLET_READINESS_CHECK_FINISHED';});
  r=await call('/api/start',{method:'POST',csrf,cookie,body:{operation:'deploy',name:'Demo'}});
  assert.equal(r.status,202);
  await until(async()=>{const q=await call('/api/summary',{cookie});return q.json.console.includes('Choose [0]')?q.json:false;});
  r=await call('/api/input',{method:'POST',csrf,cookie,body:{value:'1'}});assert.equal(r.status,200);
  await until(async()=>{const q=await call('/api/summary',{cookie});return !q.json.active&&q.json.console.includes('MOCK_DEPLOY_RETURNED')?q.json:false;});
  const isolated=join(app,'.coxy-studio-isolated-issuers/Demo');
  assert.equal(existsSync(join(isolated,'issuer-public.json')),true);
  assert.equal(existsSync(join(app,'issuer-public.json')),false);
  r=await call('/api/start',{method:'POST',csrf,cookie,body:{operation:'deploy',name:'Demo'}});
  assert.equal(r.status,400);assert.match(r.json.error,/ISOLATED_ISSUER_DEPLOYMENT_ALREADY_RECORDED/);
  const html=readFileSync(join(ROOT,'index.html'),'utf8');const css=readFileSync(join(ROOT,'studio.css'),'utf8');
  assert.match(html,/id="operationPanel"/);assert.match(css,/\.operator-terminal\{position:fixed/);
  assert.match(css,/#studio\{padding-bottom:var\(--operator-dock-height/);
 }finally{server.kill('SIGTERM');rmSync(root,{recursive:true,force:true});}
});
