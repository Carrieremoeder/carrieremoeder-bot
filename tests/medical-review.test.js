import test from 'node:test';
import assert from 'node:assert/strict';
import { privacyFinding, suggestPrivateDraft } from '../lib/privacyGuard.js';

const check = content => privacyFinding([{role:'user', content}])?.kind;
const letter = 'Beste ouder,\nDe partner van vader is opgenomen binnen de psychiatrie in verband met psychoses. De kinderen waren erbij toen zij een psychose had.\nHoe geef ik de kinderen ruimte om erover te praten?';

test('local medical preview preserves context, asks for review and stabilises', () => {
  assert.equal(check(letter), 'sensitive');
  const draft = suggestPrivateDraft(letter);
  assert.equal(draft.text, 'Beste ouder,\nDe partner van vader is [medische informatie]. De kinderen waren erbij toen zij een [medische informatie] had.\nHoe geef ik de kinderen ruimte om erover te praten?');
  assert.match(draft.status, /Nog niet verstuurd/);
  assert.doesNotMatch(draft.status, /psychose/i);
  assert.equal(suggestPrivateDraft(draft.text), null);
  assert.equal(check(draft.text), undefined);
  assert.equal(check(letter), 'sensitive');
});

test('one review for combined substitutions, including after an edit', () => {
  const draft = suggestPrivateDraft('Mijn dochter Mila zag een PSYCHOSE. Hoe reageer ik?');
  assert.equal(draft.text, 'Mijn dochter [naam] zag een [medische informatie]. Hoe reageer ik?');
  assert.match(draft.status, /\[naam\]/);
  assert.ok(suggestPrivateDraft(draft.text+' Hij heeft PTSS.'));
  assert.equal(suggestPrivateDraft('Ik haal Mila morgen op.').text, 'Ik haal [naam] morgen op.');
  assert.equal(suggestPrivateDraft('Hoi Mila, gaat de wissel door?'), null);
  assert.equal(suggestPrivateDraft('Het gaat over een afspraak en ziekte.'), null);
});

test('remaining private information stays blocked and safety context is not silently removed', () => {
  for (const [extra, expected] of [['Bel 0612345678.', 'identifier'], ['Piet Jansen komt.', 'identifier'], ['Mail test@example.org.', 'identifier'], ['Hij is veroordeeld.', 'sensitive'], ['Hij slikt medicatie.', 'sensitive'], ['Er is sprake van mishandeling.', 'sensitive']]) {
    const draft = suggestPrivateDraft('Ze had een psychose. '+extra);
    assert.ok(draft.text.endsWith(extra));
    assert.equal(check(draft.text), expected);
  }
  assert.equal(privacyFinding([{role:'user',content:letter},{role:'user',content:'En nu?'}]).index, 0);
});
