/** Detect the newest ORIGINAL CLI prompt (only public prompt text, never responses). */
export function classifyPrompt(output,active=false){
  if(!active)return {mode:'none',choices:[]};
  const s=String(output||'').slice(-2400);
  const tail=s.split('\n').slice(-3).join('\n');
  if(/(?:password|passphrase|wallet unlock|secret)\s*(?:\([^)]*\))?\s*:\s*$/i.test(tail))return {mode:'private',choices:[]};
  const last=s.split('\n').filter(x=>x.trim()).at(-1)||'';
  const choicePrompt=/(?:choose|choice|option|action|select)\b[^\n]{0,90}(?:\[\s*\d+\s*\])?\s*:\s*$/i.test(last);
  if(!choicePrompt)return {mode:'private',choices:[]};
  const lines=s.split('\n').slice(-35);
  const choices=[];
  for(const line of lines){
    const m=line.match(/^\s*(\d{1,2})\s*[.)]\s+\S/);
    if(m&&Number(m[1])<=20&&!choices.includes(Number(m[1])))choices.push(Number(m[1]));
  }
  const filtered=choices.sort((a,b)=>a-b);
  if(!filtered.length)return {mode:'private',choices:[]};
  return {mode:'choice',choices:filtered,defaultValue:(last.match(/\[\s*(\d+)\s*\]/)||[])[1]||null};
}
