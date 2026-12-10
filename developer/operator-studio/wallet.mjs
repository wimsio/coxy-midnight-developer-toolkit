import {confirmAction} from './dialogs.mjs';
/* Wallet interface for existing LOCAL Midnight Preview wallet profiles.
 * Public checkpoint addresses and Wallet SDK readiness output only.
 * No encrypted-wallet bytes, seeds, private keys, or signing operations in browser JS.
 */
import {renderWalletQR} from './wallet-qr.mjs';
const $=id=>document.getElementById(id);
const NIGHT=/^mn_addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{25,150}$/;
const SHIELD=/^mn_shield-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{55,160}$/;
const DUST=/^mn_dust-addr_preview1[023456789acdefghjklmnpqrstuvwxyz]{20,150}$/;
let callbacks,initialized=false,current=null,wallets=[],selected='',lastRead=0,busy=false,privateCmtVisible=false;
function walletNotice(s){$('walletStatus').textContent=s;callbacks?.notice(s);}
function receive(){
  const type=$('walletReceiveType').value;
  const addr=type==='night'?current?.unshieldedAddress:type==='dust'?current?.dustAddress:current?.shieldedAddress;
  $('walletReceiveLabel').textContent=type==='night'?'tNIGHT receiving address':type==='shielded'?'Shielded CMT receiving address':'DUST generation address';
  $('walletReceiveAddress').textContent=addr||'No verified public address in the local wallet checkpoint';
  $('walletCopyAddress').disabled=!addr;
  const qr=$('walletQr');qr.replaceChildren();
  if(addr){try{renderWalletQR(qr,addr);}catch{qr.textContent='Could not generate local QR code.';}}
  else qr.textContent='Sync the wallet or retrieve its public address from the original private wallet terminal.';
  $('walletReceiveHelp').textContent=type==='dust'?'This address may receive future DUST generation designations. Existing DUST cannot be sent to it.':type==='shielded'?'Only send shielded tokens to this address. The NIGHT address is not a shielded receiver.':'Use this address for tNIGHT or other unshielded Preview assets. Never enter wallet secrets.';
}
function showPanel(tab){for(const panel of document.querySelectorAll('[data-wallet-panel]'))panel.hidden=panel.dataset.walletPanel!==tab;
  for(const btn of document.querySelectorAll('[data-wallet-tab]'))btn.classList.toggle('active',btn.dataset.walletTab===tab);
}
function sendKind(){
  const cmt=$('walletSendKind').value==='cmt';
  $('walletSendRecipient').placeholder=cmt?'mn_shield-addr_preview1…':'mn_addr_preview1…';
  $('walletSendAmount').placeholder=cmt?'3':'1.000000';
  $('walletSendHint').textContent=cmt?(selected==='cmt'?'Uses the original authorized issuer Wallet SDK. Never mint again to repeat a transfer.':'Personal shielded CMT sending uses Coxy Wallet; this local Studio only signs shielded CMT from the existing CMT issuer.'):
  current?.fundingSignerReady?'A reviewed local funding SDK signer is configured. A second PRIVATE-terminal approval is required.':'Direct tNIGHT sending requires COXY_STUDIO_FUNDING_RUNTIME; use the Coxy Wallet link below if not configured.';
  $('walletSendButton').textContent=cmt?'Review shielded CMT send':'Review tNIGHT send';
  $('walletSendButton').disabled=busy||(cmt?selected!=='cmt':!current?.fundingSignerReady);
}
function setBalances(){
  const b=current?.balances;
  // Zero is a verified numeric balance, not a missing/false value.
  const verified=!!b?.synced;
  $('walletNightBalance').textContent=verified&&b.night!==null&&b.night!==undefined?b.night+' tNIGHT':verified?'SDK did not report tNIGHT':'Not verified';
  $('walletDustBalance').textContent=verified&&b.dust!==null&&b.dust!==undefined?b.dust+' tDUST':verified&&b.dustRawSpeck!==null&&b.dustRawSpeck!==undefined?b.dustRawSpeck+' raw SPECK':verified?'SDK did not report DUST':'Not verified';
  const c=privateCmtVisible?current?.cmtBalance:null;
  $('walletCmtBalance').textContent=c?.synced===true?`${c.rawUnits} CMT`:'Hidden · not verified';
  $('walletCmtHint').textContent=c?.synced===true?`Verified by private synchronized Wallet SDK · ${new Date(c.checkedAt).toLocaleString()} · raw units, 0 decimals`:
    current?.shieldedBalanceReaderReady?'Click Show to check locally. No public ledger balances are used.':
    'Private issuer Wallet SDK balance reader not configured. A CLI mint receipt cannot prove spendable coins.';
  $('walletCheckCmt').disabled=!selected||busy;
  $('walletHideCmt').disabled=!privateCmtVisible;
  $('walletNightHint').textContent=b?.checkedAt?'SDK check '+new Date(b.checkedAt).toLocaleString()+(b.synced?' · synchronized':' · sync not confirmed'):'Select Sync & check balances to run original Wallet SDK.';
  $('walletDustHint').textContent=b?.ready?'DUST ready in last SDK check':b?.checkedAt?'DUST readiness not confirmed by SDK':'DUST is not directly transferable. Check fee readiness.';
  $('walletTopStatus').textContent=current?.walletPresent?(b?.synced?'Last SDK check synchronized':'Encrypted wallet exists · sync not yet verified'):'Wallet not present';
  $('walletMintInfo').textContent=selected==='cmt'?'Existing CMT issuer contract and protected wallet profile. Mint creates NEW supply; confirm the nonce before approval.':'Mint CMT is only available through the original authorized CMT issuer wallet. Select Existing CMT issuer wallet above.';
  $('walletOpenMint').disabled=selected!=='cmt';$('walletOpenCmtSend').disabled=selected!=='cmt';
}
async function loadOverview(){
  if(!initialized||!selected)return;
  try{current=await callbacks.api('wallet/overview?id='+encodeURIComponent(selected));setBalances();receive();sendKind();}
  catch(e){walletNotice('Wallet status unavailable: '+e.message);}
}
async function listWallets(){
  try{
    const data=await callbacks.api('funding-wallets');wallets=(data.wallets||[]).filter(w=>w.walletPresent);
    const choice=$('walletChoice'),prior=selected||choice.value;choice.replaceChildren();
    for(const w of wallets)choice.append(new Option(w.label,w.id));
    const next=wallets.some(w=>w.id===prior)?prior:wallets.some(w=>w.id==='cmt')?'cmt':wallets[0]?.id||'';
    if(next!==selected)privateCmtVisible=false;selected=next;
    choice.value=selected;if(selected)await loadOverview();else walletNotice('No existing local encrypted Preview wallet was detected. Create a wallet with the original toolkit first.');
  }catch(e){walletNotice('Cannot list local wallet profiles: '+e.message);}
}
async function checkPrivateCmt(){
  if(!selected||busy)return;
  if(!current?.shieldedBalanceReaderReady){
    walletNotice('Private CMT balance requires a trusted local Wallet SDK reader. Configure COXY_STUDIO_SHIELDED_BALANCE_RUNTIME; no balance was estimated from the public explorer. For your personal Coxy Wallet, use Reveal private balances locally in the wallet app.');
    return;
  }
  try{
    busy=true;privateCmtVisible=true;setBalances();
    const r=await callbacks.api('wallet/cmt-balance',{method:'POST',data:{id:selected}});
    walletNotice(r.note||'Synchronizing the private wallet SDK; follow the CLI unlock dialog.');
  }catch(e){privateCmtVisible=false;walletNotice('Private CMT balance check not started: '+e.message);}
  finally{busy=false;setBalances();}
}
async function hidePrivateCmt(){
  const id=selected;privateCmtVisible=false;setBalances();
  if(id){try{await callbacks.api('wallet/cmt-hide',{method:'POST',data:{id}});}catch{}}
}
async function checkWallet(){
  if(!selected||busy)return;try{busy=true;sendKind();
    const r=await callbacks.api('wallet/check',{method:'POST',data:{id:selected}});
    walletNotice(r.note);showPanel('receive');
  }catch(e){walletNotice('Read-only wallet check could not start: '+e.message);}finally{busy=false;sendKind();}
}
async function send(event){
  event.preventDefault();if(!current||!selected)return;
  const cmt=$('walletSendKind').value==='cmt',to=$('walletSendRecipient').value.trim(),amount=$('walletSendAmount').value.trim();
  if(cmt){
    if(selected!=='cmt'){walletNotice('For personal shielded tokens, open Coxy Wallet below; the imported issuer wallet is not authorized to spend them.');return;}
    if(!SHIELD.test(to)||!/^[1-9][0-9]{0,19}$/.test(amount)){walletNotice('Enter a valid Preview shielded address and positive whole-unit CMT amount.');return;}
    $('issuerSendTo').value=to;$('issuerSendAmount').value=amount;
    callbacks.openIssuer();
    $('issuerTransferForm').requestSubmit();
    return;
  }
  if(!NIGHT.test(to)){walletNotice('Use a valid PUBLIC Midnight Preview NIGHT receiving address.');return;}
  if(!current.fundingSignerReady){walletNotice('No reviewed local native NIGHT signer is configured. Use Coxy Wallet for this send.');return;}
  if(!(await confirmAction(`SEND REAL PREVIEW tNIGHT\nFrom: ${current.label}\nTo: ${to}\nAmount: ${amount}\n\nA second approval will be required in a private terminal.`)))return;
  try{const r=await callbacks.api('funding-wallet/fund',{method:'POST',data:{walletId:selected,destinationProject:'',phase:'send-night',recipient:to,amountNight:amount,confirm:'SEND PREVIEW NIGHT'}});walletNotice(r.note);}
  catch(e){walletNotice('Native NIGHT send not started: '+e.message);}
}
async function latestCmt(){try{const a=await callbacks.api('latest-issuer-action');const box=$('walletTransactions');box.replaceChildren();
    const t=document.createElement('span');t.textContent=a.found?`Latest contract call: ${a.entryPoint} · block ${a.blockHeight} · status ${a.status}`:'No public CMT issuer action available.';box.append(t);
    if(a.found&&/^[0-9a-f]{64}$/i.test(a.hash||'')){
      const link=document.createElement('a');link.href='https://preview.midnightexplorer.com/transactions/0x'+a.hash;
      link.target='_blank';link.rel='noopener noreferrer';link.textContent=' View latest public transaction';box.append(' ',link);
    }
  }catch(e){walletNotice('Public transaction lookup unavailable: '+e.message);}}
