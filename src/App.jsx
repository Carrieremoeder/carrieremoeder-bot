import { clearLocalConversation, readLocalConversation, saveLocalConversation } from "./localConversation.js";
import { readCoachReply } from "../lib/coachStream.js";
import * as K from "./designTokens.js";
import { useState, useEffect, useRef } from "react";
import { supportsLocalWhisper, LocalWhisperSession } from "./localWhisper.js";
import { tabSession, WARNING_MS } from "./browserSession.js";
import AccountLinks from './AccountLinks.jsx';
import EmailLogin, { readAuthReturn } from "./EmailLogin.jsx";

async function api(path, options = {}) {
  const token = tabSession.token();
  const res = await fetch(`/api/${path}`, { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  if (token && res.status === 401 && tabSession.token() === token) tabSession.clear('expired');
  const data = res.status === 204 ? {} : await res.json();
  if (!res.ok) throw new Error(data.error || "Er ging iets mis.");
  return data;
}

function md(text) {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/^\s*---+\s*$/gm, "")
    .trim().split(/\n\s*\n/)
    .map(part => '<div class="reply-paragraph">' + part
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/^#{1,3} (.+)$/gm, '<strong class="reply-heading">$1</strong>')
      .replace(/\n/g, "<br/>") + '</div>')
    .join("");
}

const C = {
  bg: K.kleur.pagina, white: K.kleur.kaart, dark: K.kleur.tekst,
  terra: K.kleur.accentSteun, border: K.kleur.rand, muted: K.kleur.tekstMeta,
  light: K.kleur.vlakAccent, sidebar: K.kleur.paginaZacht,
};
const g = {
  page: { width: "100%", maxWidth: "100%", minWidth: 0, overflowWrap: "anywhere", fontFamily: K.font.sans, background: C.bg, height: "100dvh", minHeight: "100dvh", color: C.dark, fontSize: "14px", display: "flex", flexDirection: "column", overflow: "hidden" },
  hdr: { borderBottom: `1px solid ${K.kleur.randStructuur}`, padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px 12px", background: C.bg, flexShrink: 0, zIndex: 30 },
  hdrLeft: { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
  brand: { ...K.label, letterSpacing: "0.22em", color: C.dark },
  sub: { ...K.labelKlein, fontSize: "10.5px", fontWeight: "400", letterSpacing: "0.14em", textTransform: "none", whiteSpace: "nowrap" },
  hdrDivider: { width: "1px", height: "26px", background: K.kleur.randStructuur, margin: "0 4px", flexShrink: 0 },
  ghostBtn: { ...K.secundaireKnop, fontSize: "10px", padding: "9px 14px", minHeight: "36px" },
  loginWrap: { width: "100%", maxWidth: "420px", margin: "72px auto", padding: "0 24px" },
  loginH: { ...K.serifKop("36px"), margin: "0 0 10px" },
  loginP: { fontSize: "14px", color: K.kleur.tekstZacht, marginBottom: "36px", lineHeight: 1.75 },
  lbl: { ...K.label, display: "block", marginBottom: "8px" },
  inp: { width: "100%", padding: "12px 14px", fontSize: "14px", border: `1px solid ${K.kleur.randVeld}`, borderRadius: 0, fontFamily: K.font.sans, background: C.white, color: C.dark },
  btnP: K.actieKnop, btnG: K.secundaireKnop,
  err: { fontSize: "13px", color: K.kleur.gevaar, marginTop: "10px", lineHeight: 1.6 },
  fldGrp: { marginBottom: "16px" },
  layout: { minWidth: 0, width: "100%", display: "flex", flex: "1 1 auto", minHeight: 0, position: "relative", overflow: "hidden" },
  sidebar: { width: "240px", minWidth: "240px", borderRight: `1px solid ${K.kleur.randStructuur}`, display: "flex", flexDirection: "column", background: C.sidebar, overflowY: "auto", flexShrink: 0 },
  sideHeader: { ...K.labelKlein, letterSpacing: "0.2em", padding: "20px 16px 8px" },
  newBtn: { ...K.actieKnop, margin: "20px 16px 4px" },
  convItem: active => ({ padding: "12px 16px", background: active ? C.light : "transparent", borderLeft: active ? `3px solid ${K.kleur.accent}` : "3px solid transparent" }),
  convTitle: active => ({ display: "block", width: "100%", background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", fontFamily: K.font.sans, fontSize: "12px", color: active ? K.kleur.accentDiep : K.kleur.tekstZacht, lineHeight: 1.5, fontWeight: active ? "600" : "400", overflowWrap: "anywhere" }),
  convDate: { fontSize: "10px", color: C.muted, marginTop: "6px", display: "flex", justifyContent: "space-between", alignItems: "center" },
  mainArea: { flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" },
  msgs: { padding: "32px", maxWidth: "860px", width: "100%", margin: "0 auto" },
  bubble: role => ({ marginBottom: "16px", display: "flex", flexDirection: "column", alignItems: role === "user" ? "flex-end" : "flex-start" }),
  bLbl: { ...K.labelKlein, marginBottom: "5px" },
  bBody: role => ({ minWidth: 0, maxWidth: role === "assistant" ? "100%" : "85%", padding: "12px 16px", background: role === "user" ? K.kleur.accentVlakLicht : C.white, color: C.dark, fontSize: "14px", lineHeight: 1.55, border: `1px solid ${role === "user" ? K.kleur.accentRandZacht : C.border}`, borderLeft: role === "assistant" ? `2px solid ${K.kleur.accentSteun}` : undefined, overflowWrap: "anywhere" }),
  inputBar: { padding: "18px 32px 16px", maxWidth: "860px", width: "100%", margin: "0 auto" },
  inputBarOuter: { minWidth: 0, maxWidth: "100%", borderTop: `1px solid ${K.kleur.randStructuur}`, background: C.bg, flexShrink: 0 },
  inputRow: { display: "flex", gap: "8px", alignItems: "center", justifyContent: "flex-end", marginTop: "8px" },
  chatTa: { display: "block", width: "100%", minWidth: 0, padding: "12px 14px", fontSize: "14px", border: `1px solid ${K.kleur.randVeld}`, borderRadius: 0, fontFamily: K.font.sans, resize: "none", lineHeight: 1.6, minHeight: "46px", maxHeight: "120px", color: C.dark, background: C.white },
  sendBtn: disabled => ({ ...K.actieKnop, padding: "10px 18px", minHeight: "44px", fontSize: "13px", opacity: disabled ? 0.45 : 1 }),
  attachBtn: active => ({ ...K.secundaireKnop, padding: "10px 14px", minHeight: "44px", fontSize: "13px", background: active ? C.light : "transparent" }),
  dot: delay => ({ display: "inline-block", width: "5px", height: "5px", borderRadius: "50%", background: C.terra, margin: "0 2px", animation: "bounce 1.2s ease-in-out infinite", animationDelay: delay }),
  emptyWrap: { padding: "24px 0 36px", maxWidth: "760px", margin: "0 auto" },
  emptyH: { ...K.serifKop("40px"), margin: "0 0 16px" },
  emptyP: { fontSize: "14px", color: K.kleur.tekstZacht, lineHeight: 1.75, margin: 0, maxWidth: "560px" },
  quickBtns: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "18px", margin: "36px 0 32px" },
  quickBtn: { display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left", padding: "24px 22px", background: C.white, border: `1px solid ${C.border}`, color: C.dark, cursor: "pointer", fontFamily: K.font.sans },
  quickTitle: { fontSize: "15px", fontWeight: 500, lineHeight: 1.4 },
  quickDetail: { fontSize: "13px", color: K.kleur.tekstZacht, lineHeight: 1.6, margin: "10px 0 0" },
};
function BrandHeader({ loggedIn = false, loading = false, sidebarOpen, onMenu, onLogout }) {
  return <header style={g.hdr} className="hdr-bar">
    <div style={g.hdrLeft} className="hdr-brand">
      {loggedIn && <button type="button" style={K.icoonKnop} onClick={onMenu} aria-label="Gesprekkenmenu" aria-expanded={sidebarOpen} aria-controls="gesprekkenmenu">☰</button>}
      <img src="/meester-masha-logo.png" alt="Meester Masha" className="brand-logo" style={{ height: "40px", width: "auto", display: "block", flexShrink: 0 }} />
      <span style={g.hdrDivider} className="hdr-divider" />
      <span style={g.sub} className="hdr-sub">Always In Control Bot</span>
    </div>
    {loggedIn && <button style={g.ghostBtn} onClick={onLogout} disabled={loading}>Uitloggen</button>}
  </header>;
}

const PRIVACY_URL = "https://www.meestermasha.nl/privacybeleid";
const TERMS_URL = "https://www.meestermasha.nl/gebruiksvoorwaarden-bot";

function CrisisNote({ style }) {
  return <p style={{ fontSize: "12px", lineHeight: 1.6, color: K.kleur.tekstZacht, margin: 0, ...style }}>
    <strong>In nood?</strong> Bij acuut gevaar: bel <a href="tel:112">112</a>. Huiselijk geweld of kindermishandeling: Veilig Thuis <a href="tel:08002000">0800-2000</a> (gratis, dag en nacht). Denk je aan zelfdoding: <a href="tel:113">113</a> of <a href="tel:08000113">0800-0113</a>. De Bot is geen hulpdienst.
  </p>;
}

function ConsentScreen({ styles: g, onAnswer, onLogout, saving, error }) {
  const [checked, setChecked] = useState(false);
  const link = { color: K.kleur.tekst, textDecoration: "underline", textUnderlineOffset: "3px" };
  return <div style={{ ...g.loginWrap, maxWidth: "560px", margin: "40px auto" }}>
    <h1 style={{ ...g.loginH, fontSize: "32px" }}>Voordat je begint</h1>
    <div style={{ fontSize: "14px", lineHeight: 1.75, color: K.kleur.tekstZacht }}>
      <p style={{ margin: "0 0 12px" }}><strong>Je praat met een AI-coach.</strong> De Bot is een computerprogramma, geen mens. AI kan fouten maken. De Bot geeft geen juridisch, therapeutisch, psychologisch of medisch advies; jij beslist zelf wat je met een antwoord doet.</p>
      <p style={{ margin: "0 0 12px" }}><strong>Je gesprekken worden niet bewaard.</strong> Je tekst wordt alleen gebruikt om het antwoord te maken. Wil je een gesprek houden, dan kun je het zelf downloaden.</p>
      <p style={{ margin: "0 0 12px" }}><strong>Deel zo min mogelijk.</strong> Vervang namen door bijvoorbeeld "mijn ex" of "onze zoon" en laat adressen, scholen en telefoonnummers weg. Deel geen gevoelige gegevens over je ex, je kinderen of anderen.</p>
      <p style={{ margin: "0 0 16px" }}><strong>Gevoelige gegevens over jezelf.</strong> De Bot vraagt hier nooit om. Deel je toch iets gevoeligs over jezelf, bijvoorbeeld over je gezondheid, dan mag de Bot dat alleen gebruiken met jouw toestemming. Je kunt de Bot ook zonder deze toestemming gebruiken; deel dan geen gevoelige gegevens over jezelf. Je kunt je keuze altijd wijzigen via info@meestermasha.nl.</p>
    </div>
    <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "13px", lineHeight: 1.6, color: K.kleur.tekst, margin: "0 0 16px", cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} disabled={saving} style={{ marginTop: "4px", accentColor: K.kleur.tekst }} />
      <span>Ik geef toestemming dat de Bot gevoelige gegevens die ik zelf over mijzelf deel, gebruikt om mij te coachen. Ze worden niet bewaard.</span>
    </label>
    {error && <p role="alert" style={g.err}>{error}</p>}
    <button type="button" style={{ ...g.btnP, width: "100%" }} disabled={saving} onClick={() => onAnswer(checked)}>{saving ? "Even wachten…" : checked ? "Akkoord, ga verder →" : "Verder zonder toestemming →"}</button>
    <p style={{ fontSize: "12px", color: K.kleur.tekstMeta, marginTop: "14px", lineHeight: 1.7 }}>
      Lees ook de <a href={PRIVACY_URL} target="_blank" rel="noopener" style={link}>privacyverklaring</a> en de <a href={TERMS_URL} target="_blank" rel="noopener" style={link}>gebruiksvoorwaarden</a>.
    </p>
    <CrisisNote style={{ marginTop: "18px" }} />
    <button type="button" style={{ ...g.ghostBtn, marginTop: "18px" }} onClick={onLogout} disabled={saving}>Uitloggen</button>
  </div>;
}

const QUICK_CHOICES = [
  { tint: "#F3ECE1", edge: "#D9CBB4", title: "Ik heb een bericht van mijn ex ontvangen", detail: "Kopieer het bericht (in WhatsApp: lang drukken → Kopiëren) en vervang namen door bijvoorbeeld \"mijn ex\".", draft: "Ik heb dit bericht van mijn ex ontvangen: " },
  { tint: "#F3E9E4", edge: "#D9C3B8", title: "Ik wil zelf een bericht aan mijn ex sturen", detail: "Vind woorden die duidelijk zijn en bij jouw grenzen passen.", draft: "Ik wil zelf een bericht aan mijn ex sturen. Dit wil ik duidelijk maken: " },
  { tint: "#ECEEE6", edge: "#C8CEBD", title: "Ik wil een gesprek voorbereiden", detail: "Bereid een gesprek met je ex voor, zodat je rustig en met regie het gesprek ingaat.", draft: "Ik wil een gesprek met mijn ex voorbereiden. Het gesprek gaat over: " }
];

const speechOptions = { langs: ["nl-NL"], processLocally: true };
function localSpeechEngine() {
  return [window.SpeechRecognition, window.webkitSpeechRecognition].find(S =>
    typeof S === "function" && "processLocally" in S.prototype && typeof S.available === "function");
}

export default function App() {
  const [rememberConversation, setRememberConversation] = useState(false);
  const [storageError, setStorageError] = useState("");
  const conversationOwner = useRef("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [consentNeeded, setConsentNeeded] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [speechStatus, setSpeechStatus] = useState("checking");
  const [speaking, setSpeaking] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  const speechRef = useRef(null);
  const speechScope = useRef(0);
  const whisperRef = useRef(null);
  const [whisperState, setWhisperState] = useState("idle");
  const [waveform, setWaveform] = useState(() => Array(32).fill(0));
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [azureSpeech, setAzureSpeech] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 720);
  const [chatError, setChatError] = useState("");
  const [pendingImg, setPendingImg] = useState(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [sessionNotice, setSessionNotice] = useState("");
  const [lightMode, setLightMode] = useState(false);
  const [idleSeconds, setIdleSeconds] = useState(null);
  const sessionGeneration = useRef(0);
  const chatController = useRef(null);
  const imageReader = useRef(null);
  const endRef = useRef(null);
  const scrollRef = useRef(null);
  const taRef = useRef(null);
  const fileRef = useRef(null);

  function abortSpeech() {
    whisperRef.current?.dispose(); whisperRef.current = null; setWhisperState("idle"); setWaveform(Array(32).fill(0)); setVoiceSeconds(0);
    const r = speechRef.current;
    speechRef.current = null;
    setSpeaking(false); setStopping(false);
    if (!r) return;
    r.onresult = r.onend = r.onerror = null;
    try { r.abort(); } catch { /* Already stopped. */ }
  }

  useEffect(() => {
    if (!loggedIn || consentNeeded) return;
    const scope = ++speechScope.current;
    const S = localSpeechEngine();
    setSpeechStatus("checking"); setSpeechNotice("");
    const fallback = () => supportsLocalWhisper() ? "whisper" : "unsupported";
    setAzureSpeech(false);
    if (supportsLocalWhisper()) {
      setSpeechStatus("whisper");
      api("transcribe").then(data => { if (scope === speechScope.current && !whisperRef.current) setAzureSpeech(data.enabled === true); }).catch(() => {});
    } else if (!S) setSpeechStatus(fallback());
    else Promise.resolve().then(() => S.available(speechOptions)).then(status => {
      if (scope === speechScope.current) setSpeechStatus(status === "available" ? status : status === "downloadable" && typeof S.install === "function" ? status : fallback());
    }).catch(() => { if (scope === speechScope.current) setSpeechStatus(fallback()); });
    const hide = () => { if (document.hidden) abortSpeech(); };
    const leave = () => abortSpeech();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => { ++speechScope.current; abortSpeech(); document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", leave); };
  }, [loggedIn, consentNeeded]);

  async function installSpeech() {
    const S = localSpeechEngine(), scope = speechScope.current;
    if (!S || typeof S.install !== "function" || speechStatus !== "downloadable" || !tabSession.token()) return;
    setSpeechStatus("installing");
    try {
      const installed = await S.install(speechOptions);
      const ready = installed && await S.available(speechOptions) === "available";
      if (scope === speechScope.current && tabSession.token()) setSpeechStatus(ready ? "available" : supportsLocalWhisper() ? "whisper" : "unsupported");
    } catch { if (scope === speechScope.current) setSpeechStatus(supportsLocalWhisper() ? "whisper" : "unsupported"); }
  }

  function prepareWhisper(remote = false) {
    if (whisperRef.current || loading || !tabSession.token() || document.hidden) return;
    setSpeechNotice(""); setWhisperState("preparing");
    try {
      const session = new LocalWhisperSession((state, value) => {
        if (whisperRef.current !== session || !tabSession.token() || document.hidden) return;
        if (state === "level") { setWaveform(old => [...old.slice(1),value.level]); setVoiceSeconds(value.elapsed); return; }
        if (state === "recording") { setWaveform(Array(32).fill(0)); setVoiceSeconds(0); }
        if (state === "result") {
          setWhisperState("ready"); setSpeaking(false); setStopping(false);
          if (value) setInput(prev => prev + (prev && !/\s$/.test(prev) ? " " : "") + value);
          else setSpeechNotice("Ik heb geen duidelijke spraak kunnen herkennen. Probeer het nog een keer.");
        } else if (state === "error") {
          abortSpeech();
          setSpeechNotice(value === "microphone" ? "De microfoon kon niet worden geopend. Controleer je toestemming en probeer opnieuw." : value === "limit" ? "Opname gestopt zonder verzending. Houd de opname korter dan drie minuten." : remote ? "Azure kon de opname niet uitschrijven. Probeer opnieuw of typ je bericht." : "Lokaal inspreken lukt op dit apparaat niet. Je kunt opnieuw proberen of typen; er is geen audio verstuurd.");
        } else {
          setWhisperState(state);
          if (state === "requesting" || state === "recording" || state === "processing") setSpeaking(true);
          if (state === "processing") setStopping(true);
          if (state === "ready") { setSpeaking(false); setStopping(false); }
        }
      }, remote ? async (wav, signal) => {
        const result = await api("transcribe", { method:"POST", headers:{"Content-Type":"audio/wav"}, body:wav, signal });
        return result.text || "";
      } : null);
      whisperRef.current = session;
    } catch { abortSpeech(); setSpeechNotice("Lokaal inspreken is niet beschikbaar. Probeer te typen."); }
  }

  function startSpeech() {
    if (speechRef.current || loading || speechStatus !== "available" || !tabSession.token() || document.hidden) return;
    const S = localSpeechEngine();
    if (!S) return;
    setSpeechNotice("");
    try {
      const r = new S();
      r.processLocally = true;
      if (r.processLocally !== true) throw new Error("Local processing unavailable");
      r.lang = "nl-NL"; r.continuous = true; r.interimResults = false; r.maxAlternatives = 1;
      speechRef.current = r;
      r.onresult = event => {
        if (speechRef.current !== r || !tabSession.token() || document.hidden) return;
        const words = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal && result[0]?.transcript?.trim()) words.push(result[0].transcript.trim());
        }
        if (words.length) setInput(prev => prev + (prev && !/\s$/.test(prev) ? " " : "") + words.join(" "));
      };
      r.onend = () => {
        if (speechRef.current !== r) return;
        speechRef.current = null; setSpeaking(false); setStopping(false);
      };
      r.onerror = () => {
        if (speechRef.current !== r) return;
        abortSpeech(); setSpeechNotice("Inspreken is gestopt. Controleer je microfoontoegang of typ verder.");
      };
      setSpeaking(true); r.start();
    } catch { abortSpeech(); setSpeechNotice("Lokale spraakherkenning is niet beschikbaar. Typ verder of gebruik je apparaattoetsenbord."); }
  }

  function stopSpeech() {
    if (!speechRef.current || stopping) return;
    setStopping(true);
    try { speechRef.current.stop(); } catch { abortSpeech(); }
  }

  useEffect(() => {
    if (!taRef.current) return;
    const t = taRef.current;
    t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 120) + "px";
  }, [input, speaking]);

  useEffect(() => {
    const unsubscribe = tabSession.subscribe(reason => {
      ++speechScope.current; abortSpeech(); setSpeechNotice("");
      sessionGeneration.current += 1;
      chatController.current?.abort();
      imageReader.current?.abort();
      conversationOwner.current = ""; setRememberConversation(false); setStorageError("");
      setLoggedIn(false); setConsentNeeded(false); setConsentError(""); setHistory([]); setConversations([]); setActiveId(null);
      setInput(""); setPendingImg(null); setChatError(""); setLoading(false); setUploadingImg(false); setIdleSeconds(null); setLightMode(false);
      setSessionNotice(reason === 'idle' ? 'Je bent automatisch uitgelogd na 30 minuten zonder activiteit. Log opnieuw in om verder te gaan.' : reason === 'expired' ? 'Je sessie is verlopen. Log opnieuw in om verder te gaan.' : '');
    });
    let cancelled = false;
    if (readAuthReturn(window.location).loginToken) {
      tabSession.clear();
      setChecking(false);
      return unsubscribe;
    }
    const generation = sessionGeneration.current;
    const hadToken = Boolean(tabSession.token());
    const sessionRequest = hadToken
      ? api("session")
      : api("session", { method: "POST", body: JSON.stringify({ action: "restore" }) });
    sessionRequest.then(data => {
      if (cancelled || generation !== sessionGeneration.current || !data.loggedIn) return;
      if (data.token) tabSession.start(data.token, true);
      setConsentNeeded(data.consentAnswered === false);
      restoreConversation(data);
      setLoggedIn(true);
    }).catch(() => {
      if (!cancelled && hadToken && generation === sessionGeneration.current) tabSession.clear('expired');
    }).finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!loggedIn) return;
    let renewedActivity = tabSession.lastActive();
    let renewing = false;
    let lastAttempt = 0;
    let cancelled = false;
    const generation = sessionGeneration.current;
    async function check() {
      const remaining = tabSession.remaining();
      if (!remaining) return;
      setIdleSeconds(remaining <= WARNING_MS ? Math.ceil(remaining / 1000) : null);
      const activity = tabSession.lastActive();
      if (activity > renewedActivity && !renewing && Date.now() - lastAttempt >= 15_000) {
        renewing = true; lastAttempt = Date.now();
        try {
          const data = await api('session', { method: 'POST', body: JSON.stringify({ action: 'renew' }) });
          if (!cancelled && generation === sessionGeneration.current && tabSession.token()) { tabSession.replace(data.token); renewedActivity = activity; }
        } catch { /* Network failures retry while the local idle deadline still applies. */ }
        finally { renewing = false; }
      }
    }
    function activity(event) { if (event.isTrusted && tabSession.touch()) { setIdleSeconds(null); check(); } }
    function wake() { check(); }
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'];
    events.forEach(name => window.addEventListener(name, activity, { passive: true }));
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', wake);
    const timer = window.setInterval(check, 1000);
    check();
    return () => {
      cancelled = true; clearInterval(timer);
      events.forEach(name => window.removeEventListener(name, activity));
      window.removeEventListener('focus', wake); window.removeEventListener('pageshow', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [loggedIn]);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const updateMenu = () => setSidebarOpen(!query.matches);
    query.addEventListener("change", updateMenu);
    return () => query.removeEventListener("change", updateMenu);
  }, []);

  useEffect(() => {
    function escapeMenu(e) { if (e.key === "Escape") setSidebarOpen(false); }
    window.addEventListener("keydown", escapeMenu);
    return () => window.removeEventListener("keydown", escapeMenu);
  }, []);

  useEffect(() => {
    if (history.length) endRef.current?.scrollIntoView({ behavior: "smooth" });
    else scrollRef.current?.scrollTo({ top: 0 });
  }, [history, loading]);

  function restoreConversation(data) {
    conversationOwner.current = data.conversationOwner || "";
    try {
      const saved = readLocalConversation();
      if (!conversationOwner.current || saved?.owner !== conversationOwner.current) return;
      setRememberConversation(true);
      if (saved.conversation) {
        setConversations([saved.conversation]);
        setActiveId(saved.conversation.id);
        setHistory(saved.conversation.messages);
      }
    } catch { setStorageError("Gesprekken bewaren is in deze browser niet beschikbaar."); }
  }

  function toggleRememberConversation(enabled) {
    const owner = conversationOwner.current;
    try {
      if (enabled) {
        const active = conversations.find(conversation => conversation.id === activeId && conversation.messages.length);
        saveLocalConversation(owner, active);
      } else {
        clearLocalConversation(owner);
      }
      setRememberConversation(enabled);
      setStorageError("");
    } catch { setStorageError("De browser kon deze wijziging niet opslaan."); }
  }

  function saveConversations(convs, latestId) {
    if (!tabSession.token()) return;
    setConversations(convs);
    if (!rememberConversation) return;
    const owner = conversationOwner.current;
    try {
      const saved = readLocalConversation();
      if (saved?.owner !== owner) {
        setRememberConversation(false);
        return;
      }
      const latest = convs.find(conversation => conversation.id === (latestId ?? saved.conversation?.id) && conversation.messages.length);
      if (latestId || (!latest && saved.conversation)) saveLocalConversation(owner, latest);
    } catch { setStorageError("Het laatste gesprek kon niet worden bewaard."); }
  }

  function closeMobileMenu() { if (window.innerWidth <= 720) setSidebarOpen(false); }

  function newConversation() {
    if (loading) return;
    abortSpeech(); setSpeechNotice(""); setInput("");
    closeMobileMenu();
    const id = Date.now();
    const conv = { id, title: "Nieuw gesprek", date: new Date().toLocaleDateString("nl-NL"), messages: [] };
    const updated = [conv, ...conversations];
    saveConversations(updated); setActiveId(id); setHistory([]); setPendingImg(null);
  }

  function deleteConversation(id) {
    if (loading) return;
    if (!window.confirm("Dit gesprek nu wissen?")) return;
    if (activeId === id) { abortSpeech(); setSpeechNotice(""); setInput(""); }
    const updated = conversations.filter(c => c.id !== id);
    saveConversations(updated);
    if (activeId === id) { setActiveId(updated[0]?.id || null); setHistory(updated[0]?.messages || []); }
  }

  function loadConversation(conv) { if (loading) return; if (activeId !== conv.id) { abortSpeech(); setSpeechNotice(""); setInput(""); } closeMobileMenu(); setActiveId(conv.id); setHistory(conv.messages || []); setPendingImg(null); }

  function updateCurrentConversation(msgs, id, baseConversations = conversations) {
    const targetId = id || activeId;
    const updated = baseConversations.map(c => {
      if (c.id !== targetId) return c;
      const firstUser = msgs.find(m => m.role === "user");
      const rawText = firstUser ? (typeof firstUser.content === "string" ? firstUser.content : firstUser.display?.text || "Gesprek") : "Gesprek";
      return { ...c, messages: msgs, title: rawText.slice(0, 45) + (rawText.length > 45 ? "..." : "") };
    });
    saveConversations(updated, targetId);
  }

  async function send() {
    if (!tabSession.token()) return;
    const generation = sessionGeneration.current;
    const msg = input.trim();
    if ((!msg && !pendingImg) || loading || speechRef.current || ["requesting","recording","processing"].includes(whisperRef.current?.state)) return;

    let currentId = activeId;
    let currentConvs = conversations;
    if (!currentId) {
      const id = Date.now();
      const conv = { id, title: "Nieuw gesprek", date: new Date().toLocaleDateString("nl-NL"), messages: [] };
      currentConvs = [conv, ...conversations];
      saveConversations(currentConvs);
      setActiveId(id); currentId = id;
    }

    setChatError("");
    setInput("");
    if (taRef.current) taRef.current.style.height = "44px";

    let userContent, displayContent;
    if (pendingImg) {
      userContent = [
        { type: "image", source: { type: "base64", media_type: pendingImg.type, data: pendingImg.base64 } },
        { type: "text", text: msg || "Analyseer dit bericht/screenshot." }
      ];
      displayContent = { text: msg || "Analyseer dit bericht/screenshot.", image: pendingImg.preview };
    } else {
      userContent = msg; displayContent = msg;
    }

    const userMsg = { role: "user", content: userContent, display: displayContent };
    const nh = [...history, userMsg];
    setHistory(nh); setPendingImg(null); setLoading(true);
    const controller = new AbortController();
    chatController.current = controller;

    try {
      const apiMessages = nh.slice(-10).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/chat", { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${tabSession.token()}` }, body: JSON.stringify({ messages: apiMessages, stream: true }) });
      if (generation !== sessionGeneration.current || !tabSession.token()) return;
      if (res.status === 401) { tabSession.clear('expired'); return; }
      const reply = await readCoachReply(res, text => {
        if (generation !== sessionGeneration.current || !tabSession.token()) return;
        setHistory([...nh, { role: "assistant", content: text }]);
      }, meta => { if (meta?.light && generation === sessionGeneration.current) setLightMode(true); });
      if (generation !== sessionGeneration.current || !tabSession.token()) return;
      const newHistory = [...nh, { role: "assistant", content: reply }];
      setHistory(newHistory);
      updateCurrentConversation(newHistory, currentId, currentConvs);
    } catch (e) {
      if (generation !== sessionGeneration.current || !tabSession.token()) return;
      setHistory(history);
      setInput(msg);
      if (pendingImg) setPendingImg(pendingImg);
      setChatError(e.message || "Er ging iets mis. Probeer opnieuw.");
    }
    if (generation === sessionGeneration.current) setLoading(false);
  }

  async function answerConsent(choice) {
    setConsentSaving(true); setConsentError("");
    try { await api("session", { method: "POST", body: JSON.stringify({ action: "consent", choice }) }); setConsentNeeded(false); }
    catch (e) { setConsentError(e.message || "Opslaan lukt niet. Probeer het opnieuw."); }
    finally { setConsentSaving(false); }
  }

  function logout() {
    let notice = "";
    try { clearLocalConversation(conversationOwner.current); }
    catch {
      notice = "De browser kon het bewaarde gesprek niet wissen. Wis de sitegegevens van de Bot in je browser.";
    }
    api("session", { method: "DELETE" }).catch(() => {});
    tabSession.clear();
    if (notice) setSessionNotice(notice);
  }
  // Privacy: het bestand wordt in de browser gemaakt en direct op het apparaat van de gebruiker opgeslagen.
  // Privacy: het bestand wordt alleen in de browser gelezen; er gaat niets naar de server tot de gebruiker verder praat.
  function importConversation(file) {
    if (!file || loading) return;
    abortSpeech(); setSpeechNotice("");
    if (file.size > 300_000) { alert("Dit bestand is te groot. Kies een gesprek dat je uit de Bot hebt gedownload."); return; }
    const reader = new FileReader();
    const generation = sessionGeneration.current;
    reader.onload = e => {
      if (generation !== sessionGeneration.current || !tabSession.token()) return;
      const text = String(e.target.result || "").replace(/\r\n/g, "\n");
      const sep = text.indexOf("────");
      if (!text.startsWith("Always In Control Bot") || sep < 0) { alert("Dit bestand wordt niet herkend. Kies een gesprek dat je met 'Gesprek downloaden' uit de Bot hebt opgeslagen."); return; }
      const msgs = [];
      let current = null;
      for (const line of text.slice(sep).split("\n").slice(1)) {
        if (line === "JIJ:" || line === "ALWAYS IN CONTROL BOT:") {
          if (current && current.content.trim()) msgs.push({ ...current, content: current.content.trim() });
          current = { role: line === "JIJ:" ? "user" : "assistant", content: "" };
        } else if (current) current.content += line + "\n";
      }
      if (current && current.content.trim()) msgs.push({ ...current, content: current.content.trim() });
      const restored = msgs.slice(-60).map(m => m.role === "user" ? { role: "user", content: m.content.slice(0, 20000), display: m.content.slice(0, 20000) } : { role: "assistant", content: m.content.slice(0, 20000) });
      if (!restored.length) { alert("Er staan geen berichten in dit bestand."); return; }
      const id = Date.now();
      const first = restored.find(m => m.role === "user")?.content || "Eerder gesprek";
      const conv = { id, title: "Vervolg: " + first.slice(0, 35) + (first.length > 35 ? "..." : ""), date: new Date().toLocaleDateString("nl-NL"), messages: restored };
      abortSpeech(); setInput(""); saveConversations([conv, ...conversations], id); setActiveId(id); setHistory(restored); closeMobileMenu();
    };
    reader.readAsText(file, "utf-8");
  }

  function downloadConversation() {
    if (!history.length || loading) return;
    const now = new Date();
    const plain = text => String(text || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,6}\s+/gm, "").trim();
    const lines = [
      "Always In Control Bot – Meester Masha",
      "Gesprek van " + now.toLocaleDateString("nl-NL") + " om " + now.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }),
      "",
      "Dit bestand staat alleen op je eigen apparaat. Bewaar het op een veilige plek waar je ex of kinderen niet bij kunnen.",
      "Deze coaching is geen juridisch advies.",
      "",
      "────────────────────────────────────────",
      ""
    ];
    for (const m of history) {
      const display = m.display || m.content;
      const text = m.role === "user" ? (typeof display === "string" ? display : display?.text || "") : (typeof m.content === "string" ? m.content : "");
      lines.push(m.role === "user" ? "JIJ:" : "ALWAYS IN CONTROL BOT:", plain(text), "");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gesprek-always-in-control-bot-" + now.toISOString().slice(0, 10) + ".txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderMessage(m, i) {
    const display = m.display || m.content;
    const isUser = m.role === "user";
    const text = typeof display === "string" ? display : display?.text || "";
    const image = display?.image;
    return (
      <div key={i} style={g.bubble(m.role)}>
        <div style={g.bLbl}>{isUser ? "Jij" : "Always In Control Bot"}</div>
        <div style={g.bBody(m.role)}>
          {image && <img src={image} alt="bijlage" style={{ maxWidth: "180px", maxHeight: "120px", border: "1px solid #eee", display: "block", marginBottom: "8px", borderRadius: "4px" }} />}
          {isUser ? <span>{text}</span> : <div className="coach-answer" dangerouslySetInnerHTML={{ __html: md(typeof m.content === "string" ? m.content : text) }} />}
        </div>
        {!isUser && !(loading && i === history.length - 1) && <button type="button" style={{ ...g.ghostBtn, marginTop: "6px", fontSize: "10px", padding: "4px 8px" }}
          onClick={() => navigator.clipboard?.writeText(typeof m.content === "string" ? m.content : text).then(() => alert("Antwoord gekopieerd."), () => alert("Kopiëren lukt niet. Selecteer de tekst en kopieer handmatig."))}>Kopieer antwoord</button>}
      </div>
    );
  }

  const CSS = `@import url("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500&family=Inter:wght@400;500;600;700&display=swap");
${K.TOKENS_CSS}
*{box-sizing:border-box}html,body,#root{width:100%;min-width:0;margin:0}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{background:var(--vlak-pagina)}
.hdr-brand{max-width:100%}.brand-logo{max-width:100%;object-fit:contain}.coach-answer{min-width:0;max-width:100%;overflow-wrap:anywhere}
button,textarea,input{font:inherit}button:disabled{cursor:default;opacity:.5}
button:not(:disabled):not(.quick-card):hover{background:var(--accent-vlak)}
.quick-card{transition:border-color .18s}.quick-card:hover{border-color:var(--accent-rand)!important}
button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:var(--rand-structuur)}
@keyframes bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-6px)}}
.reply-paragraph + .reply-paragraph{margin-top:7px}.reply-heading{display:inline-block;font-size:14px;line-height:1.5}.reply-paragraph:empty{display:none}
.menu-backdrop{display:none}
@media(max-width:720px){
.hdr-bar{padding:12px max(14px,env(safe-area-inset-right)) 12px max(14px,env(safe-area-inset-left))!important}.hdr-brand{flex:1 1 180px;flex-wrap:wrap;gap:8px!important}
.hdr-sub{font-size:9px!important;white-space:normal!important;overflow-wrap:anywhere}.hdr-divider{display:none!important}
.brand-logo{height:32px!important}.hdr-bar>button{padding:8px!important;font-size:9px!important}
.chat-sidebar{position:absolute;inset:0 auto 0 0;z-index:20;width:min(280px,85vw)!important;min-width:0!important}
.menu-backdrop{display:block;position:absolute;inset:0;background:rgba(28,20,16,.22);border:0;z-index:19}
.chat-messages{padding:24px 18px!important}.welcome{padding:0 0 18px!important}
.welcome h2{font-size:34px!important}.quick-choices{grid-template-columns:1fr!important;gap:8px!important}.quick-card{padding:14px!important}
.composer{padding:14px max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))!important}input,textarea,select{font-size:16px!important}
.composer button{flex-shrink:0}.composer-hints>span{min-width:0;overflow-wrap:anywhere}
.composer-hints{flex-direction:column;gap:5px}.keyboard-hint{display:none}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`;

  if (checking) return <div style={g.page}><style>{CSS}</style><BrandHeader /><p role="status" style={{ padding: "24px", color: C.muted }}>Toegang controleren…</p></div>;
  if (!loggedIn) return (
    <div style={{ ...g.page, overflowY: "auto" }}>
      <style>{CSS}</style>
      <BrandHeader />
      <EmailLogin api={api} styles={g} notice={sessionNotice} onLogin={data => { setSessionNotice(""); restoreConversation(data); setConsentNeeded(data?.consentAnswered === false); setLoggedIn(true); }} />
    </div>
  );
  if (consentNeeded) return (
    <div style={{ ...g.page, overflowY: "auto" }}>
      <style>{CSS}</style>
      <BrandHeader loggedIn={false} />
      <ConsentScreen styles={g} onAnswer={answerConsent} onLogout={logout} saving={consentSaving} error={consentError} />
    </div>
  );

  return (
    <div style={g.page}>
      <style>{CSS}</style>
      <BrandHeader loggedIn sidebarOpen={sidebarOpen} onMenu={() => setSidebarOpen(open => !open)} onLogout={logout} />
      {idleSeconds !== null && <div role="alert" style={{ padding: "12px 18px", background: C.light, borderBottom: `1px solid ${C.border}`, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
        <span>Je wordt over {idleSeconds} seconden automatisch uitgelogd. Niet-verstuurde tekst wordt gewist.</span>
        <button style={g.ghostBtn} onClick={() => { if (tabSession.touch()) setIdleSeconds(null); }}>Ingelogd blijven</button>
        <button style={g.ghostBtn} onClick={logout}>Nu uitloggen</button>
      </div>}

      <div style={g.layout}>
        {sidebarOpen && <button className="menu-backdrop" aria-label="Gesprekkenmenu sluiten" onClick={() => setSidebarOpen(false)} />}
        {sidebarOpen && <aside id="gesprekkenmenu" aria-label="Gesprekken" className="chat-sidebar" style={g.sidebar}>
          <button style={g.newBtn} disabled={loading} onClick={newConversation}>+ Nieuw gesprek</button>
          <div style={g.sideHeader}>Gesprekken</div>
          <div style={{ padding: "0 16px 14px", fontSize: "12px", lineHeight: 1.6 }}>
            {conversationOwner.current && <label style={{ display: "block" }}>
              <input type="checkbox" checked={rememberConversation} onChange={event => toggleRememberConversation(event.target.checked)} />
              {" "}Onthoud mijn laatste gesprek op dit apparaat
            </label>}
            <p style={{ color: C.muted }}>Open bij je volgende bezoek automatisch je laatste gesprek in deze browser. Gebruik dit alleen op je eigen apparaat. Bij uitloggen wordt de lokale kopie gewist.</p>
            {rememberConversation && <button type="button" style={g.ghostBtn} onClick={() => toggleRememberConversation(false)}>Wis lokaal bewaard gesprek</button>}
            {storageError && <p role="status">{storageError}</p>}
          </div>
          {conversations.length === 0 && <div style={{ padding: "10px 16px", fontSize: "12px", color: C.muted }}>Nog geen gesprekken</div>}
          {conversations.map(conv => (
            <div key={conv.id} style={g.convItem(conv.id === activeId)}>
              <button disabled={loading} aria-current={conv.id === activeId ? "page" : undefined} style={g.convTitle(conv.id === activeId)} onClick={() => loadConversation(conv)}>{conv.title}</button>
              <div style={g.convDate}>{conv.date} <button type="button" disabled={loading} aria-label="Gesprek verwijderen" onClick={e => { e.stopPropagation(); deleteConversation(conv.id); }} style={{ border: "none", background: "transparent", color: C.muted, cursor: "pointer", float: "right" }}>Verwijder</button></div>
            </div>
          ))}
          <CrisisNote style={{ padding: "20px 16px 14px", marginTop: "auto", fontSize: "11px", lineHeight: 1.65, borderTop: `1px solid ${K.kleur.randStructuur}` }} />
          <AccountLinks style={{ padding: "0 16px 20px" }} />
        </aside>}

        <main style={g.mainArea}>
          <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: "auto", display: history.length ? "block" : "none" }}>
            <div className="chat-messages" style={g.msgs}>
              {history.map((m, i) => renderMessage(m, i))}
              {loading && history[history.length - 1]?.role !== "assistant" && (
                <div style={g.bubble("assistant")}>
                  <div style={g.bLbl}>Always In Control Bot</div>
                  <div style={g.bBody("assistant")}><span style={g.dot("0s")} /><span style={g.dot("0.2s")} /><span style={g.dot("0.4s")} /></div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          <div style={{ ...g.inputBarOuter, ...(history.length === 0 ? { borderTop: "none", overflowY: "auto", flex: 1, paddingTop: "28px" } : {}) }}>
            <div className="composer" style={g.inputBar}>
              {history.length === 0 && <div className="welcome" style={g.emptyWrap}>
                <h2 style={g.emptyH}>Wat houdt je nu bezig?</h2>
                <p style={g.emptyP}>Kies waar je mee aan de slag wilt, of typ direct je situatie in het tekstvak.</p>
                <div className="quick-choices" style={g.quickBtns}>{QUICK_CHOICES.map(q => (
                  <button type="button" className="quick-card" key={q.title} style={{ ...g.quickBtn, background: q.tint, border: `1px solid ${q.edge}`, borderLeft: `4px solid ${q.edge}` }} onClick={() => { abortSpeech(); setSpeechNotice(""); setInput(q.draft); setTimeout(() => { const t = taRef.current; if (t) { t.focus(); t.setSelectionRange(q.draft.length, q.draft.length); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 120) + "px"; } }, 0); }}>
                    <span style={g.quickTitle}>{q.title}</span>
                    <span style={g.quickDetail}>{q.detail}</span>
                  </button>
                ))}</div>
                <input ref={fileRef} type="file" accept=".txt,text/plain" style={{ display: "none" }} onChange={e => { importConversation(e.target.files?.[0]); e.target.value = ""; }} />
                <p style={{ ...g.emptyP, fontSize: "13px" }}>
                  <button type="button" onClick={() => fileRef.current?.click()} style={{ background: "none", border: "none", padding: 0, color: C.dark, textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer", fontSize: "13px" }}>Verder met een eerder gesprek</button>
                  {" "}· kies een gesprek dat je eerder hebt gedownload.
                </p>
                <p style={{ ...g.emptyP, fontSize: "12px", color: C.muted, marginTop: "14px" }}>Je praat met een AI-coach, niet met een mens; dit is geen juridisch, therapeutisch of medisch advies. Je kunt je gesprek downloaden of ervoor kiezen je laatste gesprek in deze browser te bewaren.</p>
                {!sidebarOpen && <CrisisNote style={{ marginTop: "14px", maxWidth: "560px", fontSize: "12px" }} />}
              </div>}
              {lightMode && <p role="status" style={{ fontSize: "12px", color: K.kleur.tekstZacht, lineHeight: 1.5, margin: "0 0 8px" }}>Je hebt vandaag je berichten met de uitgebreide coach gebruikt. De coach helpt je verder in een lichtere versie. Morgen staat de uitgebreide coach weer voor je klaar.</p>}
              {chatError && <p role="alert" style={g.err}>{chatError} Je bericht staat nog klaar om opnieuw te versturen.</p>}
              <textarea aria-label="Jouw bericht" ref={taRef} style={{ ...g.chatTa, ...(history.length === 0 ? { minHeight: "110px" } : {}) }} value={input}
                onChange={e => { setInput(e.target.value); if (taRef.current) { taRef.current.style.height = "auto"; taRef.current.style.height = Math.min(taRef.current.scrollHeight, 120) + "px"; } }}
                enterKeyHint="enter"
                placeholder="Plak hier het bericht van je ex, of beschrijf de situatie..." rows={1} />
              {whisperState === "recording" && <div style={{marginTop:10,padding:12,background:K.kleur.vlakAccent,border:`1px solid ${K.kleur.randVeld}`,borderRadius:12}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:12,color:K.kleur.accent}}><span><span style={{color:K.kleur.gevaar}}>●</span> Opname actief</span><span style={{fontVariantNumeric:"tabular-nums"}}>{Math.floor(voiceSeconds/60)}:{String(voiceSeconds%60).padStart(2,"0")}</span></div>
                <div aria-label="Geluidsniveau van microfoon" style={{display:"flex",alignItems:"center",gap:3,height:42,margin:"6px 0"}}>{waveform.map((level,i)=><span key={i} style={{flex:1,minWidth:1,height:3+level*35,borderRadius:3,background:K.kleur.accent,transition:"height 70ms linear",opacity:.45+i/64}} />)}</div>
                <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><button type="button" style={g.attachBtn(false)} onClick={abortSpeech}>Annuleren</button><button type="button" style={g.sendBtn(false)} onClick={() => whisperRef.current?.stop()}>■ Stop en schrijf uit</button></div>
              </div>}
              <div style={{ ...g.inputRow, flexWrap: "wrap", justifyContent: "space-between" }}>
                {speechStatus === "available" && <button type="button" aria-pressed={speaking} style={g.attachBtn(speaking)} onClick={speaking ? stopSpeech : startSpeech} disabled={loading || stopping}>{stopping ? "Afronden…" : speaking ? "Stop inspreken" : "🎙 Inspreken"}</button>}
                {speechStatus === "downloadable" && <button type="button" style={g.attachBtn(false)} onClick={installSpeech} disabled={loading}>Inspreken instellen</button>}
                {speechStatus === "installing" && <span role="status" style={{ fontSize: "12px", color: C.muted }}>Lokaal taalpakket installeren…</span>}
                {speechStatus === "whisper" && <>
                  {whisperState === "idle" && <button type="button" style={g.attachBtn(false)} onClick={() => prepareWhisper(azureSpeech)} disabled={loading}>{azureSpeech ? "🎙 Inspreken via Azure voorbereiden" : "🎙 Inspreken instellen"}</button>}
                  {whisperState === "ready" && <button type="button" style={g.attachBtn(false)} onClick={() => whisperRef.current?.start()} disabled={loading}>🎙 Inspreken</button>}
                  {["preparing","requesting","processing"].includes(whisperState) && <button type="button" style={g.attachBtn(false)} onClick={abortSpeech}>Annuleren</button>}
                </>}
                {history.length > 0 && <button type="button" style={g.attachBtn(false)} onClick={downloadConversation} disabled={loading} title="Sla dit gesprek op als bestand op je eigen apparaat">↓ Gesprek downloaden</button>}
                <button type="button" aria-label="Bericht versturen" style={g.sendBtn(loading || speaking || (!input.trim() && !pendingImg))} onClick={send} disabled={loading || speaking || (!input.trim() && !pendingImg)}>Versturen →</button>
              </div>
              {speechStatus === "whisper" && whisperState !== "idle" && whisperState !== "ready" && <p role="status" style={{ fontSize: "12px", color: C.muted, margin: "8px 0 0" }}>{({preparing:azureSpeech ? "Inspreken voorbereiden…" : "Spraakmodel lokaal voorbereiden… Dit kan even duren.",requesting:"Geef de browser toestemming voor je microfoon.",recording:"Je kunt nu spreken (maximaal 3 minuten per opname).",processing:whisperRef.current?.transcribe ? "Je opname wordt door Azure uitgeschreven…" : "Je opname wordt op je apparaat uitgeschreven…"})[whisperState]}</p>}
              {speechStatus !== "whisper" && speaking && <p role="status" style={{ fontSize: "12px", color: C.muted, margin: "8px 0 0" }}>{stopping ? "Inspreken afronden…" : "Microfoon actief. Je tekst wordt niet automatisch verstuurd."}</p>}
              {speechNotice && <p role="status" style={{ fontSize: "12px", color: C.muted, margin: "8px 0 0" }}>{speechNotice}</p>}
              {speechStatus !== "checking" && <p style={{ fontSize: "11px", color: C.muted, lineHeight: 1.5, margin: "8px 0 0" }}>{speechStatus === "whisper" ? (azureSpeech ? "Inspreken via Azure is optioneel. Alleen na Stop en schrijf uit wordt je opname beveiligd naar Microsoft Azure Speech in de EU gestuurd; de opname en transcriptie worden daar niet bewaard na het antwoord. Spreek alleen zelf in, laat herkenbare details weg en controleer de tekst vóór Versturen." : "Lokaal inspreken (proefversie): bij de eerste keer download je ongeveer 102 MB aan spraaksoftware. Spreek alleen zelf in, laat herkenbare details weg en controleer de tekst. Er wordt geen audio verstuurd. De tekst gaat pas naar de bot als je op Versturen klikt.") : speechStatus !== "unsupported" ? "Spreek alleen zelf in en laat namen en herkenbare details weg. De bot zet je stem op je apparaat om in tekst; hij ontvangt geen audio. Lees je tekst na voordat je verstuurt. Zo nodig downloadt je browser een Nederlands taalpakket." : "Wil je inspreken? De ingebouwde microfoon is hier niet beschikbaar. Je kunt eventueel de microfoon van je eigen toetsenbord gebruiken. Controleer eerst of die lokaal verwerkt; dit hangt af van je apparaat en instellingen. Laat namen en herkenbare details weg."}</p>}
              <div className="composer-hints" style={{ display: "flex", justifyContent: "space-between", gap: "18px", marginTop: "10px", lineHeight: 1.6 }}>
                <span className="keyboard-hint" style={{ fontSize: "10px", color: C.muted }}>Enter voor een nieuwe regel</span>
                <span style={{ fontSize: "10px", color: C.muted }}>AI-coach, geen mens · Maak namen en andere herkenbare details onleesbaar vóór je iets deelt</span>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

