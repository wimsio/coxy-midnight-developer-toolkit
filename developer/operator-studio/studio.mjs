import {confirmAction,askCliResponse,showInfo} from './dialogs.mjs';
/* All source, compilation, and signing remains on the local 127.0.0.1 workstation. */
import {initPlayground, syncPlayground, showPlaygroundTool, reportPlaygroundNotice, refreshPlaygroundTree} from './playground.mjs';
import {initWallet,pollWallet} from './wallet.mjs';

const $=id=>document.getElementById(id);
let csrf='',authenticated=false,active=false,latest=null,loadedSource='',expectedHash='',creatingTemplate=null;
let projects=[],adapterReady=false,stage='IDLE',lastOutput='',wasActive=false;
let donorWallets=[],fundingSignerReady=false,lastDonorKey='';
let contractSignerReady=false,contractInterface=null,reviewedCall=null,lastExplorerSignature='';
let issuerDeployment=null;let issuerSummarySignature='';
let lastProjectTreeFingerprint='';
let lastHelloReceiptSig='';
let lastSelectionsSignature='';
let pendingCliPrompt=null,lastCliPromptKey='',cliModalPromise=null;
const notice=s=>{$('notice').textContent=s;reportPlaygroundNotice(s);};
const sourceStatus=s=>{$('sourceStatus').textContent=s;};
async function api(path,{method='GET',data,csrfRequired=true}={}){
  const headers={'Accept':'application/json'};
  if(data!==undefined)headers['Content-Type']='application/json';
  if(csrfRequired&&csrf)headers['X-Coxy-CSRF']=csrf;
  const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers,body:data===undefined?undefined:JSON.stringify(data)});
  let body;try{body=await r.json();}catch{throw new Error('LOCAL_OPERATOR_RESPONSE_INVALID');}
  if(!r.ok)throw new Error(body.error||'LOCAL_OPERATOR_ERROR');return body;
}
const validName=name=>/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name);
const listOption=(value,label)=>new Option(label,value);
const issuerProject=p=>p?.issuerProfile?.compatible;
function showCreationMode(){
  $('templateBox').hidden=$('creationMode').value!=='template';
  $('importBox').hidden=$('creationMode').value!=='import';
}
function setSelections(){
  const signature=JSON.stringify(projects.map(p=>[p.name,p.compiled,p.compiledFresh,p.kind]));
  if(signature===lastSelectionsSignature)return; // Never recreate an open dropdown every 2 seconds.
  if(['projectChoice','contract','dappProject'].includes(document.activeElement?.id))return;
  lastSelectionsSignature=signature;
  const selected=$('contract').value,old=$('projectChoice').value;
  $('contract').replaceChildren(listOption('','Choose compiled contract'));
  $('projectChoice').replaceChildren(listOption('','Choose an existing contract'));
  for(const p of projects){
    $('projectChoice').append(listOption(p.name,`${p.name} (${p.kind})`));
    if(p.compiled)$('contract').append(listOption(p.name,`${p.name}${p.compiledFresh?'':' - stale build'}`));
  }
  if(projects.some(x=>x.name===old))$('projectChoice').value=old;
  if(projects.some(x=>x.name===selected&&x.compiled))$('contract').value=selected;
  const dappBefore=$('dappProject').value;
  $('dappProject').replaceChildren(listOption('','Choose a compiled project'));
  for(const p of projects.filter(p=>p.compiled))$('dappProject').append(listOption(p.name,p.name));
  if(projects.some(p=>p.name===dappBefore&&p.compiled))$('dappProject').value=dappBefore;
}
function selectedProject(){return projects.find(p=>p.name===$('contract').value);}
function buildText(p){
  if(!p)return 'Choose a contract in Step 02.';
  return `Contract: ${p.name}\nMode: ${issuerProject(p)?'issuer-compatible private contract (NOT the classroom '+(p.template||'')+' circuit)':p.kind+(p.template?' ('+p.template+')':'')}\nCompiled: ${p.compiled?'YES':'NO'}\nSource matches compiled build: ${p.compiledFresh?'YES':'NO'}\nCircuits: ${p.circuits.join(', ')||'none'}\nPrivate witnesses: ${p.witnessNames.join(', ')||'none'}\nProtected: ${p.lock||'no'}`;
}
function deployInfo(){
  const p=selectedProject();
  if(!p){$('deploymentReadiness').textContent='Select a compiled contract.';$('abiDiagnostics').textContent='Select a compiled contract to inspect the public compiler ABI.';$('deploy').disabled=true;return;}
  const profile=p.issuerProfile||{};
  const issuerLike=issuerProject(p);
  $('issuerSetup').hidden=!issuerLike;
  const eligible=p.compiledFresh&&!p.lock&&(p.deploySafe||(issuerLike?profile.deployReady:adapterReady));
  $('deploy').disabled=active||!eligible;
  const reason=p.lock?`BLOCKED: ${p.lock}`:!p.compiledFresh?'BLOCKED: compile the CURRENT source first':p.deploySafe?
    'READY FOR ORIGINAL TOOLKIT: supported classroom template without private witnesses.':
    issuerLike?profile.deploymentRecorded?'ALREADY DEPLOYED in the isolated issuer profile; do not repeat.':
      profile.pending?'DEPLOYMENT PENDING; reconcile the chain before retrying.':
      !profile.prepared?'STEP 1: Prepare the isolated project and new private wallet.':
      !profile.matching?'BLOCKED: isolated source/compiled build mismatch.':
      !profile.walletReadyForCheck?'STEP 2: Create and fund a separate issuer wallet.':
      'READY FOR ISSUER CLI: profile isolated; confirm DUST funding in Step 3 before deploying.':
    adapterReady?'CUSTOM DEPLOY: trusted private adapter configured. Verify witness authorization first.':
      `DEPLOYMENT BLOCKED: ${profile.abiReason||'CUSTOM_DEPLOY_ADAPTER_REQUIRED'}; ${profile.abiDetail||'a contract-specific signer must be installed.'}`;
  $('deploymentReadiness').textContent=`${p.name} | ${p.buildType}\nCircuits: ${p.circuits.join(', ')||'none'}\nWitnesses: ${p.witnessNames.join(', ')||'none'}\n${reason}`;
  const details=[
    `Compiled project: ${p.name}`,
    `Source/current build matched: ${p.compiledFresh?'YES':'NO'}`,
    `Private witnesses: ${p.witnessNames.join(', ')||'none'}`,
    `Issuer-compatible: ${profile.compatible?'YES':'NO'}`,
    `Check: ${profile.abiReason||'NOT_CHECKED'}`,
    `Details: ${profile.abiDetail||'Not available'}`,
    `Approved private adapter: ${adapterReady?'INSTALLED':'NOT INSTALLED'}`,
    `Deployment guard: ${p.lock||'none'}`,
  ];
  if(p.kind==='template'&&p.witnessNames.length)
    details.push('The classroom template label does NOT override the actual compiled circuits. A Hello World deployer cannot authorize an issuer-style contract.');
  if(!profile.compatible&&p.witnessNames.length&&!adapterReady)
    details.push('Next: use the appropriate reviewed private witness/signer adapter. Do not recompile solely to make this guard pass, and do not force-enable the button.');
  $('abiDiagnostics').textContent=details.join('\n');
  if(issuerLike){
    $('issuerSetupStatus').textContent=
      `Verified issuer ABI: ${profile.abiReason}\nIsolated project: ${profile.prepared?'PREPARED':'NOT PREPARED'}\nOriginal build unchanged: ${profile.matching?'YES':'not checked'}\nSeparate wallet: ${profile.walletReadyForCheck?'PRESENT':'NOT CREATED'}\nPreview deployment: ${profile.deploymentRecorded?'ALREADY RECORDED':'NOT RECORDED'}\nPending deployment: ${profile.pending?'YES':'NO'}\nLocal folder: ${profile.folder}`;
    $('prepareIssuer').disabled=active||profile.prepared||!!p.lock;
    $('initIssuerWallet').disabled=active||!profile.prepared||!profile.matching||profile.walletReadyForCheck;
    $('recoverIssuerWallet').disabled=active||!profile.prepared||!profile.matching||!profile.walletReadyForCheck;
    $('checkIssuerWallet').disabled=active||!profile.walletReadyForCheck||!profile.matching;
    $('registerIssuerDust').disabled=active||!profile.walletReadyForCheck||!profile.matching||profile.deploymentRecorded;
  }
}
function updateEditor(){
  const editing=latest;
  $('saveProject').disabled=active||!editing||!!editing.lock;
  $('compileProject').disabled=active||!editing||!!editing.lock;
  $('loadProject').disabled=!editing;
  $('sourceEditor').disabled=!editing||!!editing.lock;
  $('editorState').textContent=!editing?'Open a contract to begin':editing.lock?editing.lock:
    $('sourceEditor').value!==loadedSource?'Unsaved source changes':'Saved locally';
  $('editorCount').textContent=`${new Blob([$('sourceEditor').value]).size.toLocaleString()} bytes`;
  $('buildSummary').textContent=buildText(editing);
  $('artifactInfo').textContent=editing?
    `Build: ${editing.buildType}\nGenerated files: compiler/, contract/, keys/, zkir/\nCircuits: ${editing.circuits.join(', ')||'none'}\nPrivate witnesses: ${editing.witnessNames.join(', ')||'none'}\nBuild status: ${editing.compiledFresh?'SOURCE MATCHED':editing.compiled?'OUTDATED / UNKNOWN HASH':'NOT COMPILED'}`:
    'No project opened.';
}
async function loadProject(name,openEditor=true){
  if(!validName(name))return;
  try{
    const p=await api('project?name='+encodeURIComponent(name));
    latest=p;loadedSource=p.source;expectedHash=p.sourceSha256;
    $('editorName').textContent=p.name+'.compact';
    $('sourceEditor').value=p.source;
    $('projectChoice').value=p.name;
    if(p.compiled)$('contract').value=p.name;
    updateEditor();deployInfo();
    if(openEditor){$('editStep').open=true;$('compileStep').open=true;}
    sourceStatus(`Loaded ${p.name}. Source stays on this local machine.`);
    syncPlayground({projects,selectedName:p.name,dirty:false,active,stage,consoleText:lastOutput});
  }catch(e){sourceStatus(e.message);}
}
async function refresh(){
  if(!authenticated)return;
  try{
    const s=await api('summary');
    projects=s.projects||[];adapterReady=!!s.customDeployAdapterReady;
    fundingSignerReady=!!s.fundingSignerReady;contractSignerReady=!!s.contractCallSignerReady;
    if($('donorSignerState'))$('donorSignerState').textContent=fundingSignerReady?'Local signer configured: review the exact recipient and amount before any private-terminal approval. This is not proof of wallet readiness.':'The wallet can be linked and checked privately. Sending or DUST redesignation from the imported vault requires a reviewed local SDK signer runtime. You can use Coxy Wallet to send tNIGHT now.';
    if($('donorSendNight'))$('donorSendNight').disabled=!fundingSignerReady||!$('fundingSource').value||active;
    if($('donorDesignateDust'))$('donorDesignateDust').disabled=!fundingSignerReady||!$('fundingSource').value||active;
    const issuer=s.deployment;issuerDeployment=issuer;
    const issuerCard=$('currentIssuer');issuerCard.replaceChildren();
    if(hex64(issuer?.contractAddress)){
      const text=document.createElement('span');text.textContent=(issuer.artifactName||'unnamed')+' · '+(issuer.status||'verification unavailable')+'\nContract: ';
      issuerCard.append(text);appendExplorerLink(issuerCard,issuer.contractAddress,contractUrl(issuer.contractAddress));
    }else issuerCard.textContent='No existing issuer deployment found';
    renderIssuerWalletSummary(s.issuerPublic,issuer);
    $('buildInfo').textContent=`${projects.length} project(s) in the local workspace\n`+
      `Compiled: ${projects.filter(p=>p.compiled).length}; ready: ${projects.filter(p=>p.compiledFresh).length}\n`+
      `Protected projects cannot be edited or redeployed.`;
    setSelections();
    active=s.active;stage=s.stage;
    if(active&&!wasActive){
      $('operationPanel').classList.remove('compact');
      $('dockToggle').textContent='Compact view';
      $('dockToggle').setAttribute('aria-expanded','true');
      updateDockSpace();
    }
    wasActive=active;
    $('stage').textContent=stage;
    const nextOutput=s.console||'No operation running.';
    if(nextOutput!==lastOutput){
      const atBottom=$('console').scrollHeight-$('console').scrollTop-$('console').clientHeight<65;
      $('console').textContent=nextOutput;lastOutput=nextOutput;
      if($('followLogs').checked||atBottom)requestAnimationFrame(()=>{$('console').scrollTop=$('console').scrollHeight;});
    }
    $('mint').disabled=active; $('issuerSend').disabled=active; $('issuerReadWallet').disabled=active; $('issuerReadContract').disabled=active; $('issuerSendAmount').disabled=active; $('issuerSendTo').disabled=active; $('issuerVerifyTx').disabled=active; $('createProject').disabled=active;
    $('openArtifacts').disabled=active||!latest?.compiled;
    refreshExplorerLinks(s.explorer||{},issuer);
    updateCliPrompt(s.prompt||{mode:'private',choices:[]},active);
    refreshCliDialog(s.pendingInput,active);
    updateDappButtons();
    const inputEnabled=active&&['mint','deploy','readiness','register-dust','contract-call','issuer-transfer','issuer-wallet','issuer-status','wallet-check'].includes(s.operation?.kind);
    $('answer').disabled=$('sendInput').disabled=$('cancelAtPrompt').disabled=!inputEnabled;
    updateEditor();deployInfo();

    if(creatingTemplate&&!active&&stage==='PROJECT_CREATED'){
      const n=creatingTemplate;creatingTemplate=null;
      if(projects.some(p=>p.name===n))await loadProject(n);
      notice(`Template ${n} created. Review source and choose Save and compile.`);
    }
    if(latest){
      const current=projects.find(p=>p.name===latest.name);
      if(current&&$('sourceEditor').value===loadedSource){latest={...latest,...current};updateEditor();}
    }
    syncPlayground({projects,selectedName:latest?.name||'',dirty:!!latest&&$('sourceEditor').value!==loadedSource,active,stage,consoleText:nextOutput});
    void pollWallet();
    if(contractInterface&&isGuidedHello())void pollHelloReceipt();
    const projectTreeFingerprint=JSON.stringify(projects.map(p=>[p.name,p.compiled,p.compiledFresh,p.kind]));
    if(projectTreeFingerprint!==lastProjectTreeFingerprint){lastProjectTreeFingerprint=projectTreeFingerprint;void refreshPlaygroundTree();}

  }catch(e){notice('Local operator status failed: '+e.message);}
}
async function createProject(){
  if(active)return;
  const name=$('newName').value.trim(),mode=$('creationMode').value;
  if(!validName(name)){notice('Name must start with a letter, then use letters, digits, underscore or hyphen (max 64).');return;}
  if(projects.some(p=>p.name===name)){notice('That contract name already exists. Choose a new name to preserve its sources.');return;}
  let source;
  if(mode==='import'){
    const f=$('sourceFile').files?.[0];
    if(!f||!f.name.endsWith('.compact')||f.size>160000){notice('Choose one .compact source file smaller than 160 KB.');return;}
    source=await f.text();
  }
  try{
    const data={name,mode};
    if(mode==='template')data.template=$('template').value;
    if(mode==='import')data.source=source;
    const out=await api('project/create',{method:'POST',data});
    if(mode==='template'){
      creatingTemplate=name;notice('Original toolkit is creating the template locally. Check the operation log.');
    }else{
      notice(`Created ${name}. Edit the code and compile when ready.`);
      await refresh();await loadProject(name);
    }
    $('creationStatus').textContent=out.note||'Project created locally.';
    await refresh();
  }catch(e){notice('Project creation failed: '+e.message);}
}
async function saveProject(){
  if(!latest||active)return false;
  try{
    const p=await api('project/save',{method:'POST',data:{name:latest.name,source:$('sourceEditor').value,expectedSha256:expectedHash}});
    latest={...latest,...p.project};loadedSource=$('sourceEditor').value;expectedHash=p.project.sourceSha256;
    sourceStatus('Source saved locally. Compile to update artifacts.');await refresh();return true;
  }catch(e){sourceStatus('SAVE BLOCKED: '+e.message);return false;}
}
async function compileProject(){
  if(!latest||active)return;
  if($('sourceEditor').value!==loadedSource&&!(await saveProject()))return;
  try{
    await api('project/compile',{method:'POST',data:{name:latest.name}});
    notice(`Compilation started for ${latest.name}. No wallet transaction.`);
    $('compileStep').open=true;await refresh();
  }catch(e){notice('Compilation blocked: '+e.message);}
}
function renderIssuerWalletSummary(info,deployment){
  const target=$('issuerWalletSummary');if(!target)return;
  const signature=JSON.stringify([info?.walletPresent,info?.publicIssuerAddress,info?.lastMintEvent,info?.lastTransferEvent,deployment?.tokenColor]);
  if(signature===issuerSummarySignature)return;issuerSummarySignature=signature;
  target.replaceChildren();
  const lines=[
    `Issuer vault: ${info?.walletPresent?'FOUND · linked to this original CMT issuer':'NOT FOUND'}`,
    `Public unshielded address: ${info?.publicIssuerAddress||'not in public snapshot; sync issuer wallet'}`,
    `Asset color: ${deployment?.tokenColor||'verified by issuer CLI (not available in public manifest)'}`,
    `Last recorded mint: ${info?.lastMintEvent?(info.lastMintEvent.status+(info.lastMintEvent.nonceIndex!==null?' · nonce '+info.lastMintEvent.nonceIndex:'')):'no local mint event in last 250 lines'}`,
    `Last recorded transfer: ${info?.lastTransferEvent?info.lastTransferEvent.status:'no local transfer event in last 250 lines'}`,
    'Spendable CMT: PRIVATE · use issuer Wallet SDK transfer preflight (not public explorer).',
  ];
  const pre=document.createElement('span');pre.textContent=lines.join('\n');target.append(pre);
  if(info?.publicIssuerAddress){
    const btn=document.createElement('button');btn.type='button';btn.className='tiny-copy';btn.textContent='Copy public issuer address';
    btn.onclick=()=>navigator.clipboard.writeText(info.publicIssuerAddress).then(()=>notice('Public issuer address copied. An unshielded address does NOT reveal shielded CMT balance.')).catch(()=>notice('Clipboard unavailable; copy the displayed public address manually.'));
    target.append(btn);
  }
  if(info?.lastMintEvent?.transactionId)appendExplorerLink(target,'Recorded mint receipt',txUrl(info.lastMintEvent.transactionId));
  if(info?.lastTransferEvent?.transactionId)appendExplorerLink(target,'Recorded transfer receipt',txUrl(info.lastTransferEvent.transactionId));
  if(['ACTION_STARTED','TRANSACTION_RETURNED','SUBMITTED_NOT_YET_VERIFIED','SUBMITTED_NOT_RECIPIENT_CONFIRMED'].includes(info?.lastTransferEvent?.status)){
    const warning=document.createElement('p');warning.className='small';warning.textContent='An earlier issuer transfer is not recipient-confirmed in the local journal. The original CLI may block another send. Verify the earlier transaction and recipient balance; never remove a pending guard to force a new send.';target.append(warning);
  }
}
async function issuerCheck(mode){
  try{const out=await api('issuer/check',{method:'POST',data:{mode}});notice(out.note);await refresh();}
  catch(e){notice('Issuer check unavailable: '+e.message);}
}
async function issuerSend(event){
  event.preventDefault();if(active)return;
  const recipient=$('issuerSendTo').value.trim(),amount=$('issuerSendAmount').value.trim();
  const pat=/^mn_shield-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{55,160}$/;
  if(!pat.test(recipient)){notice('Enter a PUBLIC Preview shielded recipient address (mn_shield-addr_preview1…). The original SDK will check the complete checksum.');return;}
  if(!/^[1-9][0-9]{0,19}$/.test(amount)||BigInt(amount)>18446744073709551615n){notice('Enter a positive integer of raw CMT units.');return;}
  if(!hex64(issuerDeployment?.contractAddress)){notice('No verified Preview issuer contract loaded. Check contract first.');return;}
  const confirm=`TRANSFER ${amount} TO ${recipient}`;
  if(!(await confirmAction(`REAL MIDNIGHT PREVIEW TRANSFER\n\nFrom: existing CMT issuer wallet\nAmount: ${amount} raw CMT\nTo: ${recipient}\n\nUses original issuer CLI and DUST. It will ask for password and a SECOND 1/0 approval.\n\nDo not retry if a transaction may have been submitted.\n\nContinue?`)))return;
  try{
    const out=await api('issuer/send',{method:'POST',data:{amount,recipient,contractAddress:issuerDeployment.contractAddress,confirm}});
    notice(out.note);$('issuerSendTo').value='';$('mintStep').open=true;await refresh();
  }catch(e){notice('Issuer transfer blocked: '+e.message);}
}
async function issuerLatest(){
  $('issuerLatestReceipt').textContent='Reading Preview public contract action. This does not expose shielded balances.';
  try{const a=await api('latest-issuer-action');const box=$('issuerLatestReceipt');box.replaceChildren();
    const t=document.createElement('span');t.textContent=a.found?`Latest call: ${a.entryPoint||'unknown'}\nTransaction status: ${a.status}\nBlock: ${a.blockHeight??'unknown'}\nThe public receipt is not evidence of a particular shielded amount or owned wallet coin.\n`:'No on-chain action found: '+(a.note||'');box.append(t);
    if(hex64(a.hash))appendExplorerLink(box,'Open latest mint/call transaction',txUrl(a.hash));
  }catch(e){$('issuerLatestReceipt').textContent='Indexer currently unavailable: '+e.message+'. Do not repeat a mint or transfer.';}
}
async function issuerVerifyReceipt(){
  const raw=$('issuerReceiptHash').value.trim();
  if(!/^(?:0x)?[a-f0-9]{64}$/i.test(raw)){$('issuerReceiptStatus').textContent='Enter a 64-character hexadecimal public transaction hash.';return;}
  $('issuerReceiptStatus').textContent='Checking public Preview transaction. No blockchain transaction is submitted.';
  try{const r=await api('funding/receipt?hash='+encodeURIComponent(raw));const box=$('issuerReceiptStatus');box.replaceChildren();
    const t=document.createElement('span');t.textContent=`Status: ${r.status}\nBlock: ${r.blockHeight??'unknown'}\nA SUCCESS receipt still requires the recipient to sync and verify its PRIVATE CMT balance.\n`;box.append(t);
    if(hex64(r.hash))appendExplorerLink(box,'View transaction on Preview',txUrl(r.hash));
  }catch(e){$('issuerReceiptStatus').textContent='Public receipt lookup unavailable: '+e.message+'; do not retry an uncertain send.';}
}
async function start(kind){
  if(active)return;
  let data;
  if(kind==='mint'){
    data={operation:'mint',amount:$('amount').value,contractAddress:$('currentIssuer').textContent.match(/[0-9a-f]{64}/i)?.[0]};
    if(!/^[1-9][0-9]{0,3}$/.test(String(data.amount))||Number(data.amount)>1000){notice('Amount must be 1-1000.');return;}
  }else{
    const p=selectedProject();if(!p||!p.compiledFresh||p.lock){notice('Choose a current, unprotected compiled contract.');return;}
    if(!p.deploySafe&&!issuerProject(p)&&!adapterReady){notice('A contract-specific trusted deploy adapter is required. See the local Studio manual.');return;}
    if(issuerProject(p)&&!p.issuerProfile.deployReady){notice('First prepare this issuer profile, create its separate wallet and confirm DUST.');return;}
    data={operation:'deploy',name:p.name};
  }
  const detail=kind==='mint'?`Issue ${data.amount} NEW CMT raw units? This increases total supply.`:
    `Deploy NEW ${data.name} on Midnight Preview? This may incur real DUST fees. Ensure correct verifier keys and witness behavior.`;
  if(!(await confirmAction(detail+'\n\nLocal signing and a separate explicit 1/0 confirmation are still required. Never retry an uncertain submission.')))return;
  try{await api('start',{method:'POST',data});notice('Local operator launched. Review its transaction prompts below.');await refresh();}
  catch(e){notice(e.message);}
}
async function response(value){
  if(!active||!pendingCliPrompt){notice('No CLI response required right now.');return;}
  // The user has already reviewed the numeric choice in the SweetAlert dialog.
  // Do not insert another asynchronous confirmation between the live prompt
  // and the input, where the process could exit or switch prompts.
  const responseKey=pendingCliPrompt.key;
  pendingCliPrompt=null;
  try{await api('input',{method:'POST',data:{value}});lastCliPromptKey=responseKey;void refresh();}
  catch(e){
    if(/CLI_NOT_AWAITING_NEW_INPUT|NO_RUNNING_CLI/.test(e.message)){notice('That CLI prompt has expired or was already answered. No second response was sent.');}
    else notice('Input was not accepted: '+e.message);
    void refresh();
  }
}
async function checkLatestIssuerAction(){
  $('latestIssuerAction').textContent='Reading public Midnight Preview indexer. No transaction is submitted.';
  try{const a=await api('latest-issuer-action');const box=$('latestIssuerAction');box.replaceChildren();
    const text=document.createElement('span');text.textContent=a.found?
      `Latest public call: ${a.entryPoint} | Block ${a.blockHeight} | ${a.status}\n${a.note}\n`:
      a.note||'Public action unavailable';box.append(text);
    if(hex64(a.hash))appendExplorerLink(box,'View transaction '+a.hash,txUrl(a.hash));}
  catch(e){$('latestIssuerAction').textContent='Public query unavailable: '+e.message;}
}
async function issuerAction(which){
  const p=selectedProject();
  if(!issuerProject(p)){notice('Choose a compatible issuer-style compiled contract.');return;}
  const name=p.name;
  if(which==='wallet-recovery'&&!(await confirmAction('Open a separate PRIVATE Linux terminal to view this wallet’s 24 recovery words? NEVER put the words into the browser, chat or logs. Ensure nobody can see your screen.')))return;
  if(which==='wallet-init'&&!(await confirmAction('Create a NEW isolated issuer wallet for '+name+'? This opens a PRIVATE Linux terminal (outside this browser) where you must back up any recovery material offline. It does not reuse the existing CMT wallet.')))return;
  if(which==='prepare'&&!(await confirmAction('Create a separate, local-only deployment profile for '+name+'? The original CMT issuer and wallet will not be modified.')))return;
  if(which==='register-dust'&&!(await confirmAction('Register NIGHT for DUST for the SEPARATE wallet belonging to '+name+'? This may submit a real Preview transaction. A further CLI approval is required.')))return;
  try{
    const data={name};
    if(which==='register-dust')data.confirm=`REGISTER DUST ${name}`;
    const out=await api('issuer-profile/'+which,{method:'POST',data});
    notice(out.note||`Issuer step ${which} started for ${name}. Check the persistent bottom log.`);
    await refresh();
  }catch(e){notice(`${which}: ${e.message}`);}
}
// Funding UI handles PUBLIC addresses and PUBLIC transaction hashes only.
// No address is sent to any local private-key routine, and no field is persisted.
const NIGHT_PREFIX=/^mn_addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{25,150}$/;
const DUST_PREFIX=/^mn_dust-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{20,150}$/;
async function readFundingAddresses(){
  const p=selectedProject();if(!issuerProject(p)||!p.issuerProfile?.prepared){notice('Prepare and select a dedicated issuer project first.');return;}
  try{
    const data=await api('issuer-profile/funding?name='+encodeURIComponent(p.name));
    if(data.nightAddress && document.activeElement!==$('fundNightAddress'))$('fundNightAddress').value=data.nightAddress;
    if(data.dustAddress && document.activeElement!==$('fundDustAddress'))$('fundDustAddress').value=data.dustAddress;
    $('publicFundingNotice').textContent=data.note+(data.nightAddress?' Public tNIGHT address loaded.':' Enter the public tNIGHT address from wallet creation if needed.');
    notice('Public funding metadata refreshed. This does not synchronize, unlock, or sign with the wallet.');
  }catch(e){$('publicFundingNotice').textContent='Public address lookup unavailable: '+e.message;}
}
async function copyPublicFundingAddress(kind){
  const field=$(kind==='dust'?'fundDustAddress':'fundNightAddress');
  const pattern=kind==='dust'?DUST_PREFIX:NIGHT_PREFIX;
  const address=field.value.trim();
  if(!pattern.test(address)){notice(`Enter the PUBLIC Midnight Preview ${kind==='dust'?'DUST receiver':'unshielded NIGHT'} address first. This is a format check, not a checksum validation.`);return;}
  try{await navigator.clipboard.writeText(address);notice(`Public ${kind==='dust'?'DUST receiver':'tNIGHT receiving'} address copied. Check the network and full address in the sending wallet before signing.`);}
  catch{field.focus();field.select();notice('Clipboard unavailable. Copy the selected public address manually.');}
}
async function checkFundingReceipt(){
  const raw=$('fundingTxHash').value.trim();
  if(!/^(?:0x)?[0-9a-f]{64}$/i.test(raw)){$('fundingReceiptResult').textContent='Enter a valid public Preview transaction hash (64 hexadecimal characters).';return;}
  $('fundingReceiptResult').textContent='Checking the public Preview indexer. No wallet operation or transaction is submitted.';
  try{
    const data=await api('funding/receipt?hash='+encodeURIComponent(raw));
    $('fundingReceiptResult').textContent=`Transaction: ${data.hash}\nStatus: ${data.status}\n${data.blockHeight?'Block: '+data.blockHeight+'\n':''}${data.note}`;
  }catch(e){$('fundingReceiptResult').textContent='Public lookup unavailable: '+e.message+'. Recheck later without resubmitting funding.';}
}
function showDonor(){
  const donor=donorWallets.find(w=>w.id===$('fundingSource').value);
  $('donorPublicStatus').textContent=donor?
    `Wallet: ${donor.label}\nEncrypted local vault: ${donor.walletPresent?'FOUND':'NOT FOUND'}\nPublic Preview NIGHT: ${donor.nightAddress||'not in checkpoint yet'}\nDUST receiver: ${donor.dustAddress||'not in checkpoint yet'}\nBalance: verify privately using Wallet SDK. Import is not proof of funds.`:
    'Select an existing encrypted Coxy issuer Preview wallet. No wallet secrets are imported into the browser.';
  $('checkDonorWallet').disabled=!donor;
  $('donorSendNight').disabled=!donor||!fundingSignerReady||active;
  $('donorDesignateDust').disabled=!donor||!fundingSignerReady||active;
}
async function refreshDonors(){
  if(!authenticated)return;
  try{
    const data=await api('funding-wallets');
    donorWallets=data.wallets||[];fundingSignerReady=!!data.signerReady;
    const selected=$('fundingSource').value;
    const snapshot=donorWallets.map(w=>w.id+'-'+w.walletPresent+'-'+w.nightAddress).join('|');
    if(snapshot!==lastDonorKey){
      lastDonorKey=snapshot;
      $('fundingSource').replaceChildren(listOption('','Choose existing Preview funding wallet'));
      for(const w of donorWallets)$('fundingSource').append(listOption(w.id,w.label+(w.walletPresent?'':' (wallet not found)')));
      if(donorWallets.some(w=>w.id===selected))$('fundingSource').value=selected;
      else if(donorWallets.find(w=>w.id==='cmt'&&w.walletPresent))$('fundingSource').value='cmt';
    }
    showDonor();
  }catch(e){$('donorPublicStatus').textContent='Public donor wallet lookup unavailable: '+e.message;}
}
async function importDonor(){
  try{
    const r=await api('funding-wallet/import',{method:'POST',data:{label:$('donorLabel').value.trim(),
      folder:$('donorFolder').value.trim(),build:$('donorBuild').value.trim()}});
    notice(r.note);await refreshDonors();$('fundingSource').value=r.wallet.id;showDonor();
  }catch(e){notice('Wallet link refused: '+e.message);}
}
async function checkDonor(){
  const donor=$('fundingSource').value;
  if(!donor){notice('Select an encrypted funding wallet first.');return;}
  if(!(await confirmAction('Open a separate PRIVATE terminal for this imported wallet to synchronize and view its tNIGHT/DUST balances? Wallet passwords stay in that terminal.')))return;
  try{const r=await api('funding-wallet/check',{method:'POST',data:{walletId:donor}});notice(r.note);}
  catch(e){notice('Funding wallet readiness: '+e.message);}
}
async function donorFunding(phase){
  const donor=$('fundingSource').value,p=selectedProject();
  const external=$('externalFundingRecipient').checked;
  if(!external&&(!issuerProject(p)||!p.issuerProfile?.walletReadyForCheck)){notice('Choose a prepared issuer project wallet, or select the external-recipient checkbox for another Preview address.');return;}
  if(!donor){notice('Select an imported funded wallet first.');return;}
  const destinationField=$(phase==='send-night'?'fundNightAddress':'fundDustAddress');
  const recipient=destinationField.value.trim();
  const pattern=phase==='send-night'?NIGHT_PREFIX:DUST_PREFIX;
  if(!pattern.test(recipient)){notice('Enter and verify the public Preview '+(phase==='send-night'?'NIGHT':'DUST')+' recipient in the funding wizard first.');return;}
  const amountNight=$('donorNightAmount').value.trim();
  if(phase==='send-night'&&!/^(?:0|[1-9][0-9]{0,7})(?:\.[0-9]{1,6})?$/.test(amountNight)){notice('Use a positive tNIGHT amount, up to 6 decimals.');return;}
  const message=phase==='send-night'?`Send ${amountNight} tNIGHT from the selected donor to the Preview address below?`:
    'REDIRECT donor NIGHT registration to generate future DUST for this new wallet? Existing donor DUST is NOT transferred and may begin to decay.';
  if(!(await confirmAction(message+'\n'+recipient+'\n\nA SEPARATE private terminal and approval are required. An uncertain submission must not be retried.')))return;
  const confirm=phase==='send-night'?'SEND PREVIEW NIGHT':'REDIRECT PREVIEW DUST';
  try{
    const r=await api('funding-wallet/fund',{method:'POST',data:{walletId:donor,destinationProject:external?'':p.name,phase,recipient,amountNight,confirm}});
    notice(r.note);
  }catch(e){notice('Funding operation not started: '+e.message);}
}

