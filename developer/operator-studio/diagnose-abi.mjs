#!/usr/bin/env node
/** Read-only: reports PUBLIC Compact ABI compatibility, not witness values. */
import {join,resolve} from 'node:path';
import {ContractWorkspace,NAME} from './workspace.mjs';
import {inspectIssuerAbi} from './issuer-profile.mjs';
const name=process.argv[2];
if(!NAME.test(String(name??''))){console.error('USAGE: node diagnose-abi.mjs CONTRACT_NAME');process.exit(2);}
const home=process.env.HOME;
const app=resolve(process.env.COXY_STUDIO_APP_DIR||join(home,'midnight/issuer-app'));
const toolkit=resolve(process.env.COXY_STUDIO_TOOLKIT_ROOT||join(home,'midnight/cli/Coxy-Midnight-Toolkit-v2.2.2/coxy-midnight-developer-toolkit'));
const w=new ContractWorkspace({app,toolkit,
  defaultVault:resolve(process.env.COXY_STUDIO_DEFAULT_VAULT_DIR||join(home,'.local/share/coxy-midnight-issuer/preview')),
  cmtVault:resolve(process.env.COXY_STUDIO_CMT_VAULT_DIR||join(home,'.local/share/coxy-midnight-issuer/preview-cmt-v2-isolated'))});
try{
  const p=w.summary(name),a=inspectIssuerAbi(w,name);
  const publicReport={contract:name,compiled:p.compiled,sourceMatchesBuild:p.compiledFresh,
    buildType:p.buildType,templateLabel:p.template||null,circuits:p.circuits,
    witnessNames:p.witnessNames,protected:p.lock||null,issuerCompatible:a.compatible,
    reason:a.reason,detail:a.detail||null,
    advice:a.compatible?'Prepare a new isolated issuer profile/wallet and check DUST before deploying.':
      p.witnessNames.length?'Implement/review the exact private-witness signer or correct the source and recompile as a NEW contract. Never bypass compatibility checks.':
      'Use a verified template deployer or a reviewed private deploy adapter.'};
  console.log(JSON.stringify(publicReport,null,2));
}catch(e){console.error('ABI_DIAGNOSIS_FAILED:',String(e.message||'UNKNOWN').replace(/[\r\n]/g,' '));process.exitCode=1;}
