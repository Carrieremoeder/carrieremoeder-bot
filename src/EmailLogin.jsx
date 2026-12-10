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

  const linkStyle = { ...K.tekstCta, textTransform: 'none', letterSpacing: 'normal', fontSize: '13px' };
  const panel = { background: K.kleur.kaartZacht, border: `1px solid ${K.kleur.randVeld}`, padding: '12px 14px', marginBottom: '20px', fontSize: '13px', lineHeight: 1.65, color: K.kleur.tekstZacht };
  return <div style={{ ...g.loginWrap, margin: '40px auto' }}>
    <h1 style={g.loginH}>Always In Control Bot</h1>
    {step === 'email' && <p style={{ margin: '0 0 16px', fontSize: '13px', color: K.kleur.tekstZacht }}>
      Heb je de Bot al? <a href="#inloggen" style={{ ...linkStyle, fontWeight: '700' }}>Direct inloggen ↓</a>
    </p>}
    {step === 'email' && <section aria-labelledby="bot-purchase-heading" style={{ ...panel, background: K.kleur.vlakAccent, borderColor: K.kleur.accentRand, padding: '16px' }}>
      <h2 id="bot-purchase-heading" style={{ ...K.serifKop('26px'), margin: '0 0 6px' }}>Het volgende appje van je ex doen we samen.</h2>
      <p style={{ margin: '0 0 12px' }}>Je ex vraagt hoe laat je de kinderen brengt. En voor je het weet typ je een hele reactie op die ene sneer erboven. Pak de Bot erbij. Samen haal je de afspraak uit het appje. De Bot stelt een antwoord voor en jij kiest wat je stuurt.</p>
      <p style={{ margin: '0 0 12px' }}>Ik heb de Bot gemaakt om je te helpen zoals ik zelf met zo’n appje omga. Daar zit alles in wat ik als familierechtadvocaat, pedagoog én moeder heb geleerd. Het volgende appje hoef je niet alleen uit te puzzelen.</p>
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
      <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.6, color: K.kleur.tekstZacht, margin: '4px 0 16px', cursor: 'pointer' }}>
        <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={loading} style={{ marginTop: '4px', accentColor: K.kleur.tekst }} />
        <span>Blijf ingelogd op dit apparaat (30 dagen). Niet aanvinken op een computer of telefoon die je deelt met anderen.</span>
      </label>
      {error && <p role="alert" style={g.err}>{error}</p>}
      <button type="submit" style={{ ...g.btnP, width: '100%', marginTop: '4px' }} disabled={loading}>{loading ? 'Even wachten…' : 'Stuur mij een inloglink →'}</button>
      <p style={{ fontSize: '12px', color: K.kleur.tekstMeta, marginTop: '14px', lineHeight: 1.7 }}>Je hebt geen wachtwoord nodig. Je ontvangt een link per e-mail waarmee je direct inlogt. De link is 24 uur geldig. Je gesprekken worden nooit bewaard.</p>
    </form>}
    {step === 'sent' && <button type="button" style={{ ...linkStyle, marginTop: '4px' }} onClick={() => { setStep('email'); setMessage(''); }}>← Ander e-mailadres gebruiken</button>}
    <AccountLinks style={{ marginTop: '28px', paddingTop: '14px', borderTop: `1px solid ${K.kleur.randVeld}` }} />
  </div>;
}
