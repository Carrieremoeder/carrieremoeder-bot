import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRefund, withinWithdrawalPeriod, confirmWithdrawal, previewWithdrawal } from '../lib/herroeping.js';
import { createHerroepToken, readHerroepToken } from '../lib/security.js';
import { canUseBot, syncStatus } from '../lib/botStatus.js';

process.env.SYSTEME_API_KEY = 't';
process.env.MOLLIE_API_KEY = 'live_test';
process.env.BOT_SESSION_SECRET = 'x'.repeat(40);

test('bedenktijd: 14 kalenderdagen na de dag van aankoop', () => {
  const start = new Date('2026-12-01T10:00:00Z');
  assert.equal(withinWithdrawalPeriod(start, new Date('2026-12-01T20:00:00Z')), true);
  assert.equal(withinWithdrawalPeriod(start, new Date('2026-12-15T22:00:00Z')), true);  // 15 dec 23:00 NL
  assert.equal(withinWithdrawalPeriod(start, new Date('2026-12-15T23:30:00Z')), false); // 16 dec NL
  assert.equal(withinWithdrawalPeriod(null, new Date()), false);
});

// De tests gebruiken alleen datums en de bestaande gemockte API's: geen echte abonnementen of betalingen.
const nlDate = date => new Date(date + 'T12:00:00+01:00');
for (const [label, purchase, lastDay, nextDay] of [
  ['zaterdag/kerstweekend', '2026-12-12', '2026-12-28', '2026-12-29'],
  ['eerste kerstdag', '2026-12-11', '2026-12-28', '2026-12-29'],
  ['nieuwjaarsdag plus weekend', '2026-12-18', '2027-01-04', '2027-01-05'],
  ['Good Friday en tweede paasdag', '2027-03-12', '2027-03-30', '2027-03-31'],
  ['Koningsdag', '2027-04-13', '2027-04-28', '2027-04-29'],
  ['Bevrijdingsdag, Hemelvaart en gelijkgestelde dag', '2027-04-21', '2027-05-10', '2027-05-11'],
  ['Hemelvaart en gelijkgestelde dag', '2027-04-22', '2027-05-10', '2027-05-11'],
  ['gelijkgestelde dag 7 mei 2027', '2027-04-23', '2027-05-10', '2027-05-11'],
  ['tweede pinksterdag', '2027-05-03', '2027-05-18', '2027-05-19'],
  ['gelijkgestelde dag 28 april 2028', '2028-04-14', '2028-05-01', '2028-05-02'],
  ['gelijkgestelde dag 26 mei 2028', '2028-05-12', '2028-05-29', '2028-05-30'],
  ['zondag zonder feestdagen', '2027-06-06', '2027-06-21', '2027-06-22'],
  ['werkdag ondanks feestdagen binnen de termijn', '2027-12-15', '2027-12-29', '2027-12-30'],
]) {
  test(`bedenktijd: ${label}`, () => {
    assert.equal(withinWithdrawalPeriod(nlDate(purchase), nlDate(lastDay)), true);
    assert.equal(withinWithdrawalPeriod(nlDate(purchase), nlDate(nextDay)), false);
  });
}

test('verlengde termijn eindigt om Nederlandse middernacht, ook in zomertijd', () => {
  const start = nlDate('2027-04-21');
  assert.equal(withinWithdrawalPeriod(start, new Date('2027-05-10T21:59:59.999Z')), true);
  assert.equal(withinWithdrawalPeriod(start, new Date('2027-05-10T22:00:00Z')), false);
  assert.equal(withinWithdrawalPeriod(start, nlDate('2027-04-20')), false);
  assert.equal(withinWithdrawalPeriod(new Date('invalid'), new Date()), false);
  assert.equal(withinWithdrawalPeriod(start, null), false);
});

test('terugbetaling naar rato van begonnen dagen', () => {
  const start = new Date('2026-12-01T10:00:00Z'); // periode van 31 dagen
  const r = computeRefund(1300, start, new Date('2026-12-05T09:00:00Z'));
  assert.deepEqual(r, { usedDays: 4, periodDays: 31, keepCents: 168, refundCents: 1132 });
  assert.equal(computeRefund(1300, start, new Date('2026-12-01T10:05:00Z')).usedDays, 1);
});

test('herroepingslink is ondertekend en verloopt', () => {
  const t = createHerroepToken(9, 55, Date.now());
  assert.deepEqual(readHerroepToken(t).subscriptionId, '55');
  assert.equal(readHerroepToken(t.slice(0, -2) + 'xx'), null);
  assert.equal(readHerroepToken(t, Date.now() + 8 * 86_400_000), null);
});

