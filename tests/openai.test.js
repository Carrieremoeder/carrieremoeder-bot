import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/chat.js';
import { setSession } from '../lib/security.js';

test('Azure coach contract and authentication', async t => {
  process.env.BOT_SESSION_SECRET = 'test-secret-'.repeat(4);
  process.env.OPENAI_API_KEY = 'test-only';
  delete process.env.BOT_MODEL;
  process.env.AZURE_OPENAI_API_KEY = 'azure-test';
  delete process.env.AZURE_OPENAI_ENDPOINT;
  delete process.env.AZURE_OPENAI_DEPLOYMENT;
  const token = setSession({ setHeader() {} }, 'TEST-CODE');
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls, upstream;
  async function run(messages, options = {}) {
    calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url, ...init, body: JSON.parse(init.body) });
      if (upstream instanceof Error) throw upstream;
      return new Response(typeof upstream === 'string' ? upstream : JSON.stringify(upstream || { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Ik help je.' }] }] }), { status: options.status || 200 });
    };
    const res = { chunks: [], setHeader() {}, write(chunk) { this.chunks.push(chunk); }, status(n) { this.code = n; return this; }, json(data) { this.data = data; return this; }, end() { this.ended = true; } };
    await handler({ method: 'POST', headers: { host: 'bot.example', origin: options.origin || 'https://bot.example', authorization: options.anonymous ? '' : `Bearer ${token}` }, body: { privacyConfirmed: options.confirmed !== false, messages, stream: options.stream } }, res);
    return res;
  }
  await t.test('text and history reach OpenAI with server instructions, without storage', async () => {
    const res = await run([{ role: 'user', content: 'Hoi' }, { role: 'assistant', content: 'Hallo' }, { role: 'user', content: [{ type: 'text', text: 'Help' }] }]);
    assert.equal(res.code, 200);
    assert.equal(res.data.content[0].text, 'Ik help je.');
    assert.equal(calls[0].url, 'https://carrieremoeder-7227-resource.openai.azure.com/openai/v1/responses');
    assert.equal(calls[0].headers['api-key'], 'azure-test');
    assert.equal(calls[0].body.model, 'gpt-5.6-luna');
    assert.equal(calls[0].body.store, false);
    assert.equal(calls[0].body.reasoning.effort, 'low');
    assert.equal(calls[0].body.max_output_tokens, 3000);
    assert.ok(calls[0].body.instructions.length > 100);
    assert.equal(calls[0].body.input[1].content, 'Hallo');
    assert.equal(calls[0].body.input[2].content[0].type, 'input_text');
  });
  await t.test('coach receives the clarification rule and the original message with the parent’s reply', async () => {
    const original = { role: 'user', content: 'Mijn ex vraagt: Klopt het dat je zei dat ik niet meer bel?' };
    const question = { role: 'assistant', content: 'Deel geen namen. Wat heb je zelf over bellen gezegd?' };
    const reply = { role: 'user', content: 'Ik zei dat het bellen wat later zou worden.' };
    for (const turn of [[original], [original, question, reply], [{ role: 'user', content: 'Mijn ex vraagt of de gymtas morgen mee kan. Ik geef hem mee.' }]]) {
      const res = await run(turn);
      assert.equal(res.code, 200);
      const { instructions, input } = calls[0].body;
      assert.deepEqual(input, turn);
      assert.match(instructions, /Vraag alleen door als[^.]+wezenlijk verandert/);
      assert.match(instructions, /precies één korte, neutrale vraag[^.]+\. Stop daar en wacht op het antwoord/);
      assert.match(instructions, /Na het antwoord[^.]+alle acht onderdelen/);
      assert.doesNotMatch(instructions, /Bij een verduidelijking of gewone vervolgvraag/);
    }
  });
  await t.test('unauthenticated and cross-origin requests never reach AI', async () => {
    assert.equal((await run([{ role: 'user', content: 'Hoi' }], { anonymous: true })).code, 401);
    assert.equal(calls.length, 0);
    assert.equal((await run([{ role: 'user', content: 'Hoi' }], { origin: 'https://other.example' })).code, 403);
    assert.equal(calls.length, 0);
  });
  await t.test('invalid content rejected before AI call', async () => {
    for (const content of [[null], [{ type: 'image', source: { media_type: 'image/png', data: 'YWJj' } }], [{ type: 'image', source: { media_type: 'text/html', data: 'YWJj' } }], {}]) {
      assert.equal((await run([{ role: 'user', content }])).code, 400);
      assert.equal(calls.length, 0);
    }
  });
  await t.test('privacy gate before any AI call', async () => {
    for (const text of ['Piet Jansen heeft ADHD', 'mail: test@example.com', 'mijn ex is veroordeeld', '1234 AB', 'Mijn kind heeft een diagnose']) {
      assert.equal((await run([{role:'user', content:text}])).code,422);
      assert.equal(calls.length,0);
    }
    assert.equal((await run([{role:'assistant',content:'Piet Jansen'},{role:'user',content:'Hoi'}])).code,422);
    assert.equal(calls.length,0);
    assert.equal((await run([{role:'user',content:'Hoi'}],{confirmed:false})).code,422);
    assert.equal(calls.length,0);
  });
  await t.test('stream forwards text only, requires completion and hides upstream errors', async () => {
    const frame = e => 'data: ' + JSON.stringify(e) + '\n\n';
    const delta = { type: 'response.output_text.delta', delta: 'Rustig aan.' };
    upstream = frame({ type: 'response.created' }) + frame(delta) + frame({ type: 'response.completed' });
    let res = await run([{ role: 'user', content: 'Hoi' }], { stream: true });
    assert.equal(calls[0].body.stream, true);
    assert.equal(res.chunks.join(''), frame({ type: 'text', text: 'Rustig aan.' }) + frame({ type: 'done' }));
    assert.ok(res.ended);
    for (const ending of ['', frame({ type: 'error', error: { message: 'private detail' } })]) {
      upstream = frame(delta) + ending;
      res = await run([{ role: 'user', content: 'Hoi' }], { stream: true });
      assert.ok(res.chunks.join('').includes('"type":"error"'));
      assert.ok(!res.chunks.join('').includes('private detail'));
      assert.ok(!res.chunks.join('').includes('"type":"done"'));
    }
  });
  await t.test('upstream errors and empty answers are failures, not saved replies', async () => {
    upstream = { error: { type: 'server_error', message: 'private upstream detail' } };
    const res = await run([{ role: 'user', content: 'Hoi' }], { status: 500 });
    assert.equal(res.code, 502);
    assert.ok(!JSON.stringify(res.data).includes('private'));
    upstream = { status: 'completed', output: [] };
    assert.equal((await run([{ role: 'user', content: 'Hoi' }])).code, 502);
    upstream = new Error('private network detail');
    assert.equal((await run([{ role: 'user', content: 'Hoi' }])).code, 500);
  });
});


