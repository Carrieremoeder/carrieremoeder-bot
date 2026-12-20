import test from 'node:test';
import assert from 'node:assert/strict';
import { privacyIssue } from '../lib/privacyGuard.js';

test('coachantwoorden blokkeren een vervolgvraag niet', () => {
  const history = [
    { role: 'user', content: 'Ik heb dit bericht van mijn ex ontvangen: kun je morgen eerder komen?' },
    { role: 'assistant', content: '**Communicatiemethode**\nGrey Rock — neutraal. Bij ziekte kun je kiezen. Dit is communicatiecoaching, geen juridisch of therapeutisch advies.' },
    { role: 'user', content: 'En als mijn ex dan boos wordt?' }
  ];
  assert.equal(privacyIssue(history), false);
});

test('jaartallen zijn geen postcode, echte postcodes en namen wel blokkeren', () => {
  assert.equal(privacyIssue([{ role: 'user', content: 'Sinds de zomer van 2026 is het lastig.' }]), false);
  assert.equal(privacyIssue([{ role: 'user', content: 'Mijn postcode is 1781 AB' }]), true);
  assert.equal(privacyIssue([{ role: 'user', content: 'Jan Jansen zegt dat het niet kan' }]), true);
  assert.equal(privacyIssue([{ role: 'assistant', content: 'Piet Jansen' }]), true);
});

test('feestdagen, zinsbegin en coachkopjes worden niet als naam gezien', () => {
  for (const content of ['Eerste Kerstdag ben ik bij mijn moeder', 'Op Nieuwjaarsdag wil ik de kinderen', 'Goede Vrijdag', 'Hoi Sanne, ik kom morgen']) {
    assert.equal(privacyIssue([{ role: 'user', content }]), false, content);
  }
  assert.equal(privacyIssue([{ role: 'assistant', content: '**Mogelijk Antwoord**\nPrima, tot zaterdag.' }]), false);
  assert.equal(privacyIssue([{ role: 'user', content: 'Op Sanne Jansen kun je niet rekenen' }]), true);
  assert.equal(privacyIssue([{ role: 'user', content: 'Jan de Vries zegt' }]), true);
});

test('instanties en plaatsnamen mogen, volledige namen niet', () => {
  for (const content of ['Wijkteam Den Helder belde', 'Jeugdzorg Noord-Holland', 'GGD Hollands Noorden', 'Ik woon in Den Helder', 'Rechtbank Noord-Holland', 'Gemeente Hollands Kroon']) {
    assert.equal(privacyIssue([{ role: 'user', content }]), false, content);
  }
  for (const content of ['Ik zag Sanne Jansen', 'bij Sanne Jansen', 'Jan de Vries zegt']) {
    assert.equal(privacyIssue([{ role: 'user', content }]), true, content);
  }
});
