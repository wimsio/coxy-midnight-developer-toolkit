/**
 * Coxy localhost dialogs. Prefer a self-hosted, pinned SweetAlert2 bundle.
 * A small accessible native <dialog> fallback works completely offline until
 * ./install-dialogs.sh has installed the real MIT-licensed SweetAlert2 files.
 * No untrusted HTML, remote script, or persistence of sensitive values.
 */
const lib=()=>globalThis.Swal&&typeof globalThis.Swal.fire==='function'?globalThis.Swal:null;
const truncate=(s,max=1200)=>String(s??'').slice(0,max);

function fallback({title,text='',kind='confirm',choices=[],defaultValue=null}){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');dialog.className='coxy-dialog-fallback';
    const form=document.createElement('form');form.method='dialog';
    const heading=document.createElement('h2');heading.textContent=title;
    const p=document.createElement('p');p.textContent=text;
    form.append(heading,p);
    let input=null;
    if(kind!=='confirm'){
      const label=document.createElement('label');label.textContent=kind==='password'?'Wallet password':kind==='choice'?'Choose an allowed number':'Response';
      input=document.createElement('input');input.autocomplete='off';input.spellcheck=false;input.required=true;
      input.type=kind==='password'?'password':(kind==='choice'||kind==='unlisted-choice')?'number':'text';
      if(kind==='choice'||kind==='unlisted-choice'){
        input.inputMode='numeric';input.step='1';if(choices.length){input.min=String(Math.min(...choices));input.max=String(Math.max(...choices));}
        input.placeholder=choices.length?choices.join(' or '):'CLI numeric choice';
        if(defaultValue!==null)input.value=String(defaultValue);
      }
      label.append(input);form.append(label);
    }
    const err=document.createElement('p');err.className='coxy-dialog-error';err.setAttribute('role','alert');form.append(err);
    const controls=document.createElement('div');controls.className='coxy-dialog-buttons';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
    const okay=document.createElement('button');okay.type='submit';okay.className='primary';okay.textContent=kind==='confirm'?'Continue':'Submit response';
    controls.append(cancel,okay);form.append(controls);dialog.append(form);document.body.append(dialog);
    let done=false;
    function close(val){if(done)return;done=true;if(input)input.value='';dialog.close();dialog.remove();resolve(val);}
    cancel.addEventListener('click',()=>close(null));
    dialog.addEventListener('cancel',e=>{e.preventDefault();close(null);});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const val=input?input.value:true;
      if(kind==='choice'&&!choices.includes(Number(val))){err.textContent='Choose only '+choices.join(' or ')+'.';return;}
      if(kind!=='confirm'&&!val){err.textContent='A response is required.';return;}
      close(val);
    });
    dialog.showModal();(input||okay).focus();
  });
}

export async function confirmAction(text,{title='Confirm Preview operation',danger=false}={}){
  const Swal=lib();
  if(!Swal)return (await fallback({title,text:truncate(text),kind:'confirm'}))===true;
  const result=await Swal.fire({title,text:truncate(text),icon:danger?'warning':'question',
    showCancelButton:true,confirmButtonText:'Continue',cancelButtonText:'Cancel',
    confirmButtonColor:danger?'#bd6a18':'#176a85',reverseButtons:true,
    heightAuto:false,allowOutsideClick:false});
  return result.isConfirmed===true;
}
export async function showInfo(text,{title='Coxy Midnight Playground',kind='info'}={}){
  const Swal=lib();
  if(!Swal){await fallback({title,text:truncate(text),kind:'confirm'});return;}
  await Swal.fire({title,text:truncate(text),icon:kind,confirmButtonText:'OK',heightAuto:false});
}
export async function askCliResponse(prompt){
  if(!prompt||!['password','choice','text','unlisted-choice'].includes(prompt.mode))return null;
  const kind=prompt.mode;
  const choices=Array.isArray(prompt.choices)?prompt.choices:[];
  const title=kind==='password'?'Unlock local Preview wallet':kind==='choice'||kind==='unlisted-choice'?'Approve original CLI operation':'Enter contract message';
  const details=kind==='password'?'This password goes only to the paired local CLI process. It is not saved or written to the log. Never enter recovery words.':kind==='choice'?`Allowed numbers: ${choices.join(', ')}. Cancel is 0 when offered. The CLI still validates your answer.`:kind==='unlisted-choice'?'The original CLI did not list its allowed numbers. Review the console and choose carefully.':'This public contract message can be stored on the blockchain. Do not enter any private information.';
  const Swal=lib();
  if(!Swal)return fallback({title,text:details,kind,choices,defaultValue:prompt.defaultValue});
  const config={title,text:details,input:kind==='password'?'password':(kind==='choice'||kind==='unlisted-choice')?'number':'text',
    showCancelButton:true,confirmButtonText:(kind==='choice'||kind==='unlisted-choice')?'Send choice':kind==='password'?'Unlock':'Send message',cancelButtonText:'Cancel',
    allowOutsideClick:false,allowEscapeKey:true,reverseButtons:true,heightAuto:false,
    inputAutoTrim:false,inputAttributes:{autocomplete:'off',spellcheck:'false'},
    inputValidator:value=>{
      if(value===undefined||value===null||String(value).length===0)return 'A response is required.';
      if(kind==='choice'&&(!/^(0|[1-9][0-9]?)$/.test(String(value))||!choices.includes(Number(value))))return `Only ${choices.join(' or ')} is allowed.`;
      if(kind==='unlisted-choice'&&!/^(0|[1-9][0-9]?)$/.test(String(value)))return 'Enter a number from the CLI options.';
    }};
  if(kind==='choice'){
    config.inputAttributes={...config.inputAttributes,min:String(Math.min(...choices)),max:String(Math.max(...choices)),step:'1',inputmode:'numeric'};
    if(prompt.defaultValue!==null)config.inputValue=String(prompt.defaultValue);
  }
  const result=await Swal.fire(config);
  if(!result.isConfirmed)return null;
  const value=String(result.value??'');
  // SweetAlert's DOM is dismissed before the caller sends the value to the PTY.
  return value;
}
export const sweetAlertAvailable=()=>!!lib();
