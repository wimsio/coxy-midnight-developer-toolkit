/**
 * Public-only Preview funding metadata for the LOCAL issuer UI.
 * NEVER access the encrypted wallet, master seed, wallet keys, or private-state store.
 * A snapshot may be missing until the wallet SDK completes synchronization.
 */
import {existsSync,lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export const NIGHT_PREVIEW=/^mn_addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{25,150}$/;
export const DUST_PREVIEW=/^mn_dust(?:-addr)?_preview1[023456789acdefghjklmnpqrstuvwxyz]{20,150}$/;
export const SHIELDED_PREVIEW=/^mn_shield-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{55,160}$/;
export const PUBLIC_TX=/^(?:0x)?[0-9a-f]{64}$/i;

export function validateFundingAddress(address,kind='night'){
  return (kind==='dust'?DUST_PREVIEW:NIGHT_PREVIEW).test(String(address||''));
}
export function readPublicFundingSnapshot(vault){
  const file=join(vault,'wallet-sync-state.json');
  const empty={network:'preview',nightAddress:null,dustAddress:null,shieldedAddress:null,snapshotAvailable:false,
    note:'A wallet checkpoint may appear only after synchronization; public address can be copied from the private wallet-creation terminal.'};
  if(!existsSync(file))return empty;
  const st=lstatSync(file);
  if(!st.isFile()||st.isSymbolicLink()||st.size>65_536)return {...empty,note:'Public checkpoint unavailable or unsafe; no other wallet file was accessed.'};
  try{
    const data=JSON.parse(readFileSync(file,'utf8'));
    if(data.network && data.network!=='preview')return {...empty,note:'Wallet checkpoint belongs to another network.'};
    const night=[data.address,data.unshieldedAddress,data.publicAddress].find(x=>NIGHT_PREVIEW.test(x));
    const dust=[data.dustAddress,data.dustReceiverAddress].find(x=>DUST_PREVIEW.test(x));
    const shielded=[data.shieldedAddress,data.shieldedReceiverAddress,data.shieldedReceivingAddress].find(x=>SHIELDED_PREVIEW.test(x));
    return {network:'preview',nightAddress:night||null,dustAddress:dust||null,shieldedAddress:shielded||null,snapshotAvailable:true,
      note:'Only allowlisted public address fields were read. Checkpoint is not proof of current balance or fee readiness.'};
  }catch{return {...empty,note:'Public checkpoint could not be parsed. It does not affect the encrypted wallet.'};}
}
export async function lookupPublicFundingTransaction(hash,fetcher=fetch){
  if(!PUBLIC_TX.test(hash))throw new Error('PREVIEW_TRANSACTION_HASH_REQUIRED');
  const normalized=String(hash).replace(/^0x/i,'').toLowerCase();
  const query=`{transactions(offset:{hash:"${normalized}"}){hash block{height} ... on RegularTransaction {transactionResult{status}}}}`;
  const r=await fetcher('https://indexer.preview.midnight.network/api/v4/graphql',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),
    signal:AbortSignal.timeout(12000),
  });
  if(!r.ok)throw new Error('PREVIEW_INDEXER_UNAVAILABLE');
  const data=await r.json();
  if(data.errors?.length)throw new Error('PREVIEW_INDEXER_QUERY_FAILED');
  const tx=(data.data?.transactions||[]).find(x=>String(x?.hash||'').replace(/^0x/i,'').toLowerCase()===normalized);
  if(!tx)return {found:false,hash:normalized,status:'NOT_FOUND',note:'No matching public transaction. Do not assume funds arrived.'};
  const status=String(tx.transactionResult?.status||'UNKNOWN').slice(0,40);
  return {found:true,hash:normalized,status,blockHeight:tx.block?.height??null,
    note:'Public transaction status is not proof that the selected issuer wallet received the NIGHT. Verify its address, balance and DUST using the wallet SDK after synchronization.'};
}
