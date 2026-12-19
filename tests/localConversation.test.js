import test from 'node:test';
import assert from 'node:assert/strict';
import { importStorageKey, readEncrypted, writeEncrypted, normalizeConversation, CONVERSATION_KEY, DRAFT_KEY, CONVERSATION_TTL, DRAFT_TTL } from '../src/localConversation.js';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('encrypted history: no plaintext, account binding, correct key, wrong key and expiry',async t=>{
  const storage=memory(), key=await importStorageKey(btoa('a'.repeat(32))), wrong=await importStorageKey(btoa('b'.repeat(32)));
  assert.equal(key.extractable,false);
  const c=normalizeConversation({id:1,title:'Afspraak',date:'19 december 2026',messages:[{role:'user',content:'Fictieve gymtas',display:{image:'discard'}},{role:'user',content:[{type:'image'}]}]});
  assert.equal(c.messages.length,1);
  await writeEncrypted(storage,CONVERSATION_KEY,'first',key,{conversation:c},CONVERSATION_TTL);
  assert.ok(!storage.getItem(CONVERSATION_KEY).includes('gymtas'));
  assert.deepEqual((await readEncrypted(storage,CONVERSATION_KEY,'first',key)).conversation,c);
  assert.equal(await readEncrypted(storage,CONVERSATION_KEY,'second',key),null);
  await writeEncrypted(storage,CONVERSATION_KEY,'first',key,{conversation:c},CONVERSATION_TTL);
  assert.equal(await readEncrypted(storage,CONVERSATION_KEY,'first',wrong),null);
  t.mock.method(Date,'now',()=>1000);
  await writeEncrypted(storage,DRAFT_KEY,'first',key,{text:'Draft'},DRAFT_TTL);
  Date.now.mock.mockImplementation(()=>1000+DRAFT_TTL);
  assert.equal(await readEncrypted(storage,DRAFT_KEY,'first',key),null);
  assert.equal(storage.getItem(DRAFT_KEY),null);
});
test('late async writes cannot resurrect removed records and tampering is rejected',async()=>{
 const storage=memory(),key=await importStorageKey(btoa('a'.repeat(32)));
 let active=true;const pending=writeEncrypted(storage,DRAFT_KEY,'owner',key,{text:'test'},DRAFT_TTL,()=>active);
 active=false;storage.removeItem(DRAFT_KEY);assert.equal(await pending,false);assert.equal(storage.getItem(DRAFT_KEY),null);
 await writeEncrypted(storage,DRAFT_KEY,'owner',key,{text:'test'},DRAFT_TTL);
 const r=JSON.parse(storage.getItem(DRAFT_KEY));r.expires+=1;storage.setItem(DRAFT_KEY,JSON.stringify(r));
 assert.equal(await readEncrypted(storage,DRAFT_KEY,'owner',key),null);
});
