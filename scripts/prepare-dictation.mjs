import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const metadata=spawnSync('curl',['--fail','--silent','--show-error','--location','--retry','2','--max-time','60','https://huggingface.co/api/models/Xenova/whisper-base?blobs=true'],{encoding:'utf8'});
if(metadata.status!==0)throw Error('Model metadata unavailable');
const {sha:revision,siblings}=JSON.parse(metadata.stdout);
if(!/^64da572[a-f0-9]{33}$/.test(revision))throw Error('Review new Whisper revision first');
const files={};
for(const name of ['config.json','generation_config.json','preprocessor_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']){
 const f=siblings.find(x=>x.rfilename===name);
 const hash=f?.lfs?.sha256||f?.blobId;
 if(!hash||![40,64].includes(hash.length))throw Error('Missing checksum '+name);
 files[name]=hash;
}
const digest=(bytes,hash)=>hash.length===64?createHash('sha256').update(bytes).digest('hex'):createHash('sha1').update('blob '+bytes.length+String.fromCharCode(0)).update(bytes).digest('hex');
const cache = 'vendor-model';
const root = 'public/dictation-v2/Xenova/whisper-base';
await rm('public/dictation-v2', {recursive:true, force:true});
await mkdir(root,{recursive:true});
for (const [file, hash] of Object.entries(files)) {
  const local = join(cache,file);
  await mkdir(dirname(local), {recursive:true});
  let bytes;
  try { bytes = await readFile(local); } catch {}
  if (!bytes || digest(bytes,hash) !== hash) {
    const url = 'https://huggingface.co/Xenova/whisper-base/resolve/' + revision + '/' + file;
    const result = spawnSync('curl', ['--fail','--silent','--show-error','--location','--retry','2','--max-time','180',url,'--output',local], {stdio:'inherit'});
    if (result.status !== 0) throw new Error('Modelbestand kon niet worden opgehaald: '+file);
    bytes = await readFile(local);
  }
  if (digest(bytes,hash) !== hash) throw new Error('Onverwachte modelinhoud: '+file);
  const target = join(root,file);
  await mkdir(dirname(target),{recursive:true});
  if (file.endsWith('.onnx')) {
    await writeFile(target+'.size',String(bytes.length));
    const size = 20 * 1024 * 1024;
    for (let i=0, j=0;i<bytes.length;i+=size,j++) await writeFile(target+'.part'+j,bytes.subarray(i,i+size));
  } else await writeFile(target,bytes);
}
const runtime = 'node_modules/@huggingface/transformers/dist';
await mkdir('public/dictation-v2/runtime',{recursive:true});
for (const file of ['ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']) {
  await copyFile(join(runtime,file),join('public/dictation-v2/runtime',file));
}
await copyFile('node_modules/@huggingface/transformers/LICENSE','public/dictation-v2/Transformers-LICENSE.txt');
await writeFile('public/dictation-v2/NOTICE.txt','Transformers.js 3.8.1 (Apache-2.0); Xenova/whisper-base (Apache-2.0), model revision '+revision+'; ONNX Runtime (MIT). Model source: https://huggingface.co/Xenova/whisper-base/tree/'+revision+'\n');
console.log('Verified local dictation assets prepared');
