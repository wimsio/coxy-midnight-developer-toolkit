import {confirmAction} from './dialogs.mjs';
/**
 * Coxy Midnight Playground: local UI composition ONLY.
 * No additional wallet, prover, signer, compilation or broadcast implementation.
 * File tree and public artifact previews come from allowlisted, paired localhost routes.
 */
const $=id=>document.getElementById(id);
const VIEWS={
  create:{panel:'createStep',title:'Create / Import',eyebrow:'PROJECTS'},
  compile:{panel:'compileStep',title:'Compile & Inspect',eyebrow:'LOCAL COMPACT COMPILER'},
  deploy:{panel:'deployStep',title:'Deploy on Preview',eyebrow:'AUTHORIZED DEPLOYMENT'},
  dapp:{panel:'dappStep',title:'Contract dApp',eyebrow:'INTERACT WITH YOUR CONTRACT'},
  issuer:{panel:'mintStep',title:'Mint & Send CMT',eyebrow:'ISSUER WALLET · GENERATED DAPP'},
  wallet:{panel:null,title:'Wallet',eyebrow:'LOCAL MIDNIGHT WALLET'},
};
const THEME_SET=new Set(['light','dark','orange','green']);
const PANEL_IDS=Object.values(VIEWS).map(x=>x.panel).filter(Boolean);
let initialized=false,callbacks=null,currentView='create',viewedArtifact=null;
let files=[],fileSig='',lastSource='',lastTranscript='',lastNotice='',knownProblems=[];

function setView(view){
  if(!initialized)return;
  if(view==='files'){
    $('studio').classList.remove('sidebar-closed');
    view='code';
  }
  const walletView=view==='wallet';
  // On narrow screens the Explorer is an overlay; do not obscure Wallet controls.
  if(walletView&&window.matchMedia('(max-width:560px)').matches)$('studio').classList.add('sidebar-closed');
  $('ideWalletDashboard').hidden=!walletView;
  $('ideEditorStage').hidden=walletView;
  $('ideGeneratedPreview').hidden=walletView||!viewedArtifact;
  $('ideEditorArea').classList.toggle('wallet-visible',walletView);
  if(view==='code'){
    $('studio').classList.add('tools-closed');
    currentView='code';
  }else{
    const config=VIEWS[view];if(!config)return;
    currentView=view;
    $('studio').classList.toggle('tools-closed',walletView);
    $('ideToolTitle').textContent=config.title;
    $('ideToolEyebrow').textContent=config.eyebrow;
    for(const id of PANEL_IDS){const el=$(id);el.hidden=id!==config.panel;if(config.panel===id)el.open=true;}
  }
  $('ideDappSwitch').hidden=!['dapp','issuer'].includes(currentView);
  for(const node of document.querySelectorAll('[data-pg-view]')){
    const active=node.dataset.pgView===currentView;
    node.classList.toggle('active',active);
    if(node.tagName==='BUTTON')node.setAttribute('aria-pressed',String(active));
  }
  $('ideConnectionStatus').textContent= currentView==='code'?'Source editor':(VIEWS[currentView]?.title||'Local operator');
}
export function showPlaygroundTool(view){setView(view);}

