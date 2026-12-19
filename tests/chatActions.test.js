import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareTurn,lastUserIndex,copyText} from '../src/chatActions.js';
const history=[{role:'user',content:'Eerst'},{role:'assistant',content:'Antwoord'},{role:'user',content:'Tweede'},{role:'assistant',content:'Oud'}];
test('regenerate reuses just prior user turn and preserves original history',()=>{
 assert.equal(lastUserIndex(history),2);
 assert.deepEqual(prepareTurn(history,'',{regenerate:true}),history.slice(0,3));
 assert.equal(history.length,4);
 assert.equal(prepareTurn([{role:'user',content:'open'}],'',{regenerate:true}),null);
});
test('editing last user turn replaces only that turn and subsequent reply',()=>{
 const next=prepareTurn(history,' Nieuw ',{editIndex:2});
 assert.deepEqual(next.slice(0,2),history.slice(0,2));
 assert.equal(next[2].content,'Nieuw');
 assert.equal(history.at(-1).content,'Oud');
 assert.equal(prepareTurn(history,'Nieuw',{editIndex:0}),null);
});
test('normal send appends, no blank turn; clipboard plain text',()=>{
 assert.equal(prepareTurn(history,'   '),null);
 assert.equal(prepareTurn(history,'Nieuw').length,5);
 assert.equal(copyText('## Reactie\n**Prima.**'),'Reactie\nPrima.');
});

test('composer waits for a choice, but remains available for a chosen or resumed conversation', async () => {
  const {shouldShowComposer}=await import('../src/chatActions.js');
  assert.equal(shouldShowComposer({}),false);
  assert.equal(shouldShowComposer({selectedSituation:{title:'Bericht ontvangen'}}),true);
  assert.equal(shouldShowComposer({input:'Hersteld concept'}),true);
  assert.equal(shouldShowComposer({history:[{role:'user',content:'Hallo'}]}),true);
  assert.equal(shouldShowComposer({loading:true}),true);
});
