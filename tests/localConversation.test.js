import test from 'node:test';
import assert from 'node:assert/strict';
import { readLocalConversation, saveLocalConversation, clearLocalConversation } from '../src/localConversation.js';

test('local history keeps text for one owner and supports deletion and expiry', t => {
  const values = new Map();
  t.mock.method(Date, 'now', () => 1000);
  globalThis.localStorage = {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  t.after(() => { delete globalThis.localStorage; });

  assert.equal(readLocalConversation(), null);
  saveLocalConversation('first', { id: 1, title: 'Afspraak', messages: [
    { role: 'user', content: 'Kan het om drie uur?', display: { image: 'discard' } },
    { role: 'user', content: [{ type: 'image' }] },
  ] });
  assert.deepEqual(readLocalConversation().conversation.messages, [
    { role: 'user', content: 'Kan het om drie uur?' },
  ]);
  clearLocalConversation('second');
  assert.equal(readLocalConversation().owner, 'first');
  clearLocalConversation('first');
  assert.equal(readLocalConversation(), null);

  saveLocalConversation('first');
  Date.now.mock.mockImplementation(() => 1000 + 30 * 24 * 60 * 60 * 1000);
  assert.equal(readLocalConversation(), null);
  assert.equal(values.size, 0);
});
