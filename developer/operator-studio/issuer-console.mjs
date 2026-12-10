/**
 * Public-only issuer metadata and safe Preview transfer request checks.
 * Never read wallet.enc.json, keys, passwords, witnesses, or private state.
 * A public ledger receipt cannot reveal a shielded CMT balance.
 */
import {existsSync,lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readPublicFundingSnapshot} from './funding-view.mjs';

const HEX=/^(?:0x)?[0-9a-f]{64}$/i;
export const SHIELDED_PREVIEW=/^mn_shield-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{55,160}$/;
const MAX_TRANSFER=18_446_744_073_709_551_615n; // UInt64 (atomic units)
const ISSUER_EVENT_STATUSES=new Set([
  'ACTION_STARTED','TRANSACTION_RETURNED','ONCHAIN_NONCE_CONFIRMED',
  'SUBMITTED_NOT_YET_VERIFIED','SUBMITTED_NOT_RECIPIENT_CONFIRMED',
  'TRANSFER_CONFIRMED','RECIPIENT_CONFIRMED','FAILED','CANCELLED',
]);
const cleanTx=value=>typeof value==='string'&&HEX.test(value)?value.replace(/^0x/i,'').toLowerCase():null;

export function validateIssuerTransfer({deployment,recipient,amount,confirm,walletExists}){
  if(deployment?.network!=='preview'||!cleanTx(deployment.contractAddress)||!deployment.artifactName)
    throw new Error('VALID_PREVIEW_CMT_ISSUER_REQUIRED');
  if(!walletExists)throw new Error('ISOLATED_CMT_ISSUER_WALLET_NOT_FOUND');
  if(typeof recipient!=='string'||!SHIELDED_PREVIEW.test(recipient))
    throw new Error('RECIPIENT_MUST_BE_PUBLIC_PREVIEW_SHIELDED_ADDRESS');
  const raw=String(amount??'');
  if(!/^[1-9][0-9]{0,19}$/.test(raw)||BigInt(raw)>MAX_TRANSFER)
    throw new Error('CMT_AMOUNT_MUST_BE_POSITIVE_UINT64_RAW_UNITS');
  const expected=`TRANSFER ${raw} TO ${recipient}`;
  if(confirm!==expected)throw new Error('ISSUER_TRANSFER_EXACT_CONFIRMATION_REQUIRED');
  return {recipient,amount:raw,contractAddress:cleanTx(deployment.contractAddress)};
}

function safeJournalEvent(event){
  if(!event||typeof event!=='object')return null;
  if(!['mint','transfer'].includes(event.operation)||!ISSUER_EVENT_STATUSES.has(event.status))return null;
  return {
    operation:event.operation,status:event.status,
    blockHeight:event.blockHeight!==undefined&&event.blockHeight!==null&&Number.isSafeInteger(Number(event.blockHeight))&&Number(event.blockHeight)>=0?Number(event.blockHeight):null,
    nonceIndex:event.nonceIndex!==undefined&&event.nonceIndex!==null&&Number.isSafeInteger(Number(event.nonceIndex))&&Number(event.nonceIndex)>=0?Number(event.nonceIndex):null,
    transactionId:cleanTx(event.txId??event.publicTxId??event.transactionId??event.txHash??event.result?.public?.txId),
  };
}
export function readIssuerPublicStatus(vault){
  const wallet=readPublicFundingSnapshot(vault);
  const file=join(vault,'issuer-events.jsonl');
  let mint=null,transfer=null;
  if(existsSync(file)){
    const st=lstatSync(file);
    if(st.isFile()&&!st.isSymbolicLink()&&st.size<=8_000_000){
      try{
        const lines=readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).slice(-250);
        for(const line of lines){
          let parsed;try{parsed=JSON.parse(line);}catch{continue;}
          const event=safeJournalEvent(parsed);
          if(event?.operation==='mint'){
            if(event.status!=='ACTION_STARTED'&&event.nonceIndex===null&&mint?.nonceIndex!==null)event.nonceIndex=mint?.nonceIndex??null;
            if(event.status!=='ACTION_STARTED'&&event.blockHeight===null&&mint?.blockHeight!==null)event.blockHeight=mint?.blockHeight??null;
            mint=event;
          }
          if(event?.operation==='transfer')transfer=event;
        }
      }catch{/* corrupted or unavailable journal does not affect wallet */}
    }
  }
  return {
    network:'preview',walletPresent:existsSync(join(vault,'wallet.enc.json')),
    publicIssuerAddress:wallet.nightAddress,publicDustAddress:wallet.dustAddress,
    lastMintEvent:mint,lastTransferEvent:transfer,
    shieldedCmtBalanceStatus:'PRIVATE_NOT_VERIFIED_BY_PUBLIC_STATUS',
    note:'The issuer owns private shielded coins; amounts are not readable from its public address or transaction history. The original wallet SDK must verify spendable CMT before transfer.'
  };
}