function fake({ sub, payment, cancelStatus = 200, refundStatus = 201 }) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url); const m = init.method || 'GET';
    calls.push([m, u.host + u.pathname, init.body ? JSON.parse(init.body) : null]);
    if (u.host === 'api.mollie.com') {
      if (u.pathname === '/v2/payments') return Response.json({ _embedded: { payments: payment ? [payment] : [] }, _links: {} });
      if (/\/refunds$/.test(u.pathname)) return new Response('{}', { status: refundStatus });
    }
    if (u.pathname === '/api/payment/subscriptions') return Response.json({ items: [sub], hasMore: false });
    if (/\/cancel$/.test(u.pathname)) return new Response('{}', { status: cancelStatus });
    if (u.pathname === '/api/contact_fields') return Response.json({ items: [{ slug: 'bot_opzegging' }, { slug: 'bot_status' }] });
    if (u.pathname === '/api/tags') return Response.json({ items: [{ id: 3, name: 'bot-opzegging-handmatig' }], hasMore: false });
    if (u.pathname.startsWith('/api/contacts/')) return new Response('', { status: 200 });
    return new Response('nf', { status: 404 });
  };
  return calls;
}

const start = new Date(Date.now() - 3 * 86_400_000);
const sub = { id: 55, contact: { id: 9 }, status: 'active', createdAt: start.toISOString(), pricePlan: { name: 'Bot abonnement' } };
const payment = { id: 'tr_abc', status: 'paid', createdAt: start.toISOString(), paidAt: start.toISOString(), amount: { value: '13.00', currency: 'EUR' }, amountRefunded: { value: '0.00' }, metadata: { sio_subscription_id: 55 } };
const ref = { contactId: '9', subscriptionId: '55', receivedAt: Date.now() };

test('bevestigen: stopt direct, sluit toegang af en betaalt terug', async () => {
  const calls = fake({ sub, payment });
  const out = await confirmWithdrawal(ref);
  assert.equal(out.ok, true);
  assert.deepEqual(calls.find(c => /\/cancel$/.test(c[1]))[2], { cancel: 'Now' });
  const refund = calls.find(c => /refunds$/.test(c[1]));
  assert.equal(refund[1], 'api.mollie.com/v2/payments/tr_abc/refunds');
  const expected = computeRefund(1300, start, new Date(ref.receivedAt));
  assert.equal(refund[2].amount.value, (expected.refundCents / 100).toFixed(2));
  assert.ok(expected.refundCents > 1000 && expected.refundCents < 1300);
  assert.ok(calls.some(c => c[0] === 'PATCH' && /^herroepen per/.test(c[2].fields[0].value)));
  // Volgorde: eerst stoppen, dan terugbetalen.
  assert.ok(calls.findIndex(c => /\/cancel$/.test(c[1])) < calls.findIndex(c => /refunds$/.test(c[1])));
});

test('automatische verwerking op verlengde termijn rekent vanaf ontvangst, niet verwerking', async () => {
  const purchase = nlDate('2026-12-12');
  const received = nlDate('2026-12-28');
  const extendedSub = { ...sub, createdAt: purchase.toISOString() };
  const extendedPayment = { ...payment, createdAt: purchase.toISOString(), paidAt: purchase.toISOString() };
  const calls = fake({ sub: extendedSub, payment: extendedPayment });
  const result = await confirmWithdrawal({ ...ref, receivedAt: received.getTime() }, nlDate('2026-12-31'));
  const expected = computeRefund(1300, purchase, received);
  assert.equal(result.ok, true);
  assert.equal(result.refundCents, expected.refundCents);
  assert.equal(calls.find(c => /refunds$/.test(c[1]))[2].amount.value, (expected.refundCents / 100).toFixed(2));
});

test('al teruggestort: niet nog een keer', async () => {
  const calls = fake({ sub, payment: { ...payment, amountRefunded: { value: '11.74' } } });
  assert.equal((await previewWithdrawal(ref)).state, 'done');
  const out = await confirmWithdrawal(ref);
  assert.equal(out.already, true);
  assert.ok(!calls.some(c => /refunds$/.test(c[1]) || /\/cancel$/.test(c[1])));
});

