import { clearSession, conversationOwner, conversationStorageKey, createLoginToken, currentSession, issuedAtOfLink, readLoginToken, rememberedSession, restoreSessionToken, sameOrigin, setSession } from '../lib/security.js';
import { currentLoginField, findContact, getContact, normaliseEmail, sendLoginLink, setLinkField } from '../lib/systeme.js';
import { billingContactId, canUseBot, currentStatus, syncStatus } from '../lib/botStatus.js';
import { hasAnswered, saveConsent } from '../lib/consent.js';

// Bij abonnees de status eerst vers ophalen uit Systeme.io (lifetime klanten hebben geen status).
async function freshAccess(contact) {
  if (!contact) return false;
  // Abonnees én gestopte abonnees opnieuw controleren: wie alsnog betaalt, krijgt zo vanzelf weer toegang.
  const linked = billingContactId(contact) !== String(contact.id);
  if (linked || /^(abonnee|gestopt|herroepen)/i.test(currentStatus(contact))) {
    try { contact = await syncStatus(contact); } catch (error) { if (linked) return false; console.error('Bot status:', { status: error?.status || 0 }); }
  }
  return canUseBot(contact);
}

const RESEND_COOLDOWN_MS = 60 * 1000;
const SENT_MESSAGE = 'Als dit e-mailadres toegang heeft tot de Bot, ontvang je binnen een paar minuten een inloglink. Controleer ook je spammap. Geen mail ontvangen? Gebruik het e-mailadres waarmee je de Bot hebt gekocht. Heb je herroepen of opgezegd, dan is je toegang gestopt. Vragen? Mail naar info@meestermasha.nl.';

function publicUrl(req) {
  const configured = process.env.BOT_PUBLIC_URL;
  if (configured) return configured.replace(/\/+$/, '');
  return 'https://' + req.headers.host;
}

// Wie lang ingelogd blijft, wordt bij elk bezoek opnieuw gecontroleerd in Systeme.io:
// is de toegangstag weg (bijvoorbeeld na een terugbetaling), dan vervalt de toegang direct.
async function activeSession(session) {
  if (!session) return null;
  if (!session.remember) return session;
  const id = /^SIO-(\d{1,20})$/.exec(session.code)?.[1];
  if (!id) return null;
  let contact = null;
  try { contact = await getContact(id); } catch (error) { if (error.status !== 404) throw error; }
  return (await freshAccess(contact)) ? session : null;
}

function contactIdOf(session) { return /^SIO-(\d{1,20})$/.exec(session?.code || '')?.[1] || null; }

// Heeft de klant de toestemmingsvraag al beantwoord? Lukt het opvragen niet, dan blokkeren we de klant niet:
// het welkomstscherm vraagt dan alsnog om geen gevoelige gegevens te delen.
async function consentAnswered(session, contact) {
  try {
    if (!contact) { const id = contactIdOf(session); if (!id) return true; contact = await getContact(id); }
    return hasAnswered(contact);
  } catch (error) {
    console.error('Bot consent:', { status: error?.status || 0 });
    return true;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const session = await activeSession(currentSession(req));
      if (!session) return res.status(401).json({ error: 'Log opnieuw in.' });
      return res.status(200).json({ loggedIn: true, conversationOwner: conversationOwner(session.code), storageKey: conversationStorageKey(session.code), consentAnswered: await consentAnswered(session) });
    }
    if (req.method === 'DELETE') { if (!sameOrigin(req)) return res.status(403).end(); clearSession(res); return res.status(204).end(); }
    if (req.method !== 'POST') return res.status(405).end();
    if (!sameOrigin(req)) return res.status(403).end();
    const action = req.body?.action;

    if (action === 'restore') {
      const session = await activeSession(rememberedSession(req));
      if (!session) {
        clearSession(res);
        return res.status(200).json({ loggedIn: false });
      }
      return res.status(200).json({
        loggedIn: true,
        token: restoreSessionToken(session),
        remember: true,
        conversationOwner: conversationOwner(session.code), storageKey: conversationStorageKey(session.code),
        consentAnswered: await consentAnswered(session)
      });
    }

    if (action === 'renew') {
      const session = await activeSession(currentSession(req));
      if (!session) return res.status(401).json({ error: 'Log opnieuw in.' });
      return res.status(200).json({ loggedIn: true, token: setSession(res, session.code, session.remember, false) });
    }

    // Toestemmingsvraag beantwoord (ja of nee); wordt met datum en versie vastgelegd in Systeme.io.
    if (action === 'consent') {
      const session = await activeSession(currentSession(req));
      const id = contactIdOf(session);
      if (!session || !id) return res.status(401).json({ error: 'Log opnieuw in.' });
      if (typeof req.body?.choice !== 'boolean') return res.status(400).json({ error: 'Ongeldige aanvraag.' });
      await saveConsent(id, req.body.choice);
      return res.status(200).json({ saved: true });
    }

    // Stap 1: inloglink aanvragen. Altijd hetzelfde antwoord, zodat niemand kan uitzoeken wie klant is.
    if (action === 'request-link') {
      const email = normaliseEmail(req.body?.email);
      if (!email) return res.status(400).json({ error: 'Vul een geldig e-mailadres in.' });
      const contact = await findContact(email);
      if (contact && await freshAccess(contact)) {
        const recentlySent = Date.now() - issuedAtOfLink(currentLoginField(contact)) < RESEND_COOLDOWN_MS;
        if (!recentlySent) {
          const link = `${publicUrl(req)}/?login=${createLoginToken(contact.id, Date.now(), req.body?.remember === true)}`;
          if (contact.unsubscribed === true) {
            // Geen herinschrijving: alleen een aangevraagde, noodzakelijke servicemail.
            // Bewaar het veld voor dezelfde 60-secondenlimiet als de reguliere route.
            if (!req.transactionalMail) throw new Error('Transactionele mailservice niet beschikbaar');
            await setLinkField(contact, link);
            const result = await req.transactionalMail.sendLoginLink(email, link);
            if (result?.accepted !== true) throw new Error('Transactionele mail niet geaccepteerd');
          } else {
            await sendLoginLink(contact, link);
          }
        }
      }
      return res.status(200).json({ sent: true, message: SENT_MESSAGE });
    }

    // Stap 2: de klant klikt op de link in de mail.
    if (action === 'verify-link') {
      const login = readLoginToken(String(req.body?.token || ''));
      if (!login) return res.status(401).json({ error: 'Deze inloglink is verlopen of ongeldig. Vraag hieronder een nieuwe aan.' });
      let contact = null;
      try { contact = await getContact(login.contactId); } catch (error) { if (error.status !== 404) throw error; }
      if (!(await freshAccess(contact))) return res.status(403).json({ error: 'We vinden geen actieve toegang tot de Bot bij dit account.' });
      return res.status(200).json({ loggedIn: true, token: setSession(res, 'SIO-' + login.contactId, login.remember), remember: login.remember, conversationOwner: conversationOwner('SIO-' + login.contactId), storageKey: conversationStorageKey('SIO-' + login.contactId), consentAnswered: hasAnswered(contact) });
    }

    return res.status(400).json({ error: 'Ongeldige aanvraag.' });
  } catch (error) {
    console.error('Bot session:', { type: error?.name || 'error', status: error?.status || 0 });
    return res.status(503).json({ error: 'Inloggen lukt momenteel niet. Probeer het over een paar minuten opnieuw.' });
  }
}
