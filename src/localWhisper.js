// All microphone data is held in memory; no MediaRecorder blobs, uploads or storage.
export function supportsLocalWhisper() {
  return Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && (window.AudioContext||window.webkitAudioContext) && window.Worker && window.WebAssembly);
}
const MAX_SECONDS=180;
export class LocalWhisperSession {
  constructor(callback) {
    this.callback=callback;this.closed=false;this.state='ready';this.loaded=false;
    this.worker=new Worker(new URL('./dictation.worker.js',import.meta.url),{type:'module'});
    this.worker.onmessage=({data})=>{
      if(this.closed)return;
      if(data.type==='ready'){this.loaded=true;clearTimeout(this.loadTimer);if(this.pending)this.transcribe();}
      if(data.type==='progress'&&this.state==='preparing') this.emit('preparing',data.percent);
      if(data.type==='result'&&this.state==='processing'){this.state='ready';this.emit('result',data.text);}
      if(data.type==='error')this.fail(data.stage);
    };
    this.worker.onerror=()=>this.fail('worker');
    this.worker.postMessage({type:'prepare'});
    this.loadTimer=setTimeout(()=>this.fail('prepare'),180000);
  }
  emit(state,value){if(!this.closed)this.callback(state,value);}
  async start(){
    if(this.closed||this.state!=='ready')return;
    this.state='requesting';this.emit('requesting');
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      const ctx=new Audio();
      this.context=ctx;
      // Start both calls in the tap handler. iOS may suspend audio during permission prompts.
      ctx.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(this.closed||this.state!=='requesting'){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;
      if(ctx.state !== 'running') {
        this.resumeTimer=setTimeout(()=>this.fail('microphone'),8000);
        await ctx.resume();
        clearTimeout(this.resumeTimer);
      }
      if(this.closed)return;
      this.samples=new Float32Array(MAX_SECONDS*16000);
      this.levels=[];this.started=performance.now();this.length=0;this.carry=0;this.sum=0;this.count=0;
      const source=ctx.createMediaStreamSource(stream), processor=ctx.createScriptProcessor(4096,1,1);
      const muted=ctx.createGain();muted.gain.value=0;
      this.source=source;this.processor=processor;this.muted=muted;
      const ratio=16000/ctx.sampleRate;
      if(!Number.isFinite(ratio)||ratio<=0||ratio>1)throw new Error('Unsupported sample rate');
      processor.onaudioprocess=e=>{
        if(this.closed||this.state!=='recording')return;
        clearTimeout(this.frameTimer);
        const data=e.inputBuffer.getChannelData(0);
        let power=0;
        for(const v of data)power+=v*v;
        this.levels.push(Math.min(1,Math.sqrt(Math.sqrt(power/data.length)*4)));
        if(this.levels.length>48)this.levels.shift();
        for(let i=0;i<data.length&&this.length<this.samples.length;i++){
          this.sum+=data[i];this.count++;this.carry+=ratio;
          if(this.carry>=1){this.samples[this.length++]=this.sum/this.count;this.sum=0;this.count=0;this.carry-=1;}
        }
        if(this.length>=this.samples.length)this.stop();
      };
      this.state='recording';this.emit('recording');
      this.frameTimer=setTimeout(()=>this.fail('microphone'),6000);
      source.connect(processor);processor.connect(muted);muted.connect(ctx.destination);
      this.timer=setTimeout(()=>this.stop(),MAX_SECONDS*1000);
      stream.getAudioTracks().forEach(t=>{t.onended=()=>{if(this.state==='recording')this.stop();};});
    }catch{if(!this.closed)this.fail('microphone');}
  }
  stop(){
    if(this.closed||this.state!=='recording')return;
    this.state='processing';this.releaseMic();
    const samples=this.samples.slice(0,this.length);this.samples.fill(0);this.samples=null;
    if(samples.length<1600){samples.fill(0);this.state='ready';this.emit('result','');return;}
    this.pending=samples;
    if(this.loaded)this.transcribe();
    else this.emit('preparing');
  }
  transcribe(){
    const samples=this.pending;this.pending=null;
    this.emit('processing');
    this.worker.postMessage({type:'transcribe',samples},[samples.buffer]);
  }
  releaseMic(){
    clearTimeout(this.timer);clearTimeout(this.resumeTimer);clearTimeout(this.frameTimer);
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
    this.closed=true;clearTimeout(this.loadTimer);this.releaseMic();
    this.pending?.fill(0);this.pending=null;
    this.samples?.fill(0);this.samples=null;
    this.worker.terminate();this.worker=null;
  }
}
