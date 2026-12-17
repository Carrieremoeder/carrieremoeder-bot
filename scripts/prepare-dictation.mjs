import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const revision = '64da57285918e20ea79ea5c88eed7197933abaa8';
const files = {
  'config.json': 'd1d347fdb422e6347c2f843a90d375aa67ea3f4b3e20d2c3075f9a9f6243685b',
  'generation_config.json': '3bba359e33fdd6dc1c10f71846a477d339b0242f462f70ea1dd73274caa38d05',
  'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'tokenizer_config.json': '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce',
  'onnx/encoder_model_quantized.onnx': '3e345e977b55620a37c0c2b2af0644e019afdfad562dcf71eb929bb7274285f9',
  'onnx/decoder_model_merged_quantized.onnx': 'a6beb6baabb66f00b6a686d828c95ffca6146d51900cbad0266cad38f64cf861',
};
const cache = 'vendor-base';
const root = 'public/dictation-v2/Xenova/whisper-base';
await rm('public/dictation-v2', {recursive:true, force:true});
await mkdir(root,{recursive:true});
for (const [file, hash] of Object.entries(files)) {
  const local = join(cache,file);
  await mkdir(dirname(local), {recursive:true});
  let bytes;
  try { bytes = await readFile(local); } catch {}
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== hash) {
    const url = 'https://huggingface.co/Xenova/whisper-base/resolve/' + revision + '/' + file;
    const result = spawnSync('curl', ['--fail','--silent','--show-error','--location','--retry','2','--max-time','180',url,'--output',local], {stdio:'inherit'});
    if (result.status !== 0) throw new Error('Modelbestand kon niet worden opgehaald: '+file);
    bytes = await readFile(local);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error('Onverwachte modelinhoud: '+file);
  const target = join(root,file);
  await mkdir(dirname(target),{recursive:true});
  if (file.endsWith('decoder_model_merged_quantized.onnx')) {
    if (bytes.length !== 53707539) throw new Error('Onverwachte modelgrootte');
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

