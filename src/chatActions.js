// Build the next request without changing the existing conversation until success.
export function lastUserIndex(history) {
  for (let i=history.length-1;i>=0;i--) if(history[i]?.role==='user') return i;
  return -1;
}
export function prepareTurn(history, text, {editIndex=null, regenerate=false}={}) {
  const last=lastUserIndex(history);
  if(regenerate) {
    if(last<0 || history.at(-1)?.role!=='assistant' || !String(history[last].content||'').trim()) return null;
    return history.slice(0,last+1);
  }
  if(!text.trim())return null;
  if(editIndex!==null && (editIndex!==last || last<0))return null;
  return [...(editIndex===null?history:history.slice(0,last)),{role:'user',content:text.trim(),display:text.trim()}];
}
export function copyText(text) {
  return String(text??'').replace(/\*\*(.*?)\*\*/g,'$1').replace(/^#{1,6}\s+/gm,'').trim();
}

export function shouldShowComposer({history=[],input='',selectedSituation=null,loading=false}) {
  return history.length>0 || Boolean(input.trim()) || Boolean(selectedSituation) || loading;
}
