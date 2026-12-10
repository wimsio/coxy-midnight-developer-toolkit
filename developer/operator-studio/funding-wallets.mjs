/**
 * Local-only references to existing encrypted Coxy issuer wallets.
 * NEVER reads/copies/writes wallet.enc.json, keys, passwords or private state.
 * A reference is session-only: close Studio to discard imported wallets.
 */
import {existsSync, lstatSync, realpathSync} from 'node:fs';
import {join,resolve,sep,dirname,relative,isAbsolute} from 'node:path';
import {randomBytes} from 'node:crypto';
import {readPublicFundingSnapshot,validateFundingAddress} from './funding-view.mjs';

const LABEL=/^[\w][\w .-]{0,49}$/;
const BUILD=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
export const FUNDING_ACTIONS=new Set(['send-night','designate-dust']);
const isWithin=(base,path)=>{const rel=relative(base,path);return rel===''||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel));};
function noLinkedPathSymlinks(path){
  let p=resolve(path);
  while(true){
    if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw new Error('SYMLINK_WALLET_PATH_NOT_ALLOWED');
    const next=dirname(p);if(next===p)break;p=next;
  }
}
export function parseNightToStar(text){
  const s=String(text||'');
  if(!/^(?:0|[1-9][0-9]{0,7})(?:\.[0-9]{1,6})?$/.test(s))throw new Error('NIGHT_AMOUNT_INVALID_UP_TO_6_DECIMALS');
  const [whole,fraction='']=s.split('.');
  const units=BigInt(whole)*1_000_000n+BigInt(fraction.padEnd(6,'0'));
  if(units===0n||units>100_000_000_000_000n)throw new Error('NIGHT_AMOUNT_OUT_OF_RANGE');
  return units.toString();
}
export function validateFundingAction({phase,recipient,amountNight}){
  if(!FUNDING_ACTIONS.has(phase))throw new Error('UNSUPPORTED_FUNDING_OPERATION');
  if(!validateFundingAddress(recipient,phase==='send-night'?'night':'dust'))throw new Error('INVALID_PREVIEW_FUNDING_RECEIVER');
  return {phase,recipient,amountStar:phase==='send-night'?parseNightToStar(amountNight):null};
}
export class FundingWalletRegistry{
  constructor({home,app,defaultVault,cmtVault,issuerProfiles}){
    this.home=resolve(home);this.app=resolve(app);this.issuerProfiles=issuerProfiles;
    this.base=resolve(join(this.home,'.local/share/coxy-midnight-issuer'));
    this.wallets=new Map();
    for(const [id,label,folder,build] of [
      ['preview','Existing Preview issuer wallet',defaultVault,'coxy-test'],
      ['cmt','Existing CMT issuer wallet',cmtVault,'coxy-preview-shielded-test-ledger9-v2'],
    ])this._add(id,label,folder,build,false);
  }
  _check(folder,requireExists=true){
    const path=resolve(folder);
    if(!isWithin(this.base,path))throw new Error('FUNDING_VAULT_MUST_BE_INSIDE_PRIVATE_COXY_ROOT');
    noLinkedPathSymlinks(path);
    if(requireExists){
      const f=join(path,'wallet.enc.json');
      if(!existsSync(f))throw new Error('ENCRYPTED_WALLET_FILE_NOT_FOUND');
      const d=lstatSync(path),st=lstatSync(f);
      if(!d.isDirectory()||!st.isFile()||st.isSymbolicLink()||st.size<1||st.size>2_000_000)
        throw new Error('ENCRYPTED_WALLET_FILE_UNSAFE');
      if(process.getuid&&((d.uid!==process.getuid())||(st.uid!==process.getuid())))
        throw new Error('ENCRYPTED_WALLET_OWNER_MISMATCH');
      if((d.mode&0o002)||(st.mode&0o002))throw new Error('WORLD_WRITABLE_WALLET_DENIED');
    }
    return path;
  }
  _add(id,label,folder,build,strict=true){
    const resolved=this._check(folder,strict);
    if(!BUILD.test(build))throw new Error('INVALID_FUNDING_BUILD');
    this.wallets.set(id,{id,label,folder:resolved,build});
    return this.public(id);
  }
  import({label,folder,build='coxy-test'}){
    if(!LABEL.test(String(label||'')))throw new Error('INVALID_WALLET_LABEL');
    if(!BUILD.test(String(build||'')))throw new Error('INVALID_FUNDING_BUILD');
    const canonical=this._check(folder);
    const exists=[...this.wallets.values()].find(w=>w.folder===canonical);
    if(exists)return this.public(exists.id);
    return this._add('linked-'+randomBytes(7).toString('hex'),label,canonical,build,true);
  }
  get(id){
    if(String(id||'').startsWith('project:')){
      const name=String(id).slice(8),profile=this.issuerProfiles.status(name);
      if(!profile.compatible||!profile.prepared||!profile.walletReadyForCheck)
        throw new Error('PREPARED_PROJECT_WALLET_REQUIRED');
      const folder=this._check(profile.vaultFolder);
      return {id:`project:${name}`,label:`${name} · isolated issuer`,folder,build:name,app:profile.folder};
    }
    const wallet=this.wallets.get(String(id||''));
    if(!wallet)throw new Error('FUNDING_WALLET_NOT_IMPORTED');
    this._check(wallet.folder);
    return {...wallet,app:this.app};
  }
  public(id){
    const w=this.wallets.get(id);if(!w)throw new Error('FUNDING_WALLET_NOT_IMPORTED');
    let available=false;
    try{this._check(w.folder,true);available=true;}catch{}
    const addresses=available?readPublicFundingSnapshot(w.folder):{nightAddress:null,dustAddress:null,snapshotAvailable:false};
    return {id:w.id,label:w.label,build:w.build,vaultDirectory:w.folder,walletPresent:available,
      network:'preview',nightAddress:addresses.nightAddress,dustAddress:addresses.dustAddress,
      note:'Only the EXISTENCE of the encrypted wallet and allowlisted PUBLIC checkpoint fields are checked. Balances must be verified by the wallet SDK.'};
  }
  list(projects=[]){
    const base=[...this.wallets.keys()].map(id=>this.public(id));
    for(const p of projects){
      try{const w=this.get('project:'+p.name);const a=readPublicFundingSnapshot(w.folder);
        base.push({id:w.id,label:w.label,build:w.build,vaultDirectory:w.folder,walletPresent:true,
          network:'preview',nightAddress:a.nightAddress,dustAddress:a.dustAddress,
          note:'Project wallet profile is isolated; sender must prove it has adequate spendable NIGHT and DUST.'});}
      catch{}
    }
    return base;
  }
  ensureDistinct(sourceId,destinationVault){
    const donor=this.get(sourceId);
    if(destinationVault&&resolve(donor.folder)===resolve(destinationVault))throw new Error('FUNDING_SOURCE_AND_TARGET_MUST_BE_DIFFERENT');
    return donor;
  }
}
