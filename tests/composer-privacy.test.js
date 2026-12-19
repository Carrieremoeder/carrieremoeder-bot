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