function setTheme(theme){
  if(!THEME_SET.has(theme))return;
  document.body.dataset.theme=theme;
  $('ideTheme').value=theme;
  // Only this non-sensitive appearance string is saved, never wallet/session data.
  try{localStorage.setItem('coxy-playground-theme-v1',theme);}catch{}
}
function startTheme(){let theme='light';try{theme=localStorage.getItem('coxy-playground-theme-v1')||'light';}catch{}setTheme(THEME_SET.has(theme)?theme:'light');}
function syncLineGutter(){
  const text=$('sourceEditor').value;
  if(text===lastSource)return;
  lastSource=text;
  const lines=Math.min((text.match(/\n/g)||[]).length+1,16000);
  const values=new Array(lines);
  for(let i=0;i<lines;i++)values[i]=String(i+1);
  $('ideGutter').textContent=values.join('\n');
}
function sourceVisible(){
  if(currentView==='wallet')setView('code');
  $('ideGeneratedPreview').hidden=true;
  $('ideEditorStage').hidden=false;
  viewedArtifact=null;
  const n=$('projectChoice').value;
  $('ideActivePath').textContent=n?`contract/${n}.compact`:'contract/ — select a file';
}
function hasUnsavedSource(){return Boolean($('saveProject')?.disabled===false&&$('editorState')?.textContent?.includes('Unsaved'));}
async function openTreeFile(file){
  if(!file)return;
  if(hasUnsavedSource()&&file.name!==$('projectChoice').value){
    if(!(await confirmAction('Your Compact editor has unsaved changes. Discard changes and open another project?')))return;
  }
  if(file.kind==='source'){
    if($('projectChoice').value!==file.name||!$('sourceEditor').value)
      await callbacks.openProject(file.name,false);
    sourceVisible();
    $('sourceEditor').focus();
    refreshSelection();return;
  }
  try{
    const data=await callbacks.api('workspace/public-file?name='+encodeURIComponent(file.name)+'&kind='+encodeURIComponent(file.kind));
    viewedArtifact=file;
    $('ideGeneratedPreview').hidden=false;$('ideEditorStage').hidden=true;
    $('ideGeneratedName').textContent=file.path+' · read-only';
    $('ideGeneratedCode').textContent=data.content+(data.truncated?'\n\n[PREVIEW TRUNCATED: view original on workstation]':'');
    $('ideActivePath').textContent=file.path;
    if(data.truncated)callbacks.notice('Read-only artifact preview truncated to 180 KB. Original file remains unchanged.');
    refreshSelection();
  }catch(e){callbacks.notice('Public artifact unavailable: '+e.message);}
}

function makeFolder(parent,label,container,open=true){
  const details=document.createElement('details');details.className='ide-tree-folder';details.open=open;
  const summary=document.createElement('summary');summary.textContent=label;
  const nest=document.createElement('div');nest.className='ide-tree-children';
  details.append(summary,nest);parent.append(details);
  return {node:details,children:nest};
}
function drawTree(entries){
  const parent=$('ideFileTree');parent.replaceChildren();
  if(!entries.length){const p=document.createElement('p');p.className='small';p.textContent='No public source files found. Use New to create a Compact project.';parent.append(p);return;}
  const root={children:new Map(),files:[]};
  for(const f of entries){
    const paths=f.path.split('/');let node=root;
    for(const name of paths.slice(0,-1)){
      if(!node.children.has(name))node.children.set(name,{children:new Map(),files:[]});
      node=node.children.get(name);
    }
    node.files.push(f);
  }
  const selected=viewedArtifact?.path||($('projectChoice').value?`contract/${$('projectChoice').value}.compact`:'');
  function descend(node,container,depth=0){
    const dirs=[...node.children.entries()].sort((a,b)=>{
      if(a[0]==='contract')return -1;if(b[0]==='contract')return 1;
      if(a[0]==='managed')return -1;if(b[0]==='managed')return 1;
      return a[0].localeCompare(b[0]);
    });
    for(const [name,n] of dirs){const folder=makeFolder(container,name+'/',container,depth<2);descend(n,folder.children,depth+1);}
    for(const f of [...node.files].sort((a,b)=>a.path.localeCompare(b.path))){
      const b=document.createElement('button');b.type='button';b.className='ide-tree-file'+(f.path===selected?' selected':'');
      b.setAttribute('role','treeitem');b.title=f.path+(f.kind==='source'?' · editable Compact source':' · public read-only artifact');
      const span=document.createElement('span');span.textContent=f.kind==='source'?'◇':f.path.endsWith('.json')?'{}':'JS';span.className='ide-file-icon';
      const t=document.createElement('span');t.textContent=f.path.split('/').at(-1);
      b.append(span,t);b.addEventListener('click',()=>void openTreeFile(f));container.append(b);
    }
  }
  descend(root,parent);
}
async function fetchFiles(force=false){
  if(!initialized)return;
  try{
    const response=await callbacks.api('workspace/tree');
    const all=Array.isArray(response.files)?response.files:[];
    const fingerprint=JSON.stringify(all.map(f=>f.path));
    if(force||fingerprint!==fileSig){files=all;fileSig=fingerprint;filterTree();}
  }catch(e){if(!files.length){$('ideFileTree').textContent='Local workspace unavailable: '+e.message;}}
}
function filterTree(){
  const q=$('ideFileSearch').value.trim().toLowerCase();
  drawTree(q?files.filter(f=>f.path.toLowerCase().includes(q)):files);
}
function refreshSelection(){
  const q=$('ideFileTree');
  for(const btn of q.querySelectorAll('button.ide-tree-file'))btn.classList.toggle('selected',btn.title.startsWith(viewedArtifact?.path||'\u0000')||(viewedArtifact===null&&btn.title.startsWith('contract/'+$('projectChoice').value+'.compact')));
}

