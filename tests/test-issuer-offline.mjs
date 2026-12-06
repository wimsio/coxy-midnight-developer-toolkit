import assert from 'node:assert/strict';
import { randomBytes, scryptSync, createCipheriv } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseAmount, parseIndex, UINT128_MAX, validateShieldedAddress, tokenColor, privatePasswordOkay,
  safeAtomicJSON, readJSON, journal, withLock, TEST_TOKEN } from '../modules/issuer-spec.mjs';
import { decryptVault, witnessState, issuerWitnesses } from '../modules/issuer-vault.mjs';

let assertions=0;
function test(fn){fn(); assertions++;}
for(const [s,n] of [['1',1n],['1000',1000n]]) test(()=>assert.equal(parseAmount(s),n));
for(const s of ['0','-1','1.5','1001',' 1','NaN','1e3','01','','Infinity']) test(()=>assert.throws(()=>parseAmount(s)));
for(const [s,n] of [['1',1n],[UINT128_MAX.toString(),UINT128_MAX]]) test(()=>assert.equal(parseIndex(s),n));
for(const s of ['0','+1','-3','1.0',(UINT128_MAX+1n).toString()]) test(()=>assert.throws(()=>parseIndex(s)));
for(const s of ['mn_addr_preview1notshielded','mn_shield-addr_preprod1wrong','https://example.com',''])
  test(()=>assert.throws(()=>validateShieldedAddress(s)));
test(()=>assert.equal(tokenColor('F'.repeat(64)),'f'.repeat(64)));
for(const s of ['','not-a-color','0x'+'g'.repeat(64)]) test(()=>assert.throws(()=>tokenColor(s)));
test(()=>assert.equal(privatePasswordOkay('Stronger!Secret2026Yes'),true));
for(const s of ['password','abcdefghij123456','1234567890123456','AAAAAAAAAAAAAAA1','Aa1!Aa1!Aa1!Aa1!abcd'])
 test(()=>assert.equal(privatePasswordOkay(s),false));
test(()=>assert.equal(TEST_TOKEN.symbol,'CMT'));
const secret=randomBytes(32), seed=randomBytes(32), pw='Local-Test-Password#2026';
try {
  const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(pw,salt,32,{N:32768,r:8,p:1,maxmem:128*1024*1024});
  const c=createCipheriv('aes-256-gcm',key,iv);const data=Buffer.concat([c.update(seed),c.final()]);
  const mock={schema:'coxy-midnight-preview-issuer-wallet-v1',network:'preview',address:'mn_addr_preview1'+'q'.repeat(45),
    kdf:{name:'scrypt',N:32768,r:8,p:1,salt:salt.toString('base64')},
    cipher:{name:'aes-256-gcm',iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')}};
  test(()=>assert.deepEqual(decryptVault(mock,pw),seed));
  test(()=>assert.throws(()=>decryptVault(mock,'wrong')));
  const a=witnessState(seed),b=witnessState(seed),cState=witnessState(randomBytes(32));
  test(()=>assert.deepEqual(a.issuerMinterSecret,b.issuerMinterSecret));
  test(()=>assert.notDeepEqual(a.issuerNonceSeed,a.issuerMinterSecret));
  test(()=>assert.notDeepEqual(a.issuerMinterSecret,cState.issuerMinterSecret));
  test(()=>assert.deepEqual(issuerWitnesses.issuerMinterSecret({privateState:a}),[a,a.issuerMinterSecret]));
  test(()=>assert.throws(()=>issuerWitnesses.issuerNonceSeed({privateState:{}})));
  test(()=>assert.equal(mock.cipher.data.includes(seed.toString('hex')),false));
  const mnemonicSeed=randomBytes(64);
  try {
    test(()=>assert.deepEqual(witnessState(mnemonicSeed).issuerMinterSecret,witnessState(mnemonicSeed).issuerMinterSecret));
    test(()=>assert.notDeepEqual(witnessState(mnemonicSeed).issuerMinterSecret,witnessState(seed).issuerMinterSecret));
  } finally {mnemonicSeed.fill(0);}
} finally {secret.fill(0);seed.fill(0);}
const tmp=mkdtempSync(join(tmpdir(),'coxy-v2-test-'));
try {
  const p=join(tmp,'private','manifest.json');
  safeAtomicJSON(p,{network:'preview',count:123n},{exclusive:true});
  test(()=>assert.equal(readJSON(p).count,'123'));
  test(()=>assert.equal(statSync(p).mode & 0o777,0o600));
  test(()=>assert.equal(statSync(join(tmp,'private')).mode & 0o777,0o700));
  test(()=>assert.throws(()=>safeAtomicJSON(p,{count:'overwritten'},{exclusive:true})));
  const log=join(tmp,'private','events.jsonl');journal(log,{status:'ACTION_STARTED'});
  test(()=>assert.equal(JSON.parse(readFileSync(log,'utf8')).status,'ACTION_STARTED'));
} finally {rmSync(tmp,{recursive:true,force:true});}
const main=readFileSync(new URL('../modules/issuer-main.mjs',import.meta.url),'utf8');
for (const operation of ['register-dust','deploy','mint','transfer']) test(()=>assert.ok(main.includes(`'${operation}'`)));
console.log(`PASS: ${assertions} offline assertions (validation, encrypted-vault compatibility, deterministic issuer witnesses, file permissions, mint caps, command coverage)`);
console.log('No third-party packages, network calls or blockchain actions were used by these tests.');
