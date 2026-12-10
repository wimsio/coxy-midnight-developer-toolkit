/** Public ABI interpreter for a LOCAL, paired Midnight Preview dApp tester.
 * Never imports generated JS, reads vaults, or accepts witness/recovery data.
 */
import {existsSync, lstatSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {NAME} from './workspace.mjs';
const HEX=/^(?:0x)?[a-f0-9]{64}$/i;
const SAFE_CIRCUIT=/^[A-Za-z_][A-Za-z_0-9]{0,99}$/;
const bytes=path=>existsSync(path)&&lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink();
const readJson=p=>{if(!bytes(p))return null;try{return JSON.parse(readFileSync(p,'utf8'));}catch{return null;}};
const safeHash=x=>typeof x==='string'&&HEX.test(x)?x.replace(/^0x/,'').toLowerCase():null;
export function normalizeType(type){
  const t=typeof type==='string'?{'type-name':type}:type&&typeof type==='object'?type:{};
  const raw=String(t['type-name']??t.typeName??t.name??t.kind??t.type??'unknown');
  const kind=raw.replace(/[^A-Za-z0-9]/g,'').toLowerCase();
  const length=Number(t.length??t.size??t['byte-length']);
  const max=Number.isSafeInteger(length)&&length>0&&length<=4096?length:null;
  if(['uint','uint8','uint16','uint32','uint64','uint128','uint256','int','integer','field','bigint','uint1280'].includes(kind))return {kind:'integer',label:raw,signed:['int','integer'].includes(kind)};
  if(['boolean','bool'].includes(kind))return {kind:'boolean',label:raw};
  if(kind==='bytes'||kind==='bytearray'||kind==='bytes32'||kind==='bytevector')return {kind:'hex',label:raw,bytes:max??(kind==='bytes32'?32:null)};
  if(['opaque','string','text'].includes(kind))return {kind:'text',label:raw};
  const values=t.variants??t.values??t.members;
  if((kind==='enum'||kind==='enumeration')&&Array.isArray(values)&&values.length>0&&values.length<100){
    const choices=values.map(v=>typeof v==='string'?v:v?.name).filter(v=>typeof v==='string'&&/^[A-Za-z][\w-]{0,60}$/.test(v));
    if(choices.length===values.length)return {kind:'enum',label:raw,choices};
  }
  return {kind:'json',label:raw,description:'Complex Compact type. Typed provider adapter required.'};
}
export function inspectContract(workspace,name){
  if(typeof name!=='string'||!NAME.test(name))throw Error('INVALID_CONTRACT_NAME');
  const summary=workspace.summary(name);
  if(!summary.compiled)throw Error('CONTRACT_NOT_COMPILED');
  const root=workspace.paths(name).build;
  const info=readJson(join(root,'compiler/contract-info.json'));
  if(!info||!Array.isArray(info.circuits))throw Error('COMPILED_CIRCUIT_METADATA_MISSING');
  const all=info.circuits.slice(0,100).filter(c=>SAFE_CIRCUIT.test(c?.name||''));
  const circuits=all.map(c=>({
    name:c.name,pure:c.pure===true,proof:c.proof===true,
    args:(Array.isArray(c.arguments)?c.arguments:[]).slice(0,32).map((a,i)=>({
      name:SAFE_CIRCUIT.test(a?.name||'')?a.name:`arg${i+1}`,
      type:normalizeType(a?.type??a?.['argument type']),
    })),
    // Pure helper circuits cannot submit a call transaction.
    mode:c.proof===true?'call':c.pure===true?'pure':'unknown',
  }));
  const fields=Array.isArray(info.ledger)?info.ledger: Array.isArray(info['ledger-state'])?info['ledger-state']:[];
  const ledger=fields.slice(0,100).map(f=>({name:String(f?.name||'').slice(0,80),type:String(f?.storage??f?.type??'public ledger field').slice(0,100)}));
  const source=workspace.read(name).source;
  // The ONLY automatically bridged input path is the original public Hello World
  // classroom template. Its source and compiled ABI must BOTH match the public
  // ledger message setter; never infer a private signer from circuit names alone.
  const supportsHello=summary.kind==='template'&&['hello','original-toolkit'].includes(summary.template)&&
    summary.compiledFresh&&summary.witnessNames.length===0&&
    /^\s*export\s+ledger\s+message\s*:\s*Opaque\s*<\s*"string"\s*>\s*;/m.test(source)&&
    /export\s+circuit\s+storeMessage\s*\(\s*newMessage\s*:\s*Opaque\s*<\s*"string"\s*>\s*\)/m.test(source)&&
    /message\s*=\s*disclose\s*\(\s*newMessage\s*\)\s*;/m.test(source)&&
    circuits.filter(c=>c.mode==='call').length===1&&
    circuits.some(c=>c.name==='storeMessage'&&c.mode==='call'&&c.args.length===1&&c.args[0].type.kind==='text');
  const deployed=readJson(join(workspace.app,'student-deployments',name+'.preview.json'));
  const isolated=readJson(join(workspace.app,'.coxy-studio-isolated-issuers',name,'issuer-public.json'));
  const original=readJson(join(workspace.app,'issuer-public.json'));
  const candidate=isolated??(original?.artifactName===name?original:null)??deployed;
  const address=safeHash(candidate?.contractAddress??candidate?.address??candidate?.contract?.address??candidate?.contractId);
  return {name,network:'preview',contractAddress:address,
    compiledFresh:summary.compiledFresh,locked:summary.lock||null,guidedHello:Boolean(supportsHello),
    sourceSha256:summary.sourceSha256,compiler:info['compiler-version']||null,
    runtime:info['runtime-version']||null,
    witnesses:(Array.isArray(info.witnesses)?info.witnesses:[]).slice(0,60).map(w=>String(w?.name||'')),
    circuits,ledger,
    note:'Fields are generated from public compiler ABI. A displayed form does not execute a call without a compatible original toolkit call or reviewed signer adapter.'};
}
export function validateArgs(schema,circuitName,input){
  if(!schema?.compiledFresh)throw Error('CONTRACT_BUILD_STALE_NO_CALL');
  if(!schema.contractAddress)throw Error('CONTRACT_NOT_DEPLOYED_NO_CALL');
  const circuit=schema.circuits.find(c=>c.name===circuitName);
  if(!circuit)throw Error('CIRCUIT_NOT_IN_COMPILED_ABI');
  if(circuit.mode!=='call')throw Error('NOT_AN_ONCHAIN_CIRCUIT');
  if(!Array.isArray(input)||input.length!==circuit.args.length)throw Error('CIRCUIT_ARGUMENT_COUNT_MISMATCH');
  const converted=circuit.args.map((arg,index)=>{
    if(/(?:password|passphrase|privatekey|signingkey|mnemonic|seedphrase|recoveryphrase)/i.test(arg.name))
      throw Error('SENSITIVE_ARG_REQUIRES_PRIVATE_WITNESS_PROVIDER_'+arg.name);
    const v=input[index],t=arg.type;
    if(t.kind==='integer'){
      const s=String(v??'');if(!/^-?(?:0|[1-9][0-9]{0,76})$/.test(s)||(s.startsWith('-')&&!t.signed))throw Error('INVALID_INTEGER_FOR_'+arg.name);
      return s;
    }
    if(t.kind==='boolean'){
      if(v!==true&&v!==false)throw Error('INVALID_BOOLEAN_FOR_'+arg.name);return v;
    }
    if(t.kind==='hex'){
      const s=String(v??'').replace(/^0x/i,'');
      if(s.length>8192||!/^([0-9a-f]{2})+$/i.test(s)||(t.bytes!==null&&s.length!==2*t.bytes))throw Error('INVALID_BYTES_FOR_'+arg.name);
      return '0x'+s.toLowerCase();
    }
    if(t.kind==='text'){
      if(typeof v!=='string'||v.length>1024||/[\u0000-\u0008]/.test(v))throw Error('INVALID_TEXT_FOR_'+arg.name);return v;
    }
    if(t.kind==='enum'){
      if(!t.choices.includes(v))throw Error('INVALID_ENUM_FOR_'+arg.name);return v;
    }
    if(t.kind==='json'){
      // The reviewed local adapter, NOT Studio, must serialize complex Compact data.
      const text=JSON.stringify(v);
      if(!text||text.length>8192||text.includes('\"__proto__\"')||text.includes('\"constructor\"'))throw Error('COMPLEX_ARGUMENT_INVALID_'+arg.name);
      return v;
    }
    throw Error('COMPLEX_ARGUMENT_REQUIRES_TYPED_ADAPTER_'+arg.name);
  });
  return {circuit,arguments:converted};
}
export function previewLinks(text){
  const value=String(text||'');
  const contracts=[...value.matchAll(/(?:contract\s*(?:address|id)|deployed\s+contract)\s*[:=]\s*(0x)?([a-f0-9]{64})\b/ig)]
    .map(m=>m[2].toLowerCase());
  const txs=[...value.matchAll(/(?:transaction\s*(?:hash|id)|tx\s*(?:hash|id)|transaction)\s*[:=]\s*(0x)?([a-f0-9]{64})\b/ig)]
    .map(m=>m[2].toLowerCase());
  return {contracts:[...new Set(contracts)].slice(-8),transactions:[...new Set(txs)].slice(-8)};
}