function displayProblems(output){
  if(output===lastTranscript)return;
  lastTranscript=output;
  const rows=String(output||'').split(/\r?\n/);
  const re=/(?:\bERROR\b|\bFAIL(?:ED|URE)?\b|\bWARN(?:ING)?\b|\bBLOCKED\b|\bEXCEPTION\b|\bMISMATCH\b|\bABNORMAL CLOSURE\b|\bNOT FOUND\b)/i;
  knownProblems=rows.filter(line=>re.test(line)).slice(-40);
  const list=$('ideProblemsList');list.replaceChildren();
  if(knownProblems.length){
    for(const line of knownProblems){
      const row=document.createElement('div');row.className='ide-problem-line';
      const severe=/\bERROR\b|\bFAIL\b|\bBLOCKED\b|\bEXCEPTION\b/i.test(line);
      const icon=document.createElement('span');icon.textContent=severe?'✕':'!';icon.className=severe?'ide-error':'ide-warning';
      const val=document.createElement('span');val.textContent=line;
      row.append(icon,val);list.append(row);
    }
  }else list.textContent='No problems detected in the current public CLI output.';
  $('ideProblemCount').textContent=String(knownProblems.length);
}
function showConsole(which){
  $('console').hidden=which!=='output';
  $('ideProblemsPane').hidden=which!=='problems';
  $('ideReceiptsPane').hidden=which!=='receipts';
  for(const b of document.querySelectorAll('[data-pg-console]')){
    const selected=b.dataset.pgConsole===which;b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));
  }
  $('operationPanel').classList.remove('compact');$('dockToggle').textContent='Compact view';$('dockToggle').setAttribute('aria-expanded','true');
  if(which==='output')$('console').scrollTop=$('console').scrollHeight;
}
export function reportPlaygroundNotice(message){
  lastNotice=String(message||'');
  if($('ideFlash'))$('ideFlash').textContent=lastNotice.slice(0,150)||'No local operation running.';
}
export function syncPlayground({projects,selectedName,dirty,active,stage,consoleText}){
  if(!initialized)return;
  if(projects&&Array.isArray(projects)){
    const hint=projects.find(p=>p.name===selectedName);
    $('ideActiveFile').textContent=selectedName?selectedName+'.compact':'No contract open';
    $('ideHeaderProject').textContent=selectedName?`issuer-app / contract / ${selectedName}.compact`:'Workspace · issuer-app';
    $('ideCurrentProject').textContent=selectedName?(selectedName+(hint?.compiledFresh?' · compiled':hint?.compiled?' · rebuild needed':'')):'No active project';
    $('ideDirtyIndicator').textContent=dirty?'● Unsaved':'';
    if(!viewedArtifact)$('ideActivePath').textContent=selectedName?`contract/${selectedName}.compact`:'contract/ — select a file';
    if($('topSave'))$('topSave').disabled=active||!selectedName||Boolean(hint?.lock);
    if($('topCompile'))$('topCompile').disabled=active||!selectedName||Boolean(hint?.lock);
    // Top deploy button opens the deployment checklist rather than blindly submitting.
    if($('topDeploy'))$('topDeploy').disabled=!selectedName;
  }
  syncLineGutter();
  displayProblems(consoleText);
  // Status is rendered independently. Never prepend RUNNING to lastNotice on every poll.
  if($('ideFlash')){
    const status=String(stage||'IDLE');
    $('ideFlash').textContent=active?`Operation: ${status}`:(lastNotice||`Last operation: ${status}`);
  }
}
export function initPlayground({api,openProject,saveProject,compileProject,refresh,notice}){
  if(initialized)return;initialized=true;
  callbacks={api,openProject,saveProject,compileProject,refresh,notice};
  startTheme();$('ideTheme').addEventListener('change',()=>setTheme($('ideTheme').value));
  for(const el of document.querySelectorAll('[data-pg-view]'))el.addEventListener('click',()=>setView(el.dataset.pgView));
  for(const el of document.querySelectorAll('[data-pg-console]'))el.addEventListener('click',()=>showConsole(el.dataset.pgConsole));
  $('ideOpenProblems').addEventListener('click',()=>showConsole('problems'));
  $('ideSidebarNew').addEventListener('click',()=>{setView('create');$('newName').focus();});
  $('ideSidebarRefresh').addEventListener('click',()=>void fetchFiles(true));
  $('ideFileSearch').addEventListener('input',filterTree);
  $('ideCloseTools').addEventListener('click',()=>setView('code'));
  $('ideToggleSidebar').addEventListener('click',()=>$('studio').classList.toggle('sidebar-closed'));
  $('ideToggleTools').addEventListener('click',()=>{
    if($('studio').classList.contains('tools-closed'))setView('compile');else setView('code');
  });
  $('ideActiveFile').addEventListener('click',sourceVisible);
  $('ideBackToSource').addEventListener('click',sourceVisible);
  const source=$('sourceEditor');
  source.addEventListener('input',()=>{syncLineGutter();$('ideDirtyIndicator').textContent='● Unsaved';});
  source.addEventListener('scroll',()=>{$('ideGutter').scrollTop=source.scrollTop;});
  source.addEventListener('keydown',e=>{
    if(e.key==='Tab'&&!e.ctrlKey&&!e.altKey){
      e.preventDefault();
      const a=source.selectionStart,b=source.selectionEnd;
      source.setRangeText('  ',a,b,'end');source.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.ctrlKey&&event.key.toLowerCase()==='s'){
      event.preventDefault();if(!$('saveProject').disabled)void saveProject();
    }
    if(event.ctrlKey&&event.key==='Enter'){
      event.preventDefault();if(!$('compileProject').disabled)void compileProject();
    }
  });
  document.querySelectorAll('[data-pg-action]').forEach(btn=>btn.addEventListener('click',()=>{
    const what=btn.dataset.pgAction;
    if(what==='new'){setView('create');$('newName').focus();}
    if(what==='save'&&!$('saveProject').disabled)void saveProject();
    if(what==='compile'&&!$('compileProject').disabled){setView('compile');void compileProject();}
    if(what==='deploy'){setView('deploy');}
  }));
  // Use source tool rather than a separate project-file rendering engine.
  setView('create');showConsole('output');
  // Console compact view is useful when no operation is running.
  $('operationPanel').classList.add('compact');$('dockToggle').textContent='Expand log';$('dockToggle').setAttribute('aria-expanded','false');
  void fetchFiles(true);
}
export async function refreshPlaygroundTree(){if(initialized)await fetchFiles(true);}
