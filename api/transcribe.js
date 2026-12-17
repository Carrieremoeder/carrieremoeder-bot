// Disabled until the exact Azure Speech resource and privacy controls have been verified.
import { currentCode } from '../lib/security.js';

const MAX = 44 + 180 * 16000 * 2;
const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
const reply = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
export function speechConfig(env){
  const region = env.AZURE_SPEECH_REGION;
  return env.BOT_SPEECH_ENABLED === 'true' && env.BOT_SPEECH_PRIVACY_VERIFIED === 'true' &&
    ['westeurope','northeurope'].includes(region) && env.AZURE_SPEECH_KEY
    ? {region,key:env.AZURE_SPEECH_KEY} : null;
}
export function validWav(bytes){
  if(bytes.length<=44||bytes.length>MAX||bytes.length%2) return false;
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tag=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
  return tag(0,'RIFF') && d.getUint32(4,true)===bytes.length-8 && tag(8,'WAVE') &&
    tag(12,'fmt ') && d.getUint32(16,true)===16 && d.getUint16(20,true)===1 &&
    d.getUint16(22,true)===1 && d.getUint32(24,true)===16000 && d.getUint32(28,true)===32000 &&
    d.getUint16(32,true)===2 && d.getUint16(34,true)===16 && tag(36,'data') &&
    d.getUint32(40,true)===bytes.length-44;
}
async function boundedBody(request){
  const reader=request.body?.getReader();
  if(!reader) throw Error('empty');
  const chunks=[];let total=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>MAX){await reader.cancel();throw Error('limit');}
      chunks.push(value);
    }
    const result=new Uint8Array(total);let offset=0;
    for(const c of chunks){result.set(c,offset);offset+=c.byteLength;}
    return result;
  }finally{for(const c of chunks)c.fill(0);reader.releaseLock();}
}
export async function transcribe(request,env,fetcher=fetch){
  const method=request.method;
  if(!['GET','POST'].includes(method))return reply({error:'Ongeldige aanvraag'},405);
  if(method==='POST' && request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Ongeldige aanvraag'},403);
  try{
    if(!currentCode({headers:{authorization:request.headers.get('Authorization')}}))return reply({error:'Log opnieuw in.'},401);
  }catch{return reply({error:'Er ging iets mis.'},500);}
  const config=speechConfig(env);
  if(method==='GET')return reply({enabled:!!config});
  if(!config)return reply({error:'Azure-inspreken is nog niet beschikbaar.'},503);
  if(request.headers.get('Content-Type')!=='audio/wav')return reply({error:'Ongeldig audioformaat'},415);
  if(Number(request.headers.get('Content-Length'))>MAX)return reply({error:'Opname is te lang'},413);
  let bytes;
  try{bytes=await boundedBody(request);}catch{return reply({error:'Ongeldige opname'},400);}
  if(!validWav(bytes)){bytes.fill(0);return reply({error:'Ongeldige opname'},400);}
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  request.signal.addEventListener('abort',cancel,{once:true});
  if(request.signal.aborted)cancel();
  const timer=setTimeout(cancel,55000);
  try{
    const form=new FormData();
    form.append('audio',new Blob([bytes],{type:'audio/wav'}),'voice.wav');
    form.append('definition',JSON.stringify({locales:['nl-NL'],profanityFilterMode:'None'}));
    bytes.fill(0);
    const response=await fetcher(`https://${config.region}.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2025-10-15`,{
      method:'POST',headers:{'Ocp-Apim-Subscription-Key':config.key},body:form,signal:controller.signal,redirect:'error'
    });
    if(!response.ok)return reply({error:'Uitschrijven is tijdelijk niet beschikbaar.'},502);
    const result=await response.json();
    const text=(Array.isArray(result.combinedPhrases)?result.combinedPhrases:[]).map(p=>typeof p.text==='string'?p.text:'').join(' ').trim().slice(0,20000);
    return reply({text});
  }catch{return reply({error:'Uitschrijven is tijdelijk niet beschikbaar.'},502);}
  finally{bytes.fill(0);clearTimeout(timer);request.signal.removeEventListener('abort',cancel);}
}