test('stoppen mislukt: niets terugbetalen, Masha krijgt melding', async () => {
  const calls = fake({ sub, payment, cancelStatus: 500 });
  const out = await confirmWithdrawal(ref);
  assert.equal(out.ok, false);
  assert.ok(!calls.some(c => /refunds$/.test(c[1])));
  assert.ok(calls.some(c => c[1] === 'api.systeme.io/api/contacts/9/tags' && c[2]?.tagId === 3));
});

test('bedenktijd voorbij: geen actie', async () => {
  const old = new Date(Date.now() - 20 * 86_400_000).toISOString();
  const calls = fake({ sub: { ...sub, createdAt: old }, payment });
  const out = await confirmWithdrawal(ref);
  assert.equal(out.ok, false);
  assert.ok(!calls.some(c => /refunds$/.test(c[1]) || /\/cancel$/.test(c[1])));
});

test('na herroepen geen toegang, ook niet als Systeme nog "actief" meldt', async () => {
  const contact = { id: 9, tags: [{ name: 'Always In Control BOT' }], fields: [{ slug: 'bot_status', value: 'herroepen per 05-12-2026' }] };
  assert.equal(canUseBot(contact), false);
  fake({ sub: { ...sub, createdAt: '2026-12-01T10:00:00Z', status: 'canceled', currentPeriodEnd: '2099-01-01' }, payment });
  const after = await syncStatus(contact);
  assert.equal(canUseBot(after), false);
  // Nieuw abonnement na de herroeping: wel weer toegang.
  fake({ sub: { ...sub, id: 60, createdAt: '2027-02-01T10:00:00Z', status: 'active' }, payment });
  assert.equal(canUseBot(await syncStatus(contact)), true);
});

test('Mollie-nummer wijkt af: betaling gevonden via e-mailadres van de klant', async () => {
  const other = { ...payment, metadata: { sio_subscription_id: 999 }, customerId: 'cst_x' };
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url); const m = init.method || 'GET';
    calls.push([m, u.host + u.pathname]);
    if (u.host === 'api.mollie.com') {
      if (u.pathname === '/v2/payments') return Response.json({ _embedded: { payments: [other] }, _links: {} });
      if (u.pathname === '/v2/customers/cst_x') return Response.json({ email: 'Klant@Voorbeeld.nl' });
    }
    if (u.pathname === '/api/contacts/9') return Response.json({ id: 9, email: 'klant@voorbeeld.nl' });
    if (u.pathname === '/api/payment/subscriptions') return Response.json({ items: [sub], hasMore: false });
    return new Response('nf', { status: 404 });
  };
  const p = await previewWithdrawal(ref);
  assert.equal(p.state, 'ready');
  assert.equal(p.payment.id, 'tr_abc');
});

test('Mollie-nummer wijkt af en ander e-mailadres: niet gevonden', async () => {
  const other = { ...payment, metadata: { sio_subscription_id: 999 }, customerId: 'cst_y' };
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.pathname === '/v2/payments') return Response.json({ _embedded: { payments: [other] }, _links: {} });
    if (u.pathname === '/v2/customers/cst_y') return Response.json({ email: 'iemand@anders.nl' });
    if (u.pathname === '/api/contacts/9') return Response.json({ id: 9, email: 'klant@voorbeeld.nl' });
    if (u.pathname === '/api/payment/subscriptions') return Response.json({ items: [sub], hasMore: false });
    return new Response('nf', { status: 404 });
  };
  assert.equal((await previewWithdrawal(ref)).state, 'no-payment');
});

import { pendingWithdrawal, processDueWithdrawal, markPending } from '../lib/herroeping.js';

test('openstaande herroeping: na 3 dagen automatisch verwerkt, eerder niet', async () => {
  let patches = [];
  fake({ sub, payment });
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => { if ((init.method || 'GET') === 'PATCH') patches.push(JSON.parse(init.body)); return orig(url, init); };
  const rcv = Date.now();
  await markPending('9', '55', rcv);
  const value = patches.find(p => /^herroeping ontvangen/.test(p.fields[0].value)).fields[0].value;
  const pending = pendingWithdrawal({ id: 9, fields: [{ slug: 'bot_opzegging', value }] });
  assert.equal(pending.subscriptionId, '55');
  assert.equal(await processDueWithdrawal(pending, new Date(rcv + 2 * 86_400_000)), 'waiting');
  patches = [];
  assert.equal(await processDueWithdrawal(pending, new Date(rcv + 3 * 86_400_000 + 1000)), 'done');
  assert.ok(patches.some(p => /^Je herroeping is afgerond/.test(p.fields[0].value)));
});
