import test from 'node:test';
import assert from 'node:assert/strict';
import { createTypewriter } from '../src/typewriter.js';

test('antwoord verschijnt geleidelijk en eindigt volledig', async () => {
  const updates = [];
  const t = createTypewriter(text => updates.push(text));
  t.push('Hallo, ');
  const full = 'Hallo, dit is een rustig antwoord van de coach. '.repeat(5);
  t.push(full.slice(0, 40));
  const result = await t.finish(full);
  assert.equal(result, full);
  assert.equal(updates.at(-1), full);
  assert.ok(updates.length > 10, 'in veel kleine stapjes');
  for (let i = 1; i < updates.length; i++) assert.ok(updates[i].length >= updates[i - 1].length);
});

test('stoppen rondt direct af', async () => {
  const t = createTypewriter(() => {});
  const p = t.finish('x'.repeat(500));
  t.stop();
  assert.equal(await p, 'x'.repeat(500));
});
