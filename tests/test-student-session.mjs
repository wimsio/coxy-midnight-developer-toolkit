import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readStudentSession, writeStudentSession, clearStudentSession, SESSION_SCHEMA, LETTERS } from '../modules/student-session.mjs';
import { rmSync } from 'node:fs';
const tmp=mkdtempSync(join(tmpdir(),'coxy-session-test-'));
try {
  const file=join(tmp,'state','session.json');
  const stages=Object.fromEntries(LETTERS.map(k=>[k,'pending']));
  stages.A='done';stages.B='done';stages.C='done';
  const data={schema:SESSION_SCHEMA,network:'preview',appDir:join(tmp,'app dir'),template:'counter',name:'',nextStage:'D',stages};
  assert.equal(readStudentSession(file),null);
  writeStudentSession(data,file);
  assert.equal(statSync(file).mode & 0o777,0o600);
  assert.equal(readStudentSession(file).nextStage,'D');
  assert.equal(readStudentSession(file).template,'counter');
  assert.deepEqual(Object.keys(JSON.parse((await import('node:fs')).readFileSync(file,'utf8'))).sort(), ['appDir','name','network','nextStage','schema','stages','template','updatedAt']);
  // Never allow recovery/private keys into the schema.
  const raw=(await import('node:fs')).readFileSync(file,'utf8');
  assert.doesNotMatch(raw,/(mnemonic|seed|password|privateKey)/i);
  assert.throws(()=>writeStudentSession({...data,nextStage:'J'},file),/INVALID/);
  assert.throws(()=>writeStudentSession({...data,template:'../../../bad'},file),/INVALID/);
  assert.throws(()=>writeStudentSession({...data,appDir:'/tmp/app\nmalicious'},file),/INVALID/);
  clearStudentSession(file);
  assert.equal(readStudentSession(file),null);
  writeFileSync(join(tmp,'target'),'not a checkpoint');
  symlinkSync(join(tmp,'target'),file);
  assert.throws(()=>readStudentSession(file),/FORBIDDEN/);
  assert.throws(()=>writeStudentSession(data,file),/FORBIDDEN/);
  console.log('PASS: session checkpoint atomic permissions, validation, private-data exclusions, symlink guard, clearing.');
} finally { rmSync(tmp,{force:true,recursive:true}); }
