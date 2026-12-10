import {confirmAction} from './dialogs.mjs';
/* Generated local dApp frontend from compiler/contract-info.json; no wallet material is sent to cPanel. */
const $=s=>document.getElementById(s);
const name=new URLSearchParams(location.search).get('name')||'';
const valid=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
let csrf='',info=null,circuit=null,review=null,signerReady=false;
const preview='https://preview.midnightexplorer.com';
function msg(s){$('receipt').textContent=s;}
async function api(endpoint,{method='GET',body}={}){
  const headers={'accept':'application/json'};
  if(body!==undefined)headers['content-type']='application/json';if(csrf)headers['x-coxy-csrf']=csrf;
  const r=await fetch('/api/'+endpoint,{method,credentials:'same-origin',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  const data=await r.json();if(!r.ok)throw Error(data.error||'LOCAL_OPERATOR_UNAVAILABLE');return data;
}
function field(arg,index){
  const host=document.createElement('div');host.className='dapp-arg';
  const label=document.createElement('label');label.htmlFor='arg'+index;
  label.textContent=arg.name+' — '+arg.type.label+(arg.type.kind==='hex'&&arg.type.bytes?' ('+arg.type.bytes+' bytes)':'');host.append(label);
  let input;const kind=arg.type.kind;
  if(kind==='boolean'||kind==='enum'){
    input=document.createElement('select');const values=kind==='boolean'?['true','false']:arg.type.choices;
    input.append(new Option('Choose a value',''));for(const v of values)input.append(new Option(v,v));
  }else if(kind==='json'){
    input=document.createElement('textarea');input.rows=3;input.placeholder='JSON object or array; typed signer adapter required';
  }else{
    input=document.createElement('input');input.type='text';input.autocomplete='off';input.spellcheck=false;
    input.placeholder=kind==='integer'?'Exact decimal integer':kind==='hex'?'Hexadecimal bytes, optionally 0x-prefixed':'Value';
    if(kind==='integer')input.inputMode='numeric';
  }
  input.id='arg'+index;input.required=true;input.addEventListener('input',()=>{review=null;buttons();});host.append(input);
  if(kind==='integer'&&/(deadline|expires|starttime|endtime)/i.test(arg.name)){
    const dt=document.createElement('input');dt.type='datetime-local';dt.setAttribute('aria-label','Date/time to Unix seconds');
    const convert=document.createElement('button');convert.type='button';convert.textContent='Convert local date to Unix seconds';
    convert.addEventListener('click',()=>{const ms=Date.parse(dt.value);if(!Number.isFinite(ms)){msg('Select a valid date first.');return;}input.value=String(Math.floor(ms/1000));review=null;buttons();});
    const desc=document.createElement('p');desc.className='small';desc.textContent='Only use this if the contract expects a Unix-second timestamp.';
    host.append(dt,convert,desc);
  }
  return host;
}
function values(){
  if(!circuit)throw Error('SELECT_CIRCUIT');
  return circuit.args.map((a,i)=>{
    const raw=$('arg'+i).value,k=a.type.kind;
    if(k==='integer'){
      if(!/^-?(?:0|[1-9]\d{0,76})$/.test(raw)||(!a.type.signed&&raw.startsWith('-')))throw Error('INVALID_INTEGER_FOR_'+a.name);
      return raw;
    }
    if(k==='boolean'){
      if(raw!=='true'&&raw!=='false')throw Error('SELECT_BOOLEAN_FOR_'+a.name);return raw==='true';
    }
    if(k==='enum'){
      if(!a.type.choices.includes(raw))throw Error('INVALID_ENUM_FOR_'+a.name);return raw;
    }
    if(k==='hex'){
      const h=raw.replace(/^0x/i,'');if(!/^(?:[0-9a-f]{2})+$/i.test(h)||h.length>8192||(a.type.bytes&&h.length!==a.type.bytes*2))throw Error('INVALID_HEX_FOR_'+a.name);return '0x'+h.toLowerCase();
    }
    if(k==='json'){
      if(raw.length>8192)throw Error('JSON_TOO_LONG');try{return JSON.parse(raw);}catch{throw Error('INVALID_JSON_FOR_'+a.name);}
    }
    if(raw.length>1024)throw Error('TEXT_TOO_LONG');return raw;
  });
}
function buttons(){
  const hello=!!(info?.guidedHello&&circuit?.name==='storeMessage'&&circuit?.mode==='call');
  $('execute').disabled=!(info?.contractAddress&&info?.compiledFresh&&circuit?.mode==='call'&&(signerReady||hello)&&review);
  $('execute').textContent=hello?'Send Hello World message on Preview':signerReady?'Sign & submit on Preview':'Local signer adapter required';
  $('readState').disabled=!info?.contractAddress;
  $('lastAction').disabled=!info?.contractAddress;
  $('guided').disabled=!(info?.contractAddress&&info?.compiledFresh&&!info.witnesses?.length&&info.kind==='template');
}
$('circuit').addEventListener('change',()=>{
  circuit=info?.circuits?.find(c=>c.name===$('circuit').value);review=null;$('args').replaceChildren();
  $('signature').textContent=circuit?`${circuit.name}(${circuit.args.map(a=>a.name+': '+a.type.label).join(', ')}) — ${circuit.mode==='call'?'signed transaction':circuit.mode==='pure'?'pure helper':'unsupported interface'}`:'';
  if(circuit){for(const [i,a] of circuit.args.entries())$('args').append(field(a,i));}
  buttons();
});
$('argumentsForm').addEventListener('submit',event=>{
  event.preventDefault();review=null;
  try{
    if(!info?.contractAddress||!info?.compiledFresh||circuit?.mode!=='call')throw Error('DEPLOY_AND_COMPILE_A_PROVABLE_CONTRACT_FIRST');
    const args=values();review={name:info.name,circuit:circuit.name,args,contractAddress:info.contractAddress};
    msg(`Review ${info.name}.${circuit.name}\nPreview contract: ${info.contractAddress}\nInputs: ${JSON.stringify(args)}\nStatus: NOT_SIGNED / NOT_SUBMITTED`);
  }catch(e){msg('Review blocked: '+e.message);}buttons();
});
$('execute').addEventListener('click',async()=>{
  if(!review||!(await confirmAction(`Create a REAL Preview ${review.name}.${review.circuit} call? Fees may apply. The trusted local operator requires another explicit YES approval.`)))return;
  try{const r=await api('contract/action',{method:'POST',body:{action:info.guidedHello&&review.circuit==='storeMessage'?'guided-message':'signed-call',...review,confirm:`CALL ${review.name}.${review.circuit} ON PREVIEW`}});
    msg(r.note+'\nFollow the persistent log on the Studio tab. Never repeat an uncertain call.');review=null;buttons();}
  catch(e){msg('Call not started: '+e.message);}
});
$('guided').addEventListener('click',async()=>{
  try{const r=await api('contract/action',{method:'POST',body:{action:'guided-call',name:info.name}});msg(r.note+'\nFollow prompts on original Studio log.');}
  catch(e){msg(e.message);}
});
$('readState').addEventListener('click',async()=>{
  try{const r=await api('contract/action',{method:'POST',body:{action:'state',name:info.name}});msg(r.note+'\nSee Studio execution log.');}
  catch(e){msg('Read unavailable: '+e.message);}
});
$('lastAction').addEventListener('click',async()=>{
  try{const a=await api('contract/public-action?name='+encodeURIComponent(info.name));const box=$('publicAction');box.replaceChildren();
    const desc=document.createElement('span');desc.textContent=a.found?`${a.entryPoint||'Action'} · block ${a.blockHeight||'unknown'}`:'No action found';box.append(desc);
    if(/^[0-9a-f]{64}$/i.test(a.transactionId||'')){const link=document.createElement('a');link.href=preview+'/transactions/0x'+a.transactionId;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' View transaction on Preview';box.append(' ',link);}
  }catch(e){$('publicAction').textContent='Indexer unavailable: '+e.message;}
});
$('pending').addEventListener('click',async()=>{
  if(!info)return;
  try{const p=await api('contract/pending?name='+encodeURIComponent(info.name));
    if(!p.pending){msg('No pending contract-call guard.');$('reconcile').disabled=true;return;}
    msg('Pending '+p.circuit+'\n'+p.status+'\nTransaction: '+(p.transactionId||'none')+'\n'+p.note);
    $('reconcile').disabled=!p.transactionId;$('reconcile').dataset.tx=p.transactionId||'';
  }catch(e){msg('Pending status unavailable: '+e.message);}
});
$('reconcile').addEventListener('click',async()=>{
  const id=$('reconcile').dataset.tx;
  if(!id||!info||!(await confirmAction('Check exact call transaction status with Preview and archive its guard ONLY if independently confirmed SUCCESS?')))return;
  try{const r=await api('contract/reconcile',{method:'POST',body:{name:info.name,transactionId:id,confirm:`RECONCILE ${info.name} PREVIEW`}});
    msg(r.status+'\n'+r.note);$('reconcile').disabled=true;}
  catch(e){msg('Pending guard retained: '+e.message);}
});
async function init(){
  if(!valid.test(name)){msg('INVALID_LOCAL_CONTRACT_NAME');return;}
  try{
    const session=await api('session');if(!session.authenticated){$('sessionNote').textContent='Not paired. Open Developer Studio and pair first.';return;}
    csrf=session.csrf;
    const summary=await api('summary');signerReady=!!summary.contractCallSignerReady;
    info=await api('contract/interface?name='+encodeURIComponent(name));
    info.kind=summary.projects?.find(p=>p.name===name)?.kind;
    $('title').textContent=name+' · local dApp';$('sessionNote').textContent='Paired with local Studio. No secrets loaded by this frontend.';
    $('contractInfo').textContent=info.contractAddress?'Contract on Preview: '+info.contractAddress+'\nCompiled source: '+(info.compiledFresh?'MATCHED':'STALE'):'No deployed contract found; deploy before interaction.';
    if(info.contractAddress)$('contractLink').href=preview+'/contracts/0x'+info.contractAddress;
    for(const c of info.circuits)$('circuit').append(new Option(c.name+' ('+c.mode+')',c.name));
    buttons();
  }catch(e){$('sessionNote').textContent='Local ABI unavailable: '+e.message;}
}
void init();
