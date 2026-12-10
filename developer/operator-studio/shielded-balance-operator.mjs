#!/usr/bin/env node
/**
 * Local-only Wallet SDK bridge for an existing encrypted issuer wallet.
 * No wallet secrets may be printed, written to disk, or included in the result.
 * The trusted external implementation owns private unlock, full synchronization,
 * token/coin selection and Wallet SDK resource cleanup.
 * Public Studio users must approve each private balance reveal.
 */
import {existsSync, lstatSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const runtime=process.env.COXY_STUDIO_SHIELDED_BALANCE_RUNTIME||'';
const color=process.env.COXY_STUDIO_CMT_COLOR||'';
if(!runtime.startsWith('/')||runtime.includes('/public_html/')||!existsSync(runtime)||lstatSync(runtime).isSymbolicLink()){
  console.error('COXY_CMT_BALANCE_RUNTIME_UNAVAILABLE');process.exitCode=2;
}else if(!/^[0-9a-f]{64}$/i.test(color)){
  console.error('COXY_CMT_TOKEN_COLOR_INVALID');process.exitCode=2;
}else{
  let session=null;
  try {
    const mod=await import(pathToFileURL(runtime).href);
    if(typeof mod.createShieldedBalanceSession!=='function')throw Error('SHIELDED_BALANCE_RUNTIME_EXPORT_MISSING');
    session=await mod.createShieldedBalanceSession({
      network:'preview',
      vaultFolder:process.env.COXY_ISSUER_VAULT_DIR,
      appFolder:process.env.COXY_ISSUER_APP_DIR,
      buildName:process.env.COXY_ISSUER_CONTRACT_NAME,
      tokenColor:color,
    });
    if(typeof session?.sync!=='function'||typeof session?.getBalance!=='function')
      throw Error('SHIELDED_BALANCE_SESSION_INVALID');
    const sync=await session.sync();
    if(sync?.synchronized!==true&&sync?.synced!==true)throw Error('WALLET_SDK_FULL_SYNC_NOT_CONFIRMED');
    const result=await session.getBalance({tokenColor:color});
    const rawUnits=typeof result==='object'&&result!==null?result.rawUnits:result;
    const raw=typeof rawUnits==='bigint'?rawUnits.toString():String(rawUnits??'');
    if(!/^(0|[1-9]\d*)$/.test(raw))throw Error('WALLET_SDK_UNVERIFIED_BALANCE');
    // Strictly whitelisted, deliberately short message for local UI.
    process.stdout.write('COXY_CMT_SDK_RESULT '+JSON.stringify({network:'preview',synced:true,tokenColor:color,rawUnits:raw})+'\n');
  }catch(e){
    const known=new Set(['SHIELDED_BALANCE_RUNTIME_EXPORT_MISSING','SHIELDED_BALANCE_SESSION_INVALID','WALLET_SDK_FULL_SYNC_NOT_CONFIRMED','WALLET_SDK_UNVERIFIED_BALANCE']);
    console.error('COXY_CMT_BALANCE_CHECK_FAILED '+(known.has(e?.message)?e.message:'WALLET_SDK_ERROR_CHECK_PRIVATE_TERMINAL'));
    process.exitCode=1;
  }finally{
    try{await session?.close?.();}catch{process.exitCode=1;}
  }
}
