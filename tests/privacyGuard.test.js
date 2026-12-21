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


test('exported coach conversation can be continued without false name warnings', () => {
  const coach = "**Privacymelding**\nMaak namen en herkenbare details eerst onleesbaar. Dit is communicatiecoaching, geen juridisch advies.\n\n**Analyse**\nJe wilde weten of die gymtas meegaat. Nu ligt er ineens een ander onderwerp op tafel. Daarmee is je vraag nog niet beantwoord.\n\n**Emotie & Afstand**\n🟡 Matig — neem bij geen haast ongeveer 30 minuten afstand. Het verwijt kan ervoor zorgen dat je jezelf wilt verdedigen.\n\n**STOP – KIJK – KIES**\n**STOP:** Leg je telefoon even weg.\n**KIJK:** De praktische vraag gaat nog steeds over die tas.\n**KIES:** Je mag bij je vraag blijven, zonder kerst opnieuw te bespreken.\n\n**Communicatiemethode**\nBIFF — kort, informatief, vriendelijk en duidelijk. Zo houd je het gesprek bij de praktische vraag.\n\n**Voorbeeldreactie**\n“Kun je laten weten of de gymtas morgen meegaat?”\n\n**Herstel & REGIE-check**\nLees je reactie na als de spanning is gezakt. Je hoeft nu geen andere discussie te voeren.\n\n**Leerregel**\nJe hoeft niet op ieder verwijt in te gaan om een praktische vraag te kunnen beantwoorden.";
  const plain = coach.replace(/\*\*(.+?)\*\*/g, '$1');
  for (const content of [coach, plain, 'Mogelijk Antwoord\nPrima, tot zaterdag.', 'Analyse\nKun je dit doen?', 'Voorbeeldreactie\nKun je dit doen?', 'Emotie & Afstand\nMatig — neem afstand.']) {
    assert.equal(privacyIssue([{role:'user',content:'Mijn ex vraagt of ik morgen kan wisselen.'},{role:'assistant',content},{role:'user',content:'Hoe kan ik nu reageren?'}]), false, content);
  }
});
test('imported history still checks actual identifiers, including formatted names', () => {
  for (const content of ['**Sanne Jansen**', 'Analyse\nSanne Jansen belde.', 'Voorbeeldreactie\nMijn postcode is 1781 AB', 'Analyse\nMail naar **voorbeeld@example.nl**.', 'Analyse\nSanne\nJansen belde.', 'Analyse: Sanne Jansen']) {
    assert.equal(privacyIssue([{role:'assistant',content}]), true, content);
  }
  assert.equal(privacyIssue([{role:'user',content:'Analyse\nSanne Jansen belde.'}]), true);
  assert.equal(privacyIssue([{role:'user',content:'Mijn ex heeft ADHD.'}]), true);
});
