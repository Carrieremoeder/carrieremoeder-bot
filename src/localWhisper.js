// Local by default. An explicitly enabled remote transcriber only receives audio after Stop.
export function supportsLocalWhisper() {
  return Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && (window.AudioContext||window.webkitAudioContext) && window.Worker && window.WebAssembly);
}
const MAX_SECONDS=180;
export class LocalWhisperSession {
  constructor(callback, transcribe = null) {
    this.callback=callback;this.closed=false;this.state='preparing';this.transcribe=transcribe;
    if(transcribe){queueMicrotask(()=>{if(!this.closed){this.state='ready';this.emit('ready');}});return;}
    this.worker=new Worker(new URL('./dictation.worker.js',import.meta.url),{type:'module'});
    this.worker.onmessage=({data})=>{
      if(this.closed)return;
      if(data.type==='ready'){this.state='ready';this.emit('ready');}
      if(data.type==='progress'&&this.state==='preparing') this.emit('preparing',data.percent);
      if(data.type==='result'&&this.state==='processing'){this.state='ready';this.emit('result',data.text);}
      if(data.type==='error')this.fail(data.stage);
    };
    this.worker.onerror=()=>this.fail('worker');
    this.worker.postMessage({type:'prepare'});
  }
  emit(state,value){if(!this.closed)this.callback(state,value);}
  async start(){
    if(this.closed||this.state!=='ready')return;
    this.state='requesting';this.emit('requesting');
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      const ctx=new Audio();
      this.context=ctx;
      const resumed=ctx.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
      if(this.closed||this.state!=='requesting'){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;
      await resumed;
      if(this.closed)return;
      if(ctx.state !== 'running') await ctx.resume();
      if(this.closed)return;
      this.samples=new Float32Array(MAX_SECONDS*16000);
      this.length=0;this.carry=0;this.sum=0;this.count=0;
      const source=ctx.createMediaStreamSource(stream), processor=ctx.createScriptProcessor(4096,1,1);
      const muted=ctx.createGain();muted.gain.value=0;
      this.source=source;this.processor=processor;this.muted=muted;
      const ratio=16000/ctx.sampleRate;
      if(!Number.isFinite(ratio)||ratio<=0||ratio>1)throw new Error('Unsupported sample rate');
      processor.onaudioprocess=e=>{
        if(this.closed||this.state!=='recording')return;
        const data=e.inputBuffer.getChannelData(0);
        let power=0;
        for(const sample of data)power+=sample*sample;
        const level=Math.min(1,Math.sqrt(Math.sqrt(power/data.length))*2.2);
        for(let i=0;i<data.length&&this.length<this.samples.length;i++){
          this.sum+=data[i];this.count++;this.carry+=ratio;
          if(this.carry>=1){this.samples[this.length++]=this.sum/this.count;this.sum=0;this.count=0;this.carry-=1;}
        }
        this.emit('level',{level,elapsed:Math.floor(this.length/16000)});
        if(this.length>=this.samples.length)this.limit();
      };
      this.state='recording';this.emit('recording');
      source.connect(processor);processor.connect(muted);muted.connect(ctx.destination);
      this.timer=setTimeout(()=>this.limit(),MAX_SECONDS*1000);
      stream.getAudioTracks().forEach(t=>{t.onended=()=>{if(this.state==='recording')this.limit();};});
    }catch{if(!this.closed)this.fail('microphone');}
  }
  limit(){if(this.transcribe)this.fail('limit');else this.stop();}
  async stop(){
    if(this.closed||this.state!=='recording')return;
    this.state='processing';this.releaseMic();
    const samples=this.samples.slice(0,this.length);this.samples.fill(0);this.samples=null;
    this.emit('processing');
    if(!this.transcribe){this.worker.postMessage({type:'transcribe',samples},[samples.buffer]);return;}
    this.controller=new AbortController();
    const wav=pcmWav(samples);samples.fill(0);
    try{
      const text=await this.transcribe(wav,this.controller.signal);
      if(!this.closed){this.state='ready';this.emit('result',text);}
    }catch{if(!this.closed)this.fail('transcription');}
    finally{wav.fill(0);this.controller=null;}
  }
  releaseMic(){
    clearTimeout(this.timer);
    if(this.processor){this.processor.onaudioprocess=null;try{this.processor.disconnect();}catch{}}
    try{this.source?.disconnect();}catch{}
    try{this.muted?.disconnect();}catch{}
    this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop();});
    this.context?.close().catch(()=>{});
    this.stream=this.context=this.source=this.processor=this.muted=null;
  }
  fail(stage){if(this.closed)return;this.emit('error',stage);this.dispose();}
  dispose(){
    if(this.closed)return;
    this.closed=true;this.releaseMic();
    this.samples?.fill(0);this.samples=null;
    this.controller?.abort();this.worker?.terminate();this.worker=null;
  }
}

// Fixed-format 16 kHz, mono, signed PCM WAV; no metadata.
export function pcmWav(samples){
  const out=new Uint8Array(44+samples.length*2), dv=new DataView(out.buffer);
  const tag=(i,s)=>{for(let j=0;j<s.length;j++)out[i+j]=s.charCodeAt(j);};
  tag(0,'RIFF');dv.setUint32(4,out.length-8,true);tag(8,'WAVE');tag(12,'fmt ');
  dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,16000,true);dv.setUint32(28,32000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);
  tag(36,'data');dv.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]));dv.setInt16(44+i*2,x<0?x*32768:x*32767,true);}
  return out;
}