export function initWallet(input){if(initialized)return;initialized=true;callbacks=input;
  $('walletChoice').addEventListener('change',()=>{const old=selected;privateCmtVisible=false;selected=$('walletChoice').value;current=null;void loadOverview();if(old)void callbacks.api('wallet/cmt-hide',{method:'POST',data:{id:old}}).catch(()=>{});});
  $('walletRefresh').addEventListener('click',()=>void listWallets());
  $('walletSync').addEventListener('click',()=>void checkWallet());
  $('walletCheckCmt').addEventListener('click',()=>void checkPrivateCmt());
  $('walletHideCmt').addEventListener('click',()=>void hidePrivateCmt());
  $('walletReceiveType').addEventListener('change',receive);
  $('walletCopyAddress').addEventListener('click',async()=>{
    const type=$('walletReceiveType').value;
    const v=type==='night'?current?.unshieldedAddress:type==='dust'?current?.dustAddress:current?.shieldedAddress;
    if(!v)return;try{await navigator.clipboard.writeText(v);walletNotice('Copied the PUBLIC '+type+' Preview address.');}catch{walletNotice('Clipboard unavailable: select and copy the public address text.');}
  });
  for(const b of document.querySelectorAll('[data-wallet-tab]'))b.addEventListener('click',()=>showPanel(b.dataset.walletTab));
  $('walletSendKind').addEventListener('change',sendKind);
  $('walletSendForm').addEventListener('submit',send);
  $('walletOpenIssuerSend').addEventListener('click',callbacks.openIssuer);
  $('walletOpenMint').addEventListener('click',()=>{callbacks.openIssuer();const mint=document.querySelector('.issuer-mint-optional');if(mint)mint.open=true;$('amount')?.focus();});
  $('walletOpenCmtSend').addEventListener('click',()=>{callbacks.openIssuer();$('issuerSendTo')?.focus();});
  $('walletLatestCmt').addEventListener('click',()=>void latestCmt());
  showPanel('receive');void listWallets();
}
export function walletShown(){return !!initialized&&!$('ideWalletDashboard').hidden;}
export async function pollWallet(){if(!walletShown())return;const now=Date.now();if(now-lastRead<3500)return;lastRead=now;await loadOverview();}
