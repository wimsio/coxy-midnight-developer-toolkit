#!/usr/bin/env node
/**
 * A resumable, PUBLIC-METADATA-ONLY student progress checkpoint.
 * No seed, private state, password, transaction or key is ever stored here.
 * Safe atomic writes; no symlinked state file or parent directory.
 */
import { existsSync, lstatSync, mkdirSync, openSync, closeSync, writeFileSync, renameSync, unlinkSync, readFileSync, chmodSync } from 'node:fs';
import { dirname, join, isAbsolute, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

export const SESSION_SCHEMA = 'coxy-student-progress-v1';
export const LETTERS = Object.freeze('ABCDEFGHI'.split(''));
const templateNames = new Set(['hello','counter','vote','escrow','auction']);
const stageSet = new Set([...LETTERS, 'COMPLETE']);
const statuses = new Set(['pending','done','skipped']);
export const SESSION_PATH = process.env.COXY_STUDENT_SESSION_FILE ||
  join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'coxy-midnight-toolkit', 'student-session.json');

function isSafeFileLocation(file = SESSION_PATH, createDir = false) {
  if (!isAbsolute(file)) throw new Error('SESSION_PATH_NOT_ABSOLUTE');
  const parent = dirname(file);
  // Reject symlinks in the leaf and parent, not just a symlinked session file.
  if (existsSync(parent) && lstatSync(parent).isSymbolicLink()) throw new Error('SESSION_PARENT_SYMLINK_FORBIDDEN');
  if (createDir) mkdirSync(parent,{recursive:true,mode:0o700});
  if (!existsSync(parent) || !lstatSync(parent).isDirectory()) throw new Error('SESSION_DIRECTORY_NOT_FOUND');
  if (existsSync(file) && (lstatSync(file).isSymbolicLink() || !lstatSync(file).isFile()))
    throw new Error('SESSION_FILE_TYPE_FORBIDDEN');
}
function validate(source) {
  const s = source || {};
  if (s.schema !== SESSION_SCHEMA || s.network !== 'preview' ||
      typeof s.appDir !== 'string' || !isAbsolute(s.appDir) ||
      /[\r\n\0]/.test(s.appDir) || s.appDir === '/' ||
      typeof s.template !== 'string' || (s.template && !templateNames.has(s.template)) ||
      typeof s.name !== 'string' || (s.name && !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(s.name)) ||
      !stageSet.has(s.nextStage) || !s.stages || typeof s.stages !== 'object')
    throw new Error('SESSION_INVALID_OR_INCOMPATIBLE');
  for (const letter of LETTERS) if (!statuses.has(s.stages[letter])) throw new Error('SESSION_STAGE_INVALID');
  // A saved stage must not claim later progress if its prerequisites are absent.
  if (s.stages.C === 'done' && !s.template) throw new Error('SESSION_TEMPLATE_MISSING');
  if (['D','E','F','G','H','I','COMPLETE'].includes(s.nextStage) && !s.template && s.stages.C!=='skipped') throw new Error('SESSION_TEMPLATE_MISSING');
  if (['E','F','G','H','I','COMPLETE'].includes(s.nextStage) && !s.name) throw new Error('SESSION_NAME_MISSING');
  return s;
}
export function readStudentSession(path = SESSION_PATH) {
  if (!existsSync(dirname(path))) return null;
  isSafeFileLocation(path, false);
  if (!existsSync(path)) return null;
  const raw = readFileSync(path,'utf8');
  if (raw.length > 12_000) throw new Error('SESSION_TOO_LARGE');
  return validate(JSON.parse(raw));
}
export function writeStudentSession(data, path = SESSION_PATH) {
  validate(data);
  isSafeFileLocation(path, true);
  const parent=dirname(path);
  chmodSync(parent,0o700);
  const temporary=join(parent,`.student-session-${process.pid}-${randomBytes(8).toString('hex')}.tmp`);
  let fd;
  try {
    fd = openSync(temporary,'wx',0o600);
    writeFileSync(fd,JSON.stringify({...data,updatedAt:new Date().toISOString()},null,2)+'\n','utf8');
    closeSync(fd);fd=undefined;
    // One final check before replacement.
    if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error('SESSION_FILE_SYMLINK_FORBIDDEN');
    renameSync(temporary,path);
    chmodSync(path,0o600);
  } finally {
    if (fd!==undefined) closeSync(fd);
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}
export function clearStudentSession(path=SESSION_PATH) {
  if (!existsSync(dirname(path))) return;
  isSafeFileLocation(path,false);
  if (existsSync(path)) unlinkSync(path);
}
if (process.argv[1] && resolve(process.argv[1])===resolve(fileURLToPath(import.meta.url))) {
  const [cmd,...args]=process.argv.slice(2);
  try {
    if (cmd==='peek') {
      const s=readStudentSession();
      if (s) console.log(`Saved: Stage ${s.nextStage} | ${s.template || 'template pending'} | ${s.name || 'name pending'}`);
      else process.exitCode=3;
    } else if (cmd==='load-lines') {
      const s=readStudentSession();
      if (!s) {process.exitCode=3;} else {
        for (const value of [s.appDir,s.template,s.name,s.nextStage,...LETTERS.map(k=>s.stages[k])]) console.log(value);
      }
    } else if (cmd==='save') {
      if (args.length!==13) throw new Error('SESSION_SAVE_WRONG_ARGUMENT_COUNT');
      const [appDir,template,name,nextStage,...values]=args;
      const stages=Object.fromEntries(LETTERS.map((k,i)=>[k,values[i]]));
      writeStudentSession({schema:SESSION_SCHEMA,network:'preview',appDir,template,name,nextStage,stages});
    } else if (cmd==='clear') clearStudentSession();
    else throw new Error('USAGE: student-session.mjs peek|load-lines|save|clear');
  } catch(e) {console.error('Student progress:',e.message);process.exitCode=2;}
}