test('privacy regression: ordinary context goes only to Azure; direct names do not', async t => {
  process.env.BOT_SESSION_SECRET = 'test-secret-'.repeat(4);
  process.env.AZURE_OPENAI_API_KEY = 'azure-test';
  const token=setSession({setHeader(){}},'TEST-CODE');
  const orig=globalThis.fetch;
  let calls=[];
  t.after(()=>{globalThis.fetch=orig});
  globalThis.fetch=async (url,init)=>{
    calls.push({url,body:JSON.parse(init.body)});
    return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Voorbeeldantwoord'}]}]}),{status:200});
  };
  async function request(messages){
    const res={setHeader(){},status(n){this.code=n;return this;},json(d){this.data=d;return this;},end(){}};
    await handler({method:'POST',headers:{host:'bot.example',origin:'https://bot.example',authorization:'Bearer '+token},body:{privacyConfirmed:true,messages}},res);
    return res;
  }
  assert.equal((await request([{role:'user',content:'Mijn ex dreigt aangifte te doen als ik op 24/12/2026 niet kan wisselen.'},{role:'assistant',content:'Gebruik Grey Rock. Bij ziekte kun je een afspraak verplaatsen.'},{role:'user',content:'Wat kan ik terugsturen?'}])).code,200);
  assert.equal(calls.length,1);
  assert.match(calls[0].url,/^https:\/\/carrieremoeder-7227-resource\.openai\.azure\.com\//);
  assert.equal(calls[0].body.store,false);
  for(const content of ['Je haalt Sophie zelf maar op.','Mijn kind heeft een diagnose gekregen.','Mijn kind zit in therapie.','Mijn ex is veroordeeld.','Stuur naar test@example.com']){
    assert.equal((await request([{role:'user',content}])).code,422,content);
  }
  assert.equal(calls.length,1);
});
