/**
 * Determine whether the ORIGINAL local terminal is actually waiting for input.
 * The old classifyPrompt() intentionally treats unknown text conservatively,
 * but that is not sufficient to auto-open a password dialog.
 * Only public metadata leaves the local server; never return CLI responses.
 */
import {createHash} from 'node:crypto';
import {classifyPrompt} from './typed-prompt.mjs';

export function currentCliPrompt(output,active=false,operationSequence=0){
  if(!active)return null;
  const text=String(output||'').replace(/\x1B\[[0-?]*[ -/]*[@-~]/g,'').replace(/\r/g,'');
  const last=text.split('\n').filter(Boolean).at(-1)?.trim()||'';
  if(!last)return null;
  let mode='none',choices=[],defaultValue=null,label='';
  const classified=classifyPrompt(text,true);
  if(classified.mode==='choice'){
    mode='choice';choices=classified.choices;defaultValue=classified.defaultValue;
    label='Select an original CLI approval option';
  }else if(/^(?:choose|choice|option)\s*\[\s*0\s*\]\s*:\s*$/i.test(last)){
    // Original CLI sometimes omits the menu in output. Never invent allowed options.
    mode='unlisted-choice';label='Original CLI numeric option (choices not listed)';
  }else if(/(?:password|passphrase|wallet unlock)\b[^\n]{0,140}:\s*$/i.test(last)){
    mode='password';label='Enter local wallet password';
  }else if(/(?:new hello world message|enter (?:a )?public message)\b[^\n]{0,120}:\s*$/i.test(last)){
    mode='text';label='Enter a public contract message';
  }else{
    return null;
  }
  // Changes on a new attempt without disclosing the prompt or input.
  // Stable identity for this *occurrence* of the prompt, not for the entire
  // transcript. Sync noise elsewhere must never reopen the same approval.
  // A later, different prompt with the same words has a different offset.
  const occurrence=text.lastIndexOf(last);
  const key=createHash('sha256').update(`${operationSequence}|${mode}|${last}|${occurrence}`).digest('hex').slice(0,24);
  return {mode,choices,defaultValue,label,key};
}
