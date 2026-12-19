import { createHmac, timingSafeEqual } from 'node:crypto';

// Sessies en inloglinks zijn ondertekend met BOT_SESSION_SECRET. Er is geen database nodig:
// de server bewaart geen sessies, geen wachtwoorden en geen klantgegevens.
const TTL = 30 * 60;
// Optionele herstelcookie: zeven dagen, nooit bruikbaar als API-bearer.
export const REMEMBER_TTL = 7 * 24 * 60 * 60;
export const LOGIN_LINK_TTL_MS = 60 * 60 * 1000;
const cookieName = '__Host-cm_bot_remember_v2';
const cookieAttributes = 'HttpOnly; Secure; SameSite=Strict; Path=/';

function secret() {
  const value = process.env.BOT_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('BOT_SESSION_SECRET ontbreekt of is te kort');
  return value;
}
function mac(value) { return createHmac('sha256', secret()).update(value).digest('base64url'); }

export function conversationOwner(code) { return mac('local-conversation:' + code); }
// Domain-separated storage key; never persisted client-side or logged.
export function conversationStorageKey(code) { return mac('local-encrypted-storage-v2:' + code); }

function readSigned(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  const [body, signature] = token.split('.');
  const expected = mac(body);
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(body)}`;
}

export function currentSession(req) {
  const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(req.headers.authorization || '')?.[1];
  return readSession(token);
}

function readSession(token, purpose) {
  if (!token) return null;
  const data = readSigned(token);
  if (!data || data.purpose !== purpose) return null;
  const { code, expires, version } = data;
  const remember = purpose === 'restore-v2';
  // Reject legacy long-lived bearer tokens and old restore-cookie formats.
  if (data.remember === true && !remember) return null;
  if (remember && data.remember !== true) return null;
  const max = (remember ? REMEMBER_TTL : TTL) * 1000;
  if (remember && (!Number.isFinite(data.issued) || data.issued > Date.now() || expires > data.issued + max)) return null;
  return version === 2 && typeof code === 'string' && /^[A-Z0-9-]{4,80}$/.test(code) && Number.isFinite(expires) && expires > Date.now() && expires <= Date.now() + max ? { code, remember, expires } : null;
}
export function currentCode(req) { return currentSession(req)?.code || null; }
export function setSession(res, code, remember = false, writeCookie = true) {
  const now = Date.now();
  // JavaScript receives only a short-lived access token, regardless of opt-in.
  const short = sign({ version: 2, code, expires: now + TTL * 1000 });
  if (!writeCookie) return short;
  if (remember) {
    const cookieToken = sign({ version: 2, code, issued: now, expires: now + REMEMBER_TTL * 1000, purpose: 'restore-v2', remember: true });
    res.setHeader('Set-Cookie', `${cookieName}=${cookieToken}; ${cookieAttributes}; Max-Age=${REMEMBER_TTL}`);
  } else {
    clearSession(res);
  }
  return short;
}
export function rememberedSession(req) {
  const prefix = cookieName + '=';
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  return readSession(cookie?.slice(prefix.length), 'restore-v2');
}
export function restoreSessionToken({ code, expires }) {
  return sign({ version: 2, code, expires: Math.min(expires, Date.now() + TTL * 1000) });
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', `${cookieName}=; ${cookieAttributes}; Max-Age=0`);
}

// Inloglink: bevat alleen het Systeme.io-contactnummer, een tijdstip en de keuze "blijf ingelogd". 1 uur geldig.
export function createLoginToken(contactId, now = Date.now(), remember = false) {
  const payload = { purpose: 'login', cid: String(contactId), iat: now, exp: now + LOGIN_LINK_TTL_MS };
  if (remember) payload.rememberV2 = true;
  return sign(payload);
}
export function readLoginToken(token, now = Date.now()) {
  const data = readSigned(token);
  if (!data || data.purpose !== 'login' || !/^\d{1,20}$/.test(String(data.cid || ''))) return null;
  if (!Number.isFinite(data.exp) || data.exp <= now || data.exp > now + LOGIN_LINK_TTL_MS || !Number.isFinite(data.iat) || data.iat > now || now - data.iat >= LOGIN_LINK_TTL_MS) return null;
  return { contactId: String(data.cid), issuedAt: data.iat, remember: data.rememberV2 === true };
}
// Herroepingslink: bevestigt dat de klant zelf bij dit e-mailadres kan. Bevat het contactnummer,
// het abonnementsnummer en het moment waarop het herroepingsformulier binnenkwam. 7 dagen geldig.
export const HERROEP_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export function createHerroepToken(contactId, subscriptionId, receivedAt = Date.now()) {
  return sign({ purpose: 'herroep', cid: String(contactId), sid: String(subscriptionId), rcv: receivedAt, exp: receivedAt + HERROEP_LINK_TTL_MS });
}
export function readHerroepToken(token, now = Date.now()) {
  const data = readSigned(String(token || ''));
  if (!data || data.purpose !== 'herroep') return null;
  if (!/^\d{1,20}$/.test(String(data.cid || '')) || !/^\d{1,20}$/.test(String(data.sid || ''))) return null;
  if (!Number.isFinite(data.rcv) || !Number.isFinite(data.exp) || data.exp <= now || data.exp > data.rcv + HERROEP_LINK_TTL_MS) return null;
  return { contactId: String(data.cid), subscriptionId: String(data.sid), receivedAt: data.rcv };
}

export function issuedAtOfLink(link) {
  try {
    const token = new URL(link).searchParams.get('login');
    const data = readSigned(token);
    return data?.purpose === 'login' && Number.isFinite(data.iat) ? data.iat : 0;
  } catch { return 0; }
}

export async function requireCode(req, res) {
  const code = currentCode(req);
  if (!code) { res.status(401).json({ error: 'Log opnieuw in.' }); return null; }
  return code;
}
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
