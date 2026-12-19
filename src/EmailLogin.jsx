import { useEffect, useRef, useState } from 'react';
import * as K from './designTokens.js';
import { tabSession } from './browserSession.js';
import AccountLinks from './AccountLinks.jsx';

const BOT_PURCHASE_URL = 'https://www.meestermasha.nl/always-in-control-bot#section-f877cd3a';

// Inloggen zonder wachtwoord: de klant vult zijn e-mailadres in en ontvangt via Systeme.io een inloglink.
export function readAuthReturn(location) {
  const token = new URLSearchParams(location.search).get('login');
  return token ? { loginToken: token } : {};
}

export default function EmailLogin({ api, onLogin, notice, styles: g }) {
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(false);
  const [authReturn] = useState(() => readAuthReturn(window.location));
  const [step, setStep] = useState(authReturn.loginToken ? 'verifying' : 'email');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const verified = useRef(false);

  useEffect(() => {
    if (!authReturn.loginToken || verified.current) return;
    verified.current = true;
    // De inloglink niet in de browsergeschiedenis laten staan.
    const url = new URL(window.location.href);
    url.searchParams.delete('login');
    window.history.replaceState(null, '', url.pathname + url.search);
    tabSession.clear();
    api('session', { method: 'POST', body: JSON.stringify({ action: 'verify-link', token: authReturn.loginToken }) })
      .then(data => { if (data.token) { tabSession.start(data.token, data.remember === true); onLogin(data); } })
      .catch(err => { setStep('email'); setError(err.message || 'Deze inloglink werkt niet meer. Vraag hieronder een nieuwe aan.'); });
  }, [authReturn, api, onLogin]);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setError(''); setMessage('');
    setLoading(true);
    try {
      const data = await api('session', { method: 'POST', body: JSON.stringify({ action: 'request-link', email: email.trim().toLowerCase(), remember }) });
      setStep('sent');
      setMessage(data.message || 'Controleer je inbox en spammap voor je inloglink.');
    } catch (err) { setError(err.message || 'Dit lukt momenteel niet. Probeer het opnieuw.'); }
    finally { setLoading(false); }
  }

  async function restore() {
    setLoading(true); setError('');
    try {
      const data = await api('session', { method: 'POST', body: JSON.stringify({ action: 'restore' }) });
      if (!data.loggedIn || !data.token) { setError('Je bewaarde toegang is verlopen of niet beschikbaar. Vraag een nieuwe inloglink aan.'); return; }
      tabSession.start(data.token); onLogin(data);
    } catch { setError('Verdergaan lukt niet. Vraag een nieuwe inloglink aan.'); }
    finally { setLoading(false); }
  }

  const linkStyle = { ...K.tekstCta, textTransform: 'none', letterSpacing: 'normal', fontSize: '13px' };
  const panel = { background: K.kleur.kaartZacht, border: `1px solid ${K.kleur.randVeld}`, padding: '12px 14px', marginBottom: '20px', fontSize: '13px', lineHeight: 1.65, color: K.kleur.tekstZacht };
  return <div style={{ ...g.loginWrap, margin: '40px auto' }}>
    <h1 style={g.loginH}>Always In Control Bot</h1>
    {step === 'email' && <p style={{ margin: '0 0 16px', fontSize: '13px', color: K.kleur.tekstZacht }}>
      Heb je de Bot al? <a href="#inloggen" style={{ ...linkStyle, fontWeight: '700' }}>Direct inloggen ↓</a>
    </p>}
    {step === 'email' && <section aria-labelledby="bot-purchase-heading" style={{ ...panel, background: K.kleur.vlakAccent, borderColor: K.kleur.accentRand, padding: '16px' }}>
      <h2 id="bot-purchase-heading" style={{ ...K.serifKop('26px'), margin: '0 0 6px' }}>Een appje van je ex. En nu?</h2>
      <p style={{ margin: '0 0 12px' }}>Masha Kager, familierechtadvocaat, pedagoog én gescheiden moeder, hielp al honderden ouders met de communicatie met hun ex. In deze Bot zit de aanpak waarmee ze die ouders begeleidt. Met de Bot heb je haar manier van coachen altijd bij de hand. Je hoeft het niet meer alleen te doen. We doen het samen.</p>
      <a href={BOT_PURCHASE_URL} style={{ ...g.btnP, width: '100%', minHeight: '44px', background: K.kleur.accent, color: K.kleur.opWit, textDecoration: 'none', textTransform: 'none', letterSpacing: 'normal', fontSize: '14px' }}>Bot aanschaffen →</a>
    </section>}
    {notice && <p role="status" style={panel}>{notice}</p>}
    {step === 'verifying' && <p role="status" style={panel}>Je wordt ingelogd…</p>}
    {message && <p role="status" style={panel}>{message}</p>}
    {step === 'email' && <form aria-labelledby="inloggen" onSubmit={submit}>
      <h2 id="inloggen" tabIndex={-1} style={{ ...K.serifKop('26px'), margin: '0 0 6px', scrollMarginTop: '16px' }}>Inloggen bij de Bot</h2>
      <p style={{ margin: '0 0 14px', fontSize: '13px', lineHeight: 1.65, color: K.kleur.tekstZacht }}>Gebruik het e-mailadres waarmee je de Bot hebt gekocht.</p>
      <div style={g.fldGrp}>
        <label htmlFor="login-email" style={g.lbl}>E-mailadres</label>
        <input id="login-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} style={g.inp} value={email} onChange={event => setEmail(event.target.value)} placeholder="jouw@email.nl" disabled={loading} />
      </div>
      <label style={{ display:'flex', alignItems:'flex-start', gap:'10px', fontSize:'13px', lineHeight:1.6, margin:'8px 0 16px' }}>
        <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={loading} />
        <span>Onthoud mijn toegang 7 dagen op dit apparaat. Alleen op je eigen, beveiligde apparaat aanvinken. Dit onthoudt alleen toegang, niet je gesprekken.</span>
      </label>
      {notice && <button type="button" disabled={loading} onClick={restore} style={{ ...g.ghostBtn, marginBottom:'12px' }}>Verdergaan op dit apparaat</button>}
      {error && <p role="alert" style={g.err}>{error}</p>}
      <button type="submit" style={{ ...g.btnP, width: '100%', marginTop: '4px' }} disabled={loading}>{loading ? 'Even wachten…' : 'Stuur mij een inloglink →'}</button>
      <p style={{ fontSize: '12px', color: K.kleur.tekstMeta, marginTop: '14px', lineHeight: 1.7 }}>Je hebt geen wachtwoord nodig. Je ontvangt een link per e-mail waarmee je direct inlogt. De link is 1 uur geldig. Na 30 minuten zonder activiteit wordt je gesprek gesloten. Met onthouden toegang kun je binnen 7 dagen verdergaan zonder een nieuwe e-mail.</p>
    </form>}
    {step === 'sent' && <button type="button" style={{ ...linkStyle, marginTop: '4px' }} onClick={() => { setStep('email'); setMessage(''); }}>← Ander e-mailadres gebruiken</button>}
    <AccountLinks style={{ marginTop: '28px', paddingTop: '14px', borderTop: `1px solid ${K.kleur.randVeld}` }} />
  </div>;
}
