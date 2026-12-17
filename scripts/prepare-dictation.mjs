import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const revision = '5332fcc35e32a33b86612b9a57a89be7906102b1';
const files = {
  'config.json': '2b2e4e519084e0ea028b19b153f95202735a971870d6844aa26e559edd292e94',
  'generation_config.json': '68ac791fcb4999461a313472125042934656240ba1cba7d1c2627fcbb19ac24c',
  'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'tokenizer_config.json': '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce',
  'onnx/encoder_model_quantized.onnx': 'fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e',
  'onnx/decoder_model_merged_quantized.onnx': '6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0',
};
const cache = 'vendor-model';
const root = 'public/dictation-v1/Xenova/whisper-tiny';
await rm('public/dictation-v1', {recursive:true, force:true});
await mkdir(root,{recursive:true});
for (const [file, hash] of Object.entries(files)) {
  const local = join(cache,file);
  await mkdir(dirname(local), {recursive:true});
  let bytes;
  try { bytes = await readFile(local); } catch {}
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== hash) {
    const url = 'https://huggingface.co/Xenova/whisper-tiny/resolve/' + revision + '/' + file;
    const result = spawnSync('curl', ['--fail','--silent','--show-error','--location','--retry','2','--max-time','180',url,'--output',local], {stdio:'inherit'});
    if (result.status !== 0) throw new Error('Modelbestand kon niet worden opgehaald: '+file);
    bytes = await readFile(local);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error('Onverwachte modelinhoud: '+file);
  const target = join(root,file);
  await mkdir(dirname(target),{recursive:true});
  if (file.endsWith('decoder_model_merged_quantized.onnx')) {
    if (bytes.length !== 30727765) throw new Error('Onverwachte modelgrootte');
    const size = 20 * 1024 * 1024;
    for (let i=0, j=0;i<bytes.length;i+=size,j++) await writeFile(target+'.part'+j,bytes.subarray(i,i+size));
  } else await writeFile(target,bytes);
}
const runtime = 'node_modules/@huggingface/transformers/dist';
await mkdir('public/dictation-v1/runtime',{recursive:true});
for (const file of ['ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']) {
  await copyFile(join(runtime,file),join('public/dictation-v1/runtime',file));
}
await copyFile('node_modules/@huggingface/transformers/LICENSE','public/dictation-v1/Transformers-LICENSE.txt');
await writeFile('public/dictation-v1/NOTICE.txt','Transformers.js 3.8.1 (Apache-2.0); Xenova/whisper-tiny (Apache-2.0), model revision '+revision+'; ONNX Runtime (MIT). Model source: https://huggingface.co/Xenova/whisper-tiny/tree/'+revision+'\n');
console.log('Verified local dictation assets prepared');
