import { pipeline, env } from '@huggingface/transformers';

const base = '/dictation-v2/';
const modelPath = base + 'Xenova/whisper-base/';
const decoder = modelPath + 'onnx/decoder_model_merged_quantized.onnx';
const permitted = new Set([
  ...['config.json','generation_config.json','preprocessor_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx'].map(x=>modelPath+x),
  ...['ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'].map(x=>base+'runtime/'+x),
]);
const originalFetch = self.fetch.bind(self);
let executing = false;
function fetchStatic(path) {
  return originalFetch(new URL(path,self.location.origin),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
}
// Only the fixed public software/model files may be fetched. This worker never
// receives account credentials and network requests are blocked during inference.
self.fetch = async (input, init={}) => {
  if (executing) throw new Error('Network disabled during transcription');
  const url = new URL(typeof input==='string' || input instanceof URL ? input : input.url,self.location.origin);
  const method = init.method || input?.method || 'GET';
  if(url.origin!==self.location.origin || url.search || url.hash || method.toUpperCase()!=='GET' || init.body) throw new Error('Unapproved dictation request');
  if (url.pathname === decoder || url.pathname===modelPath+'onnx/encoder_model_quantized.onnx') {
    const size=Number(await (await fetchStatic(url.pathname+'.size')).text());
    if(!Number.isSafeInteger(size)||size<=0||size>100000000)throw Error('Invalid size');
    const parts = Array.from({length:Math.ceil(size/(20*1024*1024))},(_,i)=>url.pathname+'.part'+i);
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for(const part of parts) {
            const response = await fetchStatic(part);
            if(!response.ok || !response.body) throw new Error('Modelbestand ontbreekt');
            const reader = response.body.getReader();
            while(true){const {done,value}=await reader.read();if(done)break;controller.enqueue(value);}
          }
          controller.close();
        } catch(e) { controller.error(e); }
      }
    });
    return new Response(stream,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(size)}});
  }
  if(!permitted.has(url.pathname)) return new Response(null,{status:404});
  return fetchStatic(url.pathname);
};
env.allowLocalModels=true;
env.localModelPath=new URL(base,self.location.origin).href;
env.allowRemoteModels=false;
env.useBrowserCache=true;
env.backends.onnx.wasm.wasmPaths=new URL(base+'runtime/',self.location.origin).href;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.proxy=false;
let pipe;
let busy=false;
self.onmessage = async ({data}) => {
  if(busy)return;
  if(data?.type==='prepare') {
    busy=true;
    try {
      pipe=await pipeline('automatic-speech-recognition','Xenova/whisper-base',{device:'wasm',dtype:'q8',local_files_only:true,progress_callback:p=>{
        if(p.status==='progress' && Number.isFinite(p.progress)) self.postMessage({type:'progress',percent:Math.round(p.progress)});
      }});
      self.postMessage({type:'ready'});
    } catch { self.postMessage({type:'error',stage:'prepare'}); }
    finally {busy=false;}
  } else if(data?.type==='transcribe' && pipe && data.samples instanceof Float32Array) {
    busy=true; const samples=data.samples;
    try {
      if(samples.length<1600 || samples.length>16000*180) throw new Error('Invalid recording length');
      executing=true;
      let energy=0; for(let i=0;i<samples.length;i++)energy+=samples[i]*samples[i];
      const rms=Math.sqrt(energy/samples.length);
      if(rms<0.002) {self.postMessage({type:'result',text:''});return;}
      // Lift quiet speech without clipping loud consonants.
      let peak=0;
      for(const v of samples)peak=Math.max(peak,Math.abs(v));
      const gain=Math.max(1,Math.min(8,0.95/peak,0.085/rms));
      if(gain>1)for(let i=0;i<samples.length;i++)samples[i]*=gain;
      const result=await pipe(samples,{language:'nl',task:'transcribe',chunk_length_s:25,stride_length_s:4,return_timestamps:false,do_sample:false,max_new_tokens:280});
      self.postMessage({type:'result',text:typeof result.text==='string'?result.text.trim():''});
    } catch {self.postMessage({type:'error',stage:'transcribe'});}
    finally {samples.fill(0);executing=false;busy=false;}
  }
};
