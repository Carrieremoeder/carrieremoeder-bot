import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privacyIssue } from '../lib/privacyGuard.js';

test('ordinary copied messages about co-parenting pass the existing privacy guard', () => {
  assert.equal(privacyIssue([{role:'user', content:'Ik heb dit bericht van mijn ex ontvangen: zoek het maar uit met wat je van plan bent.'}]), false);
  assert.equal(privacyIssue([{role:'user', content:'Je haalt ons kind zelf maar op.'}]), false);
});
test('identifiers and special-category information remain blocked', () => {
  assert.equal(privacyIssue([{role:'user', content:'Stuur het naar test@example.org.'}]), true);
  assert.equal(privacyIssue([{role:'user', content:'Mijn kind heeft een diagnose gekregen.'}]), true);
});

test('ordinary dates, threat of a complaint and general co-parenting context are not blocked', () => {
  for(const content of [
    'Mijn ex wil de kinderen op 24/12/2026 om 14 uur ophalen.',
    'We hadden in 2026 om de week een wissel.',
    'Mijn ex dreigt aangifte te doen als ik niet akkoord ga.',
    'Hoe reageer ik op een bericht over therapie?',
    'Mijn kind is ziek en ik wil de wissel verplaatsen.',
    'Ik wil grenzen stellen als mijn ex dreigt met Veilig Thuis.',
    'Kan ik zelf kiezen wanneer ik reageer?',
  ]) assert.equal(privacyIssue([{role:'user',content}]),false,content);
});
test('direct identifiers and concrete sensitive facts still block before AI', () => {
  for(const content of [
    'Piet Jansen komt morgen.', '1234 ab', 'Mijn kind heeft ADHD.',
    'Mijn dochter Sophie gaat morgen.', 'Je haalt Sophie zelf maar op.',
    'geboren op 12/01/2017', 'Mijn kind krijgt medicatie.',
    'Mijn ex is veroordeeld.', 'Mijn ex is gearresteerd.',
    'Mijn kind heeft een diagnose gekregen.', 'Mijn ex heeft aangifte gedaan van fraude.',
    'Mijn adres is Dorpstraat 1.', 'Mijn nummer is 0612345678',
  ]) assert.equal(privacyIssue([{role:'user',content}]),true,content);
});
test('likely single-name suggestions stay local and preserve the rest of the text', async () => {
  const {replaceLikelyNames,privacyFinding}=await import('../lib/privacyGuard.js');
  const raw='Je haalt Sophie zelf maar op.';
  assert.equal(replaceLikelyNames(raw),'Je haalt [naam] zelf maar op.');
  assert.equal(privacyIssue([{role:'user',content:replaceLikelyNames(raw)}]),false);
  assert.equal(privacyFinding([{role:'assistant',content:'Gebruik Grey Rock. Bij ziekte kun je een afspraak verplaatsen.'},{role:'user',content:'Dank je, wat stuur ik terug?'}]),null);
});

test('vaste kindletters blijven intact in geplakte appjes en vervolgberichten zonder de privacycontrole te verzwakken', async () => {
  const { suggestPrivateDraft } = await import('../lib/privacyGuard.js');
  const chat = [
    { role: 'user', content: 'Mijn ex: Kind A zei tegen Kind B dat de tas thuis lag.' },
    { role: 'assistant', content: 'Wie heeft de tas nu?' },
    { role: 'user', content: 'Kind B heeft de tas, Kind A neemt hem morgen mee.' },
  ];
  for (const {content} of chat) assert.equal(suggestPrivateDraft(content), null);
  assert.equal(privacyIssue(chat), false);
  assert.equal(privacyIssue([...chat, {role:'user', content:'Kind A is bij Sophie Jansen.'}]), true);
  assert.equal(privacyIssue([...chat, {role:'user', content:'Kind B heeft een diagnose gekregen.'}]), true);
});
