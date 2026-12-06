import assert from 'node:assert/strict';
import { formatTokenUnits, inspectFundingState, fundingNextStep, printFundingStatus } from '../modules/funding-display.mjs';
import { isRoutineTransportNotice, isRoutineSdkSyncWarning } from '../modules/sync-feedback.mjs';

const nightType = 'test-ledger9-native-night';
const address = 'mn_addr_preview1' + 'x'.repeat(44);
let count = 0;
const test = (a,b) => { assert.equal(a,b); count++; };
const makeState = (night, dust, nightCoins, otherCoins = []) => ({
  unshielded: {
    balances: { [nightType]: night, 'another-asset': 999999999999999999n },
    availableCoins: [
      ...nightCoins.map(registered => ({utxo:{type:nightType,value:1000000n},meta:{registeredForDustGeneration:registered}})),
      ...otherCoins.map(() => ({utxo:{type:'another-asset',value:9999n}}))
    ]
  },
  dust: { balance:() => dust }
});

test(formatTokenUnits(5000000000n,6),'5,000');
test(formatTokenUnits(3210010n,6),'3.21001');
test(formatTokenUnits(0n,6),'0');
test(formatTokenUnits(1000000000000001n,15),'1.000000000000001');
test(formatTokenUnits(1000n,15),'0.000000000001');
assert.throws(()=>formatTokenUnits(-1n,6),/NEGATIVE/);count++;
const empty=inspectFundingState(makeState(0n,0n,[],[true]),nightType);
test(empty.rawNight,0n);
test(empty.nightUtxos,0);test(empty.unregisteredNightUtxos,0);
test(empty.ready,false);
assert.match(fundingNextStep(empty),/FUND/);count++;
const funded=inspectFundingState(makeState(10000000000n,0n,[true,false],[true]),nightType);
test(funded.tNight,'10,000');test(funded.tDust,'0');
test(funded.nightUtxos,2);test(funded.unregisteredNightUtxos,1);
assert.match(fundingNextStep(funded),/REGISTER/);count++;
const positive=inspectFundingState(makeState(5000000000n,1500000000000000000n,[true]),nightType);
test(positive.tNight,'5,000');test(positive.tDust,'1,500');test(positive.ready,true);
const lines=[];
printFundingStatus(address,positive,{write:s=>lines.push(s)});
const report=lines.join('\n');
assert.match(report,/Public address \(unshielded\):\n\s+mn_addr_preview1/);count++;
assert.match(report,/mn_addr_preview1[^\n]*\n[^\n]*tNIGHT balance: 5,000 tNIGHT/);count++;
assert.match(report,/DUST & DEPLOYMENT/);count++;
assert.match(report,/No transaction was submitted/);count++;
assert.doesNotMatch(report,/999999999999999999/);count++;
assert.throws(()=>inspectFundingState({unshielded:{balances:null}},nightType),/INCOMPLETE/);count++;
assert.throws(()=>printFundingStatus('not-an-address',positive),/INVALID/);count++;
test(isRoutineTransportNotice(['2026-12-06 11:30 API-WS: disconnected from wss://rpc.preview.midnight.network/: 1006:: Abnormal Closure']),true);
test(isRoutineTransportNotice(['RPC-CORE: subscribeRuntimeVersion(): disconnected from wss://rpc.preview.midnight.network/: 1000:: Normal Closure']),true);
test(isRoutineTransportNotice(['FATAL: wallet deleted']),false);
test(isRoutineSdkSyncWarning(['Wallet.Sync: [object Object]']),true);
console.log(`PASS: ${count} funding-display assertions (native token, STAR conversion, DUST, readable sections, warning classification).`);