const PREVIEW='https://preview.midnightexplorer.com';
const hex64=h=>typeof h==='string'&&/^(?:0x)?[0-9a-f]{64}$/i.test(h);
const txUrl=h=>`${PREVIEW}/transactions/0x${h.replace(/^0x/i,'').toLowerCase()}`;
const contractUrl=h=>`${PREVIEW}/contracts/0x${h.replace(/^0x/i,'').toLowerCase()}`;
function appendExplorerLink(parent,title,url){
  const link=document.createElement('a');link.href=url;link.textContent=title;link.target='_blank';link.rel='noopener noreferrer';parent.append(link);
}
function refreshExplorerLinks(parsed,issuer){
  const contracts=[...(parsed.contracts||[])];if(hex64(issuer?.contractAddress))contracts.unshift(issuer.contractAddress);
  if(hex64(contractInterface?.contractAddress))contracts.unshift(contractInterface.contractAddress);
  const transactions=(parsed.transactions||[]).filter(hex64);
  const uniqueC=[...new Set(contracts.filter(hex64).map(h=>h.replace(/^0x/i,'').toLowerCase()))].slice(0,5);
  const uniqueT=[...new Set(transactions.map(h=>h.replace(/^0x/i,'').toLowerCase()))].slice(0,5);
  const sig=JSON.stringify({uniqueC,uniqueT});if(sig===lastExplorerSignature)return;
  lastExplorerSignature=sig;const host=$('explorerLinks');host.replaceChildren();
  for(const c of uniqueC)appendExplorerLink(host,'Contract '+c.slice(0,9)+'…'+c.slice(-6),contractUrl(c));
  for(const h of uniqueT)appendExplorerLink(host,'Transaction '+h.slice(0,9)+'…'+h.slice(-6),txUrl(h));
}
/** Only verified live local PTY prompts produce modal inputs; never prompt during sync. */
async function showCliDialog(force=false){
  const prompt=pendingCliPrompt;
  if(!active||!prompt||cliModalPromise)return;
  if(!force&&prompt.key===lastCliPromptKey)return;
  // Opening a modal during native select navigation can cancel a choice.
  if(!force&&['contract','projectChoice','dappProject','walletChoice'].includes(document.activeElement?.id))return;
  lastCliPromptKey=prompt.key;
  const call=(async()=>{
    const value=await askCliResponse(prompt);
    if(value!==null&&value!==undefined){
      // The private password never enters the console, URL or localStorage.
      await response(String(value));
    }
  })();
  cliModalPromise=call;
  try{await call;}finally{cliModalPromise=null;}
}
function refreshCliDialog(prompt,working){
  pendingCliPrompt=working&&prompt?prompt:null;
  const button=$('openCliPrompt');
  button.disabled=!pendingCliPrompt;
  const state=$('cliPromptState');
  if(!pendingCliPrompt){
    state.textContent=working?'Operation running · waiting for the CLI to request input':'No CLI input requested.';
    return;
  }
  const p=pendingCliPrompt;
  const kind=p.mode==='password'?'Wallet password required':(p.mode==='choice'||p.mode==='unlisted-choice')?`Approval required · ${p.choices.join(' / ')||'original CLI numeric choice'}`:'Public message requested';
  state.textContent=kind;
  button.textContent=p.mode==='password'?'Unlock wallet…':(p.mode==='choice'||p.mode==='unlisted-choice')?'Approve / Cancel…':'Enter message…';
  if(p.key!==lastCliPromptKey&&!cliModalPromise)void showCliDialog();
}
function updateCliPrompt(prompt,working){
  const input=$('answer');if(document.activeElement===input&&input.value)return;
  const numeric=working&&prompt.mode==='choice'&&Array.isArray(prompt.choices)&&prompt.choices.length>0;
  const next=numeric?'number':'password';
  if(input.type!==next){input.value='';input.type=next;}
  if(numeric){
    const arr=prompt.choices;
    input.min=String(Math.min(...arr));input.max=String(Math.max(...arr));input.step='1';input.inputMode='numeric';
    $('answerLabel').textContent='Choose a numeric option ('+arr.join(' / ')+')';
    $('answerHelp').textContent='Only these options are allowed: '+arr.join(', ')+'. Default: '+(prompt.defaultValue??'none');
    input.placeholder='Enter '+arr.join(' or ');
  }else{
    input.removeAttribute('min');input.removeAttribute('max');input.removeAttribute('step');input.inputMode='text';
    $('answerLabel').textContent='Respond to the current local CLI prompt';
    $('answerHelp').textContent='For an encryption password, use a private local terminal where available. Never enter recovery words.';
    input.placeholder='Current CLI response (not logged)';
  }
}
function dappSelectedCircuit(){return contractInterface?.circuits?.find(c=>c.name===$('dappCircuit').value);}
function dappLabel(name,type){
  const s=name.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ');
  const kind=type.kind==='integer'?'integer (exact decimal)':type.kind==='hex'?'hexadecimal bytes':type.kind==='boolean'?'boolean':type.kind==='text'?'text':type.kind==='enum'?'enum':'structured JSON';
  return s+' — '+kind;
}
function buildDappForm(){
  reviewedCall=null;const c=dappSelectedCircuit();const host=$('dappArgs');host.replaceChildren();
  if(!c){$('dappFunctionInfo').textContent='Choose a compiled circuit.';updateDappButtons();return;}
  $('dappFunctionInfo').textContent=c.name+'('+c.args.map(a=>a.name+': '+a.type.label).join(', ')+') · '+(
    c.mode==='call'?'transaction call, requires signing and DUST':c.mode==='pure'?'pure helper, not a signed transaction':'ABI operation kind unknown; transaction call disabled');
  if(!c.args.length){const tip=document.createElement('p');tip.className='small';tip.textContent='This circuit accepts no public arguments.';host.append(tip);}
  for(const [i,arg] of c.args.entries()){
    const box=document.createElement('div');box.className='dapp-arg';
    const id='dappArg'+i;const label=document.createElement('label');label.htmlFor=id;label.textContent=dappLabel(arg.name,arg.type);box.append(label);
    let el;
    if(arg.type.kind==='boolean'){
      el=document.createElement('select');for(const [v,text] of [['','Select true / false'],['true','true'],['false','false']])el.append(new Option(text,v));
    }else if(arg.type.kind==='enum'){
      el=document.createElement('select');el.append(new Option('Choose enum value',''));for(const v of arg.type.choices)el.append(new Option(v,v));
    }else if(arg.type.kind==='json'){
      el=document.createElement('textarea');el.rows=3;el.placeholder='JSON object or array; authorized local adapter required';
    }else{
      el=document.createElement('input');el.type='text';el.autocomplete='off';el.spellcheck=false;
      el.placeholder=arg.type.kind==='integer'?'0':arg.type.kind==='hex'?`0x… (${arg.type.bytes??'variable'} bytes)`:'Text value';
      if(arg.type.kind==='integer')el.inputMode='numeric';
    }
    el.id=id;el.required=true;el.dataset.index=String(i);box.append(el);
    if(arg.type.kind==='integer'&&/(deadline|expires|until|starttime|endtime)/i.test(arg.name)){
      const helper=document.createElement('div');helper.className='date-helper';
      const dt=document.createElement('input');dt.type='datetime-local';dt.setAttribute('aria-label','Convert date/time to Unix seconds');
      const btn=document.createElement('button');btn.type='button';btn.textContent='Use as Unix seconds';
      btn.addEventListener('click',()=>{if(!dt.value){notice('Choose a date and time first.');return;}
        const ms=Date.parse(dt.value);if(!Number.isFinite(ms)){notice('Invalid date/time.');return;}
        el.value=String(Math.floor(ms/1000));reviewedCall=null;updateDappButtons();});
      helper.append(dt,btn);const caption=document.createElement('span');caption.className='small';caption.textContent='Uses this computer’s local time zone; only select if this argument expects Unix seconds.';helper.append(caption);box.append(helper);
    }
    el.addEventListener('input',()=>{reviewedCall=null;updateDappButtons();});host.append(box);
  }
  updateDappButtons();
}
function isGuidedHello(){
  const c=dappSelectedCircuit(),i=contractInterface;
  return !!(i&&c&&c.name==='storeMessage'&&c.mode==='call'&&c.args?.length===1&&c.args[0].type.kind==='text'&&
    !i.witnesses?.length&&i.guidedHello);
}
async function pollHelloReceipt(){
  if(!contractInterface?.name||!isGuidedHello())return;
  try{const r=await api('contract/receipt?name='+encodeURIComponent(contractInterface.name));
    const signature=JSON.stringify([contractInterface.name,r.status,r.transactionId,r.blockHeight]);
    if(signature===lastHelloReceiptSig)return;lastHelloReceiptSig=signature;
    const host=$('dappLiveReceipt');host.replaceChildren();
    const text=document.createElement('span');text.textContent=(r.status||'UNKNOWN')+' · '+(r.note||'');host.append(text);
    if(hex64(r.transactionId))appendExplorerLink(host,'View confirmed transaction on Preview',txUrl(r.transactionId));
  }catch{/* Public status can be temporarily unavailable. */}
}
function updateDappButtons(){
  const c=dappSelectedCircuit();const info=contractInterface;
  if(!$('dappExecute'))return;
  const signed=!!(info&&c&&c.mode==='call'&&info.compiledFresh&&info.contractAddress&&contractSignerReady&&!active);
  const hello=!!(info&&c&&c.name==='storeMessage'&&c.mode==='call'&&info.compiledFresh&&info.contractAddress&&!info.witnesses?.length&&
    info.guidedHello&&c.args?.length===1&&c.args[0].type.kind==='text'&&!active);
  $('dappExecute').disabled=!(signed||hello)||!reviewedCall;
  $('dappExecute').textContent=hello?'Send Hello World message on Preview':contractSignerReady?'Approve and execute on Preview':'Signer integration required';
  $('dappReadState').disabled=active||!info?.contractAddress;
  $('dappGuided').disabled=active||!info?.contractAddress||!info.compiledFresh||!!info.witnesses?.length||!projects.some(p=>p.name===info.name&&p.kind==='template');
  $('dappOpenContract').disabled=!info?.contractAddress;
  $('dappLastAction').disabled=!info?.contractAddress;
  $('dappExport').disabled=!info;
  $('dappOpenFrontend').disabled=!info;
}
async function loadDapp(){
  const name=$('dappProject').value;
  contractInterface=null;reviewedCall=null;lastHelloReceiptSig='';
  $('dappCircuit').replaceChildren(listOption('','Choose compiled circuit'));$('dappArgs').replaceChildren();
  if(!validName(name)){$('dappAddress').textContent='Choose a compiled contract.';updateDappButtons();return;}
  try{
    contractInterface=await api('contract/interface?name='+encodeURIComponent(name));
    const i=contractInterface;
    $('dappAddress').textContent=`${i.name} | ${i.contractAddress?'Preview address: '+i.contractAddress:'Not yet deployed'}
Build: ${i.compiledFresh?'SOURCE MATCHED':'OUTDATED'}
Witness declarations: ${i.witnesses.join(', ')||'none'}`;
    $('dappLedger').textContent='Compiled circuits: '+i.circuits.length+'\n'+(i.ledger.length?i.ledger.map(f=>f.name+': '+f.type).join('\n'):'Public ledger schema not exposed in this compiler metadata; read through SDK.');
    for(const c of i.circuits)$('dappCircuit').append(listOption(c.name,c.name+(c.mode==='pure'?' (pure helper)':c.mode==='call'?' (transaction)':' (unknown mode)')));
    $('dappFunctionInfo').textContent=i.guidedHello?'Hello World: enter a PUBLIC message, review, then approve the original CLI transaction. Never submit a secret.':'Choose a circuit to generate its typed inputs.';
    $('dappReadState').textContent=i.guidedHello?'Read saved public Hello World message':'Read public contract state';
  }catch(e){$('dappAddress').textContent='Public ABI unavailable: '+e.message;}
  updateDappButtons();
}
function dappValues(){
  const c=dappSelectedCircuit();if(!c)throw Error('CHOOSE_CIRCUIT_FIRST');
  return c.args.map((a,i)=>{
    const v=$('dappArg'+i).value;
    if(a.type.kind==='boolean'){
      if(v!=='true'&&v!=='false')throw Error('CHOOSE_BOOLEAN_FOR_'+a.name);return v==='true';
    }
    if(a.type.kind==='enum'){
      if(!a.type.choices.includes(v))throw Error('CHOOSE_ENUM_FOR_'+a.name);return v;
    }
    if(a.type.kind==='integer'){
      if(!/^-?(?:0|[1-9]\d{0,76})$/.test(v)||(!a.type.signed&&v.startsWith('-')))throw Error('INVALID_INTEGER_FOR_'+a.name);return v;
    }
    if(a.type.kind==='hex'){
      const h=v.replace(/^0x/i,'');if(!/^(?:[a-f0-9]{2})+$/i.test(h)||h.length>8192||(a.type.bytes&&h.length!==a.type.bytes*2))throw Error('INVALID_HEX_BYTES_FOR_'+a.name);return '0x'+h.toLowerCase();
    }
    if(a.type.kind==='json'){
      try{if(v.length>8192)throw Error('TOO_LONG');return JSON.parse(v);}catch{throw Error('INVALID_JSON_FOR_'+a.name);}
    }
    if(v.length>1024)throw Error('TEXT_INPUT_TOO_LONG');return v;
  });
}
async function reviewDapp(event){
  event.preventDefault();reviewedCall=null;
  try{
    if(!contractInterface?.contractAddress)throw Error('DEPLOY_CONTRACT_BEFORE_CALLING');
    if(!contractInterface.compiledFresh)throw Error('COMPILE_CURRENT_SOURCE_BEFORE_CALL');
    const circuit=dappSelectedCircuit();if(circuit?.mode!=='call')throw Error('NOT_AN_ONCHAIN_CALL');
    const args=dappValues();reviewedCall={name:contractInterface.name,circuit:circuit.name,args,contractAddress:contractInterface.contractAddress};
    $('dappReviewOutput').textContent=`Network: PREVIEW
Contract: ${reviewedCall.contractAddress}
Circuit: ${circuit.name}
Compiled argument types: ${circuit.args.map(a=>a.name+': '+a.type.label).join(', ')||'none'}
Argument preview: ${JSON.stringify(args)}
Signature: Not yet created. No transaction submitted.
${isGuidedHello()?"Submit will use the original Hello World CLI with this exact public message, followed by its separate approval.":"A reviewed local SDK signer is required for automatic typed calls."}
This ABI schema is not a contract security audit.`;
  }catch(e){$('dappReviewOutput').textContent='Review blocked: '+e.message;}
  updateDappButtons();
}
async function doDappAction(action){
  if(!contractInterface)return;
  try{
    if(action==='signed-call'||action==='guided-message'){
      const r=reviewedCall;if(!r||(action==='signed-call'&&!contractSignerReady))throw Error('REVIEWED_CONTRACT_CALL_REQUIRED');
      const confirm=`CALL ${r.name}.${r.circuit} ON PREVIEW`;
      if(!(await confirmAction('Submit '+r.name+'.'+r.circuit+' with reviewed typed arguments?\n\nA second PRIVATE LOCAL approval is required. Preview DUST fees may be charged. Do not retry uncertain transactions.')))return;
      const out=await api('contract/action',{method:'POST',data:{action,name:r.name,circuit:r.circuit,args:r.args,contractAddress:r.contractAddress,confirm}});
      notice(out.note);reviewedCall=null;
    }else{
      const out=await api('contract/action',{method:'POST',data:{action,name:contractInterface.name}});
      notice(out.note||'Read-only local toolkit operation started. See fixed execution log.');
    }
    await refresh();updateDappButtons();
  }catch(e){notice('Contract action blocked: '+e.message);}
}
async function dappLastAction(){
  try{const a=await api('contract/public-action?name='+encodeURIComponent(contractInterface?.name||''));
    const box=$('dappReviewOutput');box.replaceChildren();
    const txt=document.createElement('span');txt.textContent=a.found?`Latest action: ${a.entryPoint||'contract action'} | block ${a.blockHeight??'unknown'}
`:'No public action found. '+(a.note||'');box.append(txt);
    if(hex64(a.transactionId))appendExplorerLink(box,'View public transaction on Preview',txUrl(a.transactionId));
  }catch(e){$('dappReviewOutput').textContent='Public indexer unavailable: '+e.message;}
}
function exportDapp(){
  if(!contractInterface)return;
  // PUBLIC ABI metadata only; no private witness values, source or signing keys.
  const {name,network,contractAddress,compiler,runtime,circuits,ledger,sourceSha256}=contractInterface;
  const contents=JSON.stringify({schema:'coxy-studio-dapp-interface-v1',name,network,contractAddress,compiler,runtime,sourceSha256,circuits,ledger},null,2);
  const blob=new Blob([contents],{type:'application/json'});const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name+'-public-dapp-interface.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
  notice('Exported a PUBLIC typed ABI manifest. No signer, witnesses or private state are included.');
}
function updateDockSpace(){
  const dock=$('operationPanel');
  if(!dock)return;
  document.documentElement.style.setProperty('--operator-dock-height',Math.ceil(dock.getBoundingClientRect().height+22)+'px');
}
function initDock(){
  const dock=$('operationPanel');
  const toggle=$('dockToggle');
  toggle.addEventListener('click',()=>{
    const compact=dock.classList.toggle('compact');
    toggle.textContent=compact?'Expand log':'Compact view';
    toggle.setAttribute('aria-expanded',String(!compact));
    updateDockSpace();
  });
  $('followLogs').addEventListener('change',()=>{
    if($('followLogs').checked)$('console').scrollTop=$('console').scrollHeight;
  });
  if('ResizeObserver' in window)new ResizeObserver(updateDockSpace).observe(dock);
  window.addEventListener('resize',updateDockSpace);
  updateDockSpace();
}
$('pairForm').addEventListener('submit',async event=>{
  event.preventDefault();try{
    const s=await api('pair',{method:'POST',data:{code:$('code').value},csrfRequired:false});
    $('code').value='';csrf=s.csrf;authenticated=true;$('pair').hidden=true;$('studio').hidden=false;updateDockSpace();await refresh();initSingleActivePanel();initWallet({api,openIssuer:()=>showPlaygroundTool('issuer'),notice});await refreshDonors();
  }catch(e){$('pairMessage').textContent=e.message;$('code').value='';}
});
$('creationMode').addEventListener('change',showCreationMode);
$('createProject').addEventListener('click',createProject);
$('refresh').addEventListener('click',refresh);
$('openProject').addEventListener('click',()=>loadProject($('projectChoice').value));
$('projectChoice').addEventListener('change',()=>{if($('projectChoice').value)loadProject($('projectChoice').value,false);});
$('sourceEditor').addEventListener('input',updateEditor);
$('saveProject').addEventListener('click',saveProject);
$('loadProject').addEventListener('click',()=>loadProject(latest?.name));
$('compileProject').addEventListener('click',compileProject);
$('openArtifacts').addEventListener('click',async()=>{
  if(!latest?.compiled)return;
  try{const out=await api('contract/action',{method:'POST',data:{action:'artifacts',name:latest.name}});notice(out.note);await refresh();}
  catch(e){notice('Cannot open artifacts: '+e.message);}
});
$('dappProject').addEventListener('change',loadDapp);
$('dappCircuit').addEventListener('change',buildDappForm);
$('dappForm').addEventListener('submit',reviewDapp);
$('dappExecute').addEventListener('click',()=>doDappAction(isGuidedHello()?'guided-message':'signed-call'));
$('dappGuided').addEventListener('click',()=>doDappAction('guided-call'));
$('dappReadState').addEventListener('click',()=>doDappAction('state'));
$('dappOpenContract').addEventListener('click',()=>{if(hex64(contractInterface?.contractAddress))window.open(contractUrl(contractInterface.contractAddress),'_blank','noopener,noreferrer');});
$('dappLastAction').addEventListener('click',dappLastAction);
$('dappPending').addEventListener('click',async()=>{
  if(!contractInterface)return;
  try{
    const p=await api('contract/pending?name='+encodeURIComponent(contractInterface.name));
    if(!p.pending){$('dappReviewOutput').textContent='No unresolved signed call guard for this contract.';$('dappReconcile').disabled=true;return;}
    $('dappReviewOutput').textContent=`Pending call: ${p.circuit}
Status: ${p.status}
Transaction: ${p.transactionId||'not recorded'}
${p.note}`;
    $('dappReconcile').disabled=!p.transactionId;
    $('dappReconcile').dataset.tx=p.transactionId||'';
  }catch(e){$('dappReviewOutput').textContent=e.message;}
});
$('dappReconcile').addEventListener('click',async()=>{
  const id=$('dappReconcile').dataset.tx,name=contractInterface?.name;
  if(!id||!name||!(await confirmAction('Independently verify transaction '+id+' and its exact contract action with Preview before archiving the pending guard? This does not retry or sign.')))return;
  try{const x=await api('contract/reconcile',{method:'POST',data:{name,transactionId:id,confirm:`RECONCILE ${name} PREVIEW`}});
    $('dappReviewOutput').textContent=x.status+'\n'+x.note;$('dappReconcile').disabled=true;}
  catch(e){$('dappReviewOutput').textContent='Reconciliation BLOCKED; guard retained: '+e.message;}
});
$('dappExport').addEventListener('click',exportDapp);
$('dappOpenFrontend').addEventListener('click',()=>{if(contractInterface?.name)window.open('/dapp?name='+encodeURIComponent(contractInterface.name),'_blank','noopener,noreferrer');});
$('contract').addEventListener('change',()=>{deployInfo();if(issuerProject(selectedProject()))void readFundingAddresses();});
$('copyAbi').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('abiDiagnostics').textContent);notice('Public compiler compatibility report copied. It contains no keys or witness values.');}catch{notice('Clipboard unavailable. Select and copy the read-only compatibility text manually.');}});
$('deploy').addEventListener('click',()=>start('deploy'));
$('mint').addEventListener('click',()=>start('mint'));
$('issuerTransferForm').addEventListener('submit',issuerSend);
$('issuerReadContract').addEventListener('click',()=>issuerCheck('contract'));
$('issuerReadWallet').addEventListener('click',()=>issuerCheck('wallet'));
$('issuerReadMint').addEventListener('click',issuerLatest);
$('issuerVerifyLatest').addEventListener('click',issuerLatest);
$('issuerVerifyTx').addEventListener('click',issuerVerifyReceipt);
$('inputForm').addEventListener('submit',async event=>{event.preventDefault();const v=$('answer').value;$('answer').value='';await response(v);});
$('cancelAtPrompt').addEventListener('click',()=>response('0'));
$('openCliPrompt').addEventListener('click',()=>void showCliDialog(true));
$('checkIssuerAction').addEventListener('click',checkLatestIssuerAction);
$('prepareIssuer').addEventListener('click',()=>issuerAction('prepare'));
$('initIssuerWallet').addEventListener('click',()=>issuerAction('wallet-init'));
$('recoverIssuerWallet').addEventListener('click',()=>issuerAction('wallet-recovery'));
$('readFundingAddresses').addEventListener('click',readFundingAddresses);
$('copyNightAddress').addEventListener('click',()=>copyPublicFundingAddress('night'));
$('copyDustAddress').addEventListener('click',()=>copyPublicFundingAddress('dust'));
$('copyDustRequest').addEventListener('click',async()=>{
  const receiver=$('fundDustAddress').value.trim();
  if(!DUST_PREFIX.test(receiver)){notice('Enter a valid-looking PUBLIC Preview DUST receiver address. No request was created.');return;}
  const selected=selectedProject();
  const request={schema:'coxy-public-dust-designation-request-1',network:'preview',purpose:'register-or-redesignate-NIGHT-for-recipient-DUST',recipientDustAddress:receiver,project:selected?.name||'issuer-project'};
  try{await navigator.clipboard.writeText(JSON.stringify(request,null,2));notice('PUBLIC DUST generation request copied. The donor wallet must independently validate and approve its own registration/redesignation. This does NOT transfer DUST or submit a transaction.');}
  catch{notice('Clipboard unavailable. Copy the public receiver address and use the official wallet SDK designation procedure.');}
});
$('checkFundingReceipt').addEventListener('click',checkFundingReceipt);
$('checkIssuerWallet').addEventListener('click',()=>issuerAction('readiness'));
$('registerIssuerDust').addEventListener('click',()=>issuerAction('register-dust'));
$('fundingSource').addEventListener('change',showDonor);
$('linkDonorWallet').addEventListener('click',importDonor);
$('checkDonorWallet').addEventListener('click',checkDonor);
$('donorSendNight').addEventListener('click',()=>donorFunding('send-night'));
$('donorDesignateDust').addEventListener('click',()=>donorFunding('designate-dust'));
$('unpair').addEventListener('click',async()=>{
  try{await api('unpair',{method:'POST'});}catch{}
  csrf='';authenticated=false;location.reload();
});
function initSingleActivePanel(){
  // v22: the Compact source editor stays open in the middle pane;
  // only ONE of the Create/Compile/Deploy/dApp/Issuer tools appears on the right.
  initPlayground({api,openProject:loadProject,saveProject,compileProject,refresh,notice});
  showPlaygroundTool('create');
  syncPlayground({projects,selectedName:latest?.name||'',dirty:false,active,stage,consoleText:lastOutput});
}
async function init(){
  showCreationMode();initDock();
  try{const s=await api('session',{csrfRequired:false});if(s.authenticated){csrf=s.csrf;authenticated=true;$('pair').hidden=true;$('studio').hidden=false;updateDockSpace();await refresh();initSingleActivePanel();initWallet({api,openIssuer:()=>showPlaygroundTool('issuer'),notice});await refreshDonors();}}catch{}
  setInterval(()=>{if(authenticated)void refresh();},2000);
  setInterval(()=>{if(authenticated)void refreshDonors();},12000);
}
void init();
