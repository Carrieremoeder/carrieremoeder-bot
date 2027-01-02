import { privacyFinding, suggestPrivateDraft, PRIVACY_MESSAGE, SENSITIVE_PRIVACY_MESSAGE, HISTORY_PRIVACY_MESSAGE } from "../lib/privacyGuard.js";
import { CONVERSATION_KEY, DRAFT_KEY, CONVERSATION_TTL, DRAFT_TTL, getRecord, importStorageKey, readEncrypted, writeEncrypted, normalizeConversation } from "./localConversation.js";
import { prepareTurn, lastUserIndex, copyText, shouldShowComposer } from "./chatActions.js";
import { readCoachReply } from "../lib/coachStream.js";
import { createTypewriter } from "./typewriter.js";
import * as K from "./designTokens.js";
import { useState, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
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
  page: { width: "100%", maxWidth: "100%", minWidth: 0, overflowWrap: "anywhere", fontFamily: K.font.sans, background: C.bg, height: "var(--app-height, 100dvh)", minHeight: 0, position: "fixed", top: "var(--app-top, 0px)", left: 0, right: 0, color: C.dark, fontSize: "14px", display: "flex", flexDirection: "column", overflow: "hidden" },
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
  bBody: role => ({ minWidth: 0, maxWidth: role === "assistant" ? "100%" : "85%", padding: "12px 16px", background: role === "user" ? K.kleur.accentVlakLicht : C.white, color: C.dark, fontSize: "14px", lineHeight: 1.55, border: `1px solid ${role === "user" ? K.kleur.accentRandZacht : C.border}`, borderRadius: role === "user" ? "16px 16px 4px 16px" : "4px 14px 14px 14px", borderLeft: role === "assistant" ? `2px solid ${K.kleur.accentSteun}` : undefined, overflowWrap: "anywhere" }),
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
  quickBtns: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "18px", margin: "36px 0 32px" },
  quickBtn: { display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left", padding: "24px 22px", background: C.white, border: `1px solid ${C.border}`, color: C.dark, cursor: "pointer", fontFamily: K.font.sans },
  quickTitle: { fontSize: "15px", fontWeight: 500, lineHeight: 1.4 },
  quickDetail: { fontSize: "13px", color: K.kleur.tekstZacht, lineHeight: 1.6, margin: "10px 0 0" },
};
function BrandHeader({ loggedIn = false, loading = false, sidebarOpen, onMenu, onLogout, onNew }) {
  return <header style={g.hdr} className="hdr-bar">
    <div style={g.hdrLeft} className="hdr-brand">
      {loggedIn && <button type="button" style={K.icoonKnop} onClick={onMenu} aria-label="Gesprekkenmenu" aria-expanded={sidebarOpen} aria-controls="gesprekkenmenu">☰</button>}
      <img src="/meester-masha-logo.png" alt="Meester Masha" className="brand-logo" style={{ height: "40px", width: "auto", display: "block", flexShrink: 0 }} />
      <span style={g.hdrDivider} className="hdr-divider" />
      <span style={g.sub} className="hdr-sub">Always In Control Bot</span>
    </div>
    {loggedIn && <div className="header-actions"><button style={g.ghostBtn} onClick={onNew} disabled={loading} aria-label="Nieuw gesprek">+ Nieuw</button><button className="desktop-logout" style={g.ghostBtn} onClick={onLogout} disabled={loading}>Uitloggen</button></div>}
  </header>;
}

const PRIVACY_URL = "https://www.meestermasha.nl/privacybeleid";
const TERMS_URL = "https://www.meestermasha.nl/gebruiksvoorwaarden-bot";

function CrisisNote({ style }) {
  return <p style={{ fontSize: "12px", lineHeight: 1.6, color: K.kleur.tekstZacht, margin: 0, ...style }}>
    <strong>In nood?</strong> Bij acuut gevaar: bel <a href="tel:112">112</a>. Huiselijk geweld of kindermishandeling: Veilig Thuis <a href="tel:08002000">0800-2000</a> (gratis, dag en nacht). Denk je aan zelfdoding: <a href="tel:113">113</a> of <a href="tel:08000113">0800-0113</a>. De Bot is geen hulpdienst.
  </p>;
}

const childNameTip = "Vervang kindernamen door ‘Kind A’, ‘Kind B’ enzovoort. Gebruik per kind steeds dezelfde letter, ook als je appjes plakt.";

function ConsentScreen({ styles: g, onAnswer, onLogout, saving, error }) {
  const link = { color: K.kleur.tekst, textDecoration: "underline", textUnderlineOffset: "3px" };
  return <div style={{ ...g.loginWrap, maxWidth: "560px", margin: "40px auto" }}>
    <h1 style={{ ...g.loginH, fontSize: "32px" }}>Voordat je begint</h1>
    <div style={{ fontSize: "14px", lineHeight: 1.75, color: K.kleur.tekstZacht }}>
      <p style={{ margin: "0 0 12px" }}><strong>Je praat met een AI-coach.</strong> De Bot is een computerprogramma, geen mens. AI kan fouten maken. De Bot geeft geen juridisch, therapeutisch, psychologisch of medisch advies; jij beslist zelf wat je met een antwoord doet.</p>
      <p style={{ margin: "0 0 12px" }}><strong>Wij houden geen centraal gespreksarchief bij.</strong> Je tekst wordt verwerkt om het antwoord te maken; technische verwerking bij leveranciers blijft mogelijk. Wil je een gesprek houden, dan kun je het zelf downloaden.</p>
      <p style={{ margin: "0 0 12px" }}><strong>Deel zo min mogelijk.</strong> {childNameTip} Gebruik voor anderen bijvoorbeeld ‘mijn ex’ of ‘de leerkracht’. Laat adressen, scholen en telefoonnummers weg. Deel geen gevoelige gegevens over je ex, je kinderen of anderen.</p>
      <p>Deel ook geen gevoelige gegevens over jezelf. De tekstcontrole is een hulpmiddel en herkent niet alle persoonsgegevens.</p>
    </div>
    {error && <p role="alert" style={g.err}>{error}</p>}
    <button type="button" style={{ ...g.btnP, width: "100%" }} disabled={saving} onClick={() => onAnswer(false)}>{saving ? "Even wachten…" : "Verder →"}</button>
    <p style={{ fontSize: "12px", color: K.kleur.tekstMeta, marginTop: "14px", lineHeight: 1.7 }}>
      Lees ook de <a href={PRIVACY_URL} target="_blank" rel="noopener" style={link}>privacyverklaring</a> en de <a href={TERMS_URL} target="_blank" rel="noopener" style={link}>gebruiksvoorwaarden</a>.
    </p>
    <CrisisNote style={{ marginTop: "18px" }} />
    <button type="button" style={{ ...g.ghostBtn, marginTop: "18px" }} onClick={onLogout} disabled={saving}>Uitloggen</button>
  </div>;
}

const QUICK_CHOICES = [
  { tint: "#F3ECE1", edge: "#D9CBB4", title: "Bericht ontvangen", detail: "Plak of typ het bericht zonder namen of herkenbare details.", draft: "Ik heb dit bericht van mijn ex ontvangen: " },
  { tint: "#F3E9E4", edge: "#D9C3B8", title: "Zelf een bericht sturen", detail: "Vind woorden die duidelijk zijn en bij jouw grenzen passen.", draft: "Ik wil zelf een bericht aan mijn ex sturen. Dit wil ik duidelijk maken: " },
  { tint: "#ECEEE6", edge: "#C8CEBD", title: "Gesprek voorbereiden", detail: "Bereid een gesprek met je ex voor.", draft: "Ik wil een gesprek met mijn ex voorbereiden. Het gesprek gaat over: " },
  { tint: "#F4EFE5", edge: "#D9CBB4", title: "Rust terugvinden", detail: "Even afstand nemen voordat je reageert.", draft: "Ik merk dat ik geraakt ben en wil eerst rust terugvinden. " }
];

// Remove readable legacy records without migrating them.
function clearLegacy() {
  try { localStorage.removeItem("cm-bot-last-conversation-v1"); } catch {}
  try { sessionStorage.removeItem("cm-bot-draft-v1"); } catch {}
}
export default function App() {
  const [rememberConversation, setRememberConversation] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [rememberDraft, setRememberDraft] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [draftRestored, setDraftRestored] = useState(false);
  const conversationOwner = useRef("");
  const storageKey = useRef(null);
  const draftWrite = useRef(0);
  const conversationWrite = useRef(0);
  const savedId = useRef(null);
  const [storageReady, setStorageReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [consentNeeded, setConsentNeeded] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState("");
  const [selectedSituation, setSelectedSituation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 720);
  const [chatError, setChatError] = useState("");
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [editIndex, setEditIndex] = useState(null);
  const [copyStatus, setCopyStatus] = useState(null);
  const [chatStatus, setChatStatus] = useState("");
  const [privacyReview, setPrivacyReview] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installHelp, setInstallHelp] = useState(false);
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const copyTimer = useRef(null);
  const requestPending = useRef(false);
  const followLatest = useRef(true);

  useEffect(() => {
    const viewport = window.visualViewport;
    function resize() {
      // Houd de app precies binnen het zichtbare deel boven het toetsenbord, zodat iOS
      // de pagina niet omhoog schuift en het tekstvak in beeld blijft.
      const root=document.documentElement.style;
      if(viewport && viewport.scale === 1) { root.setProperty("--app-height", viewport.height + "px"); root.setProperty("--app-top", viewport.offsetTop + "px"); }
      else { root.removeProperty("--app-height"); root.removeProperty("--app-top"); }
      if(window.scrollY) window.scrollTo(0,0);
    }
    const capture = event => { event.preventDefault(); setInstallPrompt(event); };
    const installedEvent = () => { setInstalled(true); setInstallPrompt(null); setInstallHelp(false); };
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installedEvent);
    return () => { viewport?.removeEventListener("resize", resize); viewport?.removeEventListener("scroll", resize); window.removeEventListener("resize", resize); window.removeEventListener("beforeinstallprompt", capture); window.removeEventListener("appinstalled", installedEvent); document.documentElement.style.removeProperty("--app-height"); document.documentElement.style.removeProperty("--app-top"); clearTimeout(copyTimer.current); };
  }, []);

  async function installApp() {
    if(installPrompt) {
      try { await installPrompt.prompt(); await installPrompt.userChoice; }
      catch { setInstallHelp(true); }
      finally { setInstallPrompt(null); }
    } else setInstallHelp(open=>!open);
  }
  function installControl() {
    if(installed) return null;
    return <div className="install-control"><button type="button" className="small-action" onClick={installApp}>＋ Zet de bot op je beginscherm</button>
      {installHelp && <p className="install-help">iPhone: open in Safari, tik op Delen en kies ‘Zet op beginscherm’. Android/Samsung: open het browsermenu (⋮) en kies ‘App installeren’ of ‘Toevoegen aan startscherm’. Gebruik daarna het nieuwe icoon. Je moet daar mogelijk opnieuw inloggen.</p>}</div>;
  }

  useEffect(() => {
    if (!taRef.current) return;
    const t = taRef.current;
    t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 120) + "px";
  }, [input]);

  useEffect(() => {
    const unsubscribe = tabSession.subscribe(reason => {
      
      sessionGeneration.current += 1;
      chatController.current?.abort();
      imageReader.current?.abort();
      draftWrite.current++; conversationWrite.current++; storageKey.current = null; savedId.current = null; setStorageReady(false);
      clearLegacy();
      setRememberDraft(false); setDraftError(""); setDraftRestored(false);
      conversationOwner.current = ""; setRememberConversation(false); setStorageError("");
      setSettingsOpen(false); setLoggedIn(false); setConsentNeeded(false); setConsentError(""); setHistory([]); setConversations([]); setActiveId(null); setPrivacyConfirmed(false);
      setInput(""); setSelectedSituation(null); setPendingImg(null); setChatError(""); setChatStatus(""); setPrivacyReview(""); setEditIndex(null); setCopyStatus(null); requestPending.current=false; setLoading(false); setUploadingImg(false); setIdleSeconds(null); setLightMode(false);
      setSessionNotice(reason === 'idle' ? 'Je gesprek is gesloten na 30 minuten zonder activiteit. Als je toegang hebt onthouden, kun je verdergaan op dit apparaat.' : reason === 'expired' ? 'Je sessie is verlopen. Log opnieuw in om verder te gaan.' : '');
    });
    clearLegacy();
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
    sessionRequest.then(async data => {
      if (cancelled || generation !== sessionGeneration.current || !data.loggedIn) return;
      if (data.token) tabSession.start(data.token, true);
      setConsentNeeded(data.consentAnswered === false);
      await restoreConversation(data);
      if (!cancelled && generation === sessionGeneration.current && tabSession.token()) setLoggedIn(true);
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
    if (history.length) { if(followLatest.current) endRef.current?.scrollIntoView({ behavior:"auto",block:"end"}); }
    else {followLatest.current=true;scrollRef.current?.scrollTo({top:0});}
  }, [history, loading]);

  useEffect(() => {
    if (!loggedIn || !storageReady) return;
    function expire() {
      const owner = conversationOwner.current;
      try {
        if (rememberDraft && !getRecord(sessionStorage,DRAFT_KEY,owner)) { draftWrite.current++; setRememberDraft(false); }
        if (rememberConversation && !getRecord(localStorage,CONVERSATION_KEY,owner)) { conversationWrite.current++; setRememberConversation(false); savedId.current=null; }
      } catch {}
    }
    const timer = window.setInterval(expire, 15_000);
    window.addEventListener("focus",expire); document.addEventListener("visibilitychange",expire);
    return () => { clearInterval(timer); window.removeEventListener("focus",expire); document.removeEventListener("visibilitychange",expire); };
  },[loggedIn, storageReady, rememberDraft, rememberConversation]);

  async function restoreConversation(data) {
    clearLegacy();
    const generation=sessionGeneration.current;
    conversationOwner.current=data.conversationOwner||"";
    if(!data.storageKey||!conversationOwner.current)return;
    try {
      const owner=conversationOwner.current, key=await importStorageKey(data.storageKey);
      if(generation!==sessionGeneration.current||!tabSession.token())return;
      storageKey.current=key;
      setStorageReady(true);
      const saved=await readEncrypted(localStorage,CONVERSATION_KEY,owner,key);
      const draft=await readEncrypted(sessionStorage,DRAFT_KEY,owner,key);
      if(generation!==sessionGeneration.current||!tabSession.token())return;
      if(saved) {
        setRememberConversation(true);
        const conv=saved.conversation;
        if(conv?.messages?.length) { savedId.current=conv.id; setConversations([conv]); setActiveId(conv.id); setHistory(conv.messages); }
      }
      if(draft) {
        setRememberDraft(true);
        if(draft.text) {
          if(!saved?.conversation || draft.id!==saved.conversation.id) { setActiveId(null); setHistory([]); }
          setInput(draft.text);
          if(!saved?.conversation || draft.id!==saved.conversation.id) setSelectedSituation({title:"Je concept",draft:""});
          if(saved?.conversation && draft.id===saved.conversation.id && Number.isInteger(draft.editIndex) && draft.editIndex===lastUserIndex(saved.conversation.messages))setEditIndex(draft.editIndex);
          setDraftRestored("Je concept is teruggezet. Controleer het en verstuur het wanneer je klaar bent.");
        }
      }
    } catch { setStorageError("Lokaal bewaren is in deze browser niet beschikbaar."); }
  }

  function storeDraft(value, id=activeId, force=false, editing=editIndex) {
    if ((!rememberDraft&&!force)||!tabSession.token()||!storageKey.current)return;
    const seq=++draftWrite.current, owner=conversationOwner.current,key=storageKey.current;
    writeEncrypted(sessionStorage,DRAFT_KEY,owner,key,{text:value,id,editIndex:editing},DRAFT_TTL,()=>seq===draftWrite.current&&storageKey.current===key)
      .catch(()=>setDraftError("Je concept kon niet worden bewaard."));
  }
  function changeInput(value,id=activeId,editing=editIndex) {
    setInput(value); setDraftRestored(false); setChatError(""); setChatStatus(""); setPrivacyReview(""); storeDraft(value,id,false,editing);
  }
  function chooseSituation(q) {
    // Mount the input during the tap so mobile Safari can focus it directly.
    flushSync(() => { setSelectedSituation(q); changeInput(q.draft); });
    const t=taRef.current;
    if(t) { t.focus(); t.setSelectionRange(q.draft.length,q.draft.length); t.style.height="auto"; t.style.height=Math.min(t.scrollHeight,120)+"px"; }
  }
  function changeSituation() {
    if(input.trim() && input.trim()!==selectedSituation?.draft.trim() && !window.confirm("Je huidige tekst wissen en een andere situatie kiezen?"))return;
    changeInput(""); setSelectedSituation(null);
  }
  function toggleRememberDraft(enabled) {
    try {
      draftWrite.current++;
      if(enabled) storeDraft(input,activeId,true); else sessionStorage.removeItem(DRAFT_KEY);
      setRememberDraft(enabled); setDraftError(""); setDraftRestored(false);
    } catch { setDraftError("De browser kon deze wijziging niet opslaan."); }
  }
  function storeConversation(conversation) {
    const owner=conversationOwner.current,key=storageKey.current,seq=++conversationWrite.current;
    const conv=normalizeConversation(conversation);
    savedId.current=conv?.id??null;
    writeEncrypted(localStorage,CONVERSATION_KEY,owner,key,{conversation:conv},CONVERSATION_TTL,()=>seq===conversationWrite.current&&storageKey.current===key)
      .catch(()=>setStorageError("Het laatste gesprek kon niet worden bewaard."));
  }
  function toggleRememberConversation(enabled) {
    try {
      conversationWrite.current++;
      if(enabled) storeConversation(conversations.find(c=>c.id===activeId));
      else { localStorage.removeItem(CONVERSATION_KEY); savedId.current=null; }
      setRememberConversation(enabled); setStorageError("");
    } catch { setStorageError("De browser kon deze wijziging niet opslaan."); }
  }
  function saveConversations(convs, latestId) {
    if (!tabSession.token()) return;
    setConversations(convs);
    if (!rememberConversation || !storageKey.current) return;
    const latest=convs.find(c=>c.id===(latestId??savedId.current)&&c.messages.length);
    if(latestId||(!latest&&savedId.current))storeConversation(latest);
  }

  function closeMobileMenu() { if (window.innerWidth <= 720) setSidebarOpen(false); }

  function newConversation() {
    if (loading) return;
    changeInput("", null,null); setSelectedSituation(null); setPrivacyConfirmed(false); setEditIndex(null); setCopyStatus(null);
    closeMobileMenu();
    const id = Date.now();
    const conv = { id, title: "Nieuw gesprek", date: new Date().toLocaleDateString("nl-NL"), messages: [] };
    const updated = [conv, ...conversations];
    saveConversations(updated); setActiveId(id); setHistory([]); setPendingImg(null);
  }

  function deleteConversation(id) {
    if (loading) return;
    if (!window.confirm("Dit gesprek nu wissen?")) return;
    if (activeId === id) { changeInput("", null,null); setSelectedSituation(null); setPrivacyConfirmed(false); setEditIndex(null); setCopyStatus(null); }
    const updated = conversations.filter(c => c.id !== id);
    saveConversations(updated);
    if (activeId === id) { setActiveId(updated[0]?.id || null); setHistory(updated[0]?.messages || []); }
  }

  function loadConversation(conv) {
    if (loading) return;
    if (activeId !== conv.id) { changeInput("", conv.id,null); setSelectedSituation(null); setPrivacyConfirmed(false); setEditIndex(null); setCopyStatus(null); }
    followLatest.current=true; closeMobileMenu(); setActiveId(conv.id); setHistory(conv.messages || []); setPendingImg(null);
    if (conv.messages?.length) saveConversations(conversations, conv.id);
  }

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

  function editMessage(index) {
    if(loading || requestPending.current || input.trim() || index!==lastUserIndex(history)) return;
    if(typeof history[index]?.content!=="string")return;
    setEditIndex(index);
    changeInput(history[index].content,activeId,index);
    taRef.current?.focus();
  }

  async function copyAnswer(text,index) {
    const generation=sessionGeneration.current;
    try {
      if(!navigator.clipboard?.writeText) throw Error();
      await navigator.clipboard.writeText(copyText(text));
      if(generation!==sessionGeneration.current)return;
      setCopyStatus({index,text:"Gekopieerd"});
    } catch { if(generation===sessionGeneration.current) setCopyStatus({index,text:"Selecteer en kopieer de tekst handmatig."}); }
    clearTimeout(copyTimer.current);
    copyTimer.current=setTimeout(()=>setCopyStatus(null),2500);
  }

  async function send({regenerate=false}={}) {
    if (!tabSession.token() || loading || requestPending.current) return;
    if(regenerate && (input.trim() || editIndex!==null)) return;
    const generation = sessionGeneration.current;
    const msg = input.trim();
    if (!regenerate) {
      const suggestion = suggestPrivateDraft(msg);
      if (suggestion) {
        flushSync(() => {
          changeInput(suggestion.text);
          setPrivacyReview(suggestion.status);
        });
        // Make the first substitution visible even in a long pasted letter.
        const field = taRef.current;
        const start = suggestion.text.indexOf(suggestion.marker);
        if (field && start >= 0) {
          field.focus();
          field.setSelectionRange(start, start + suggestion.marker.length);
        }
        setPrivacyConfirmed(false);
        return;
      }
    }
    const nh=prepareTurn(history,msg,{editIndex,regenerate});
    if(!nh)return;
    const recent=nh.slice(-10);
    const finding=privacyFinding(recent);
    if(finding) {
      setChatError("");
      setChatStatus("");
      setPrivacyReview(finding.index!==recent.length-1 ? HISTORY_PRIVACY_MESSAGE : finding.kind==="sensitive" ? SENSITIVE_PRIVACY_MESSAGE : PRIVACY_MESSAGE);
      setPrivacyConfirmed(false);
      return;
    }
    // The visible send action explicitly confirms minimisation; filtering still runs every time.
    setPrivacyConfirmed(true);
    requestPending.current=true;followLatest.current=true;
    let currentId = activeId;
    let currentConvs = conversations;
    if (!currentId) {
      const id = Date.now();
      const conv = { id, title: "Nieuw gesprek", date: new Date().toLocaleDateString("nl-NL"), messages: [] };
      currentConvs = [conv, ...conversations];
      saveConversations(currentConvs);
      setActiveId(id); currentId = id;
    }

    setChatError(""); setChatStatus(""); setPrivacyReview(""); setCopyStatus(null);
    if(!regenerate) {
      storeDraft(input,currentId);
      setDraftRestored(false); setInput("");
    }
    setHistory(nh); setPendingImg(null); setLoading(true);
    const controller = new AbortController();
    chatController.current = controller;

    try {
      const apiMessages = nh.slice(-10).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/chat", { method:"POST", signal:controller.signal, headers:{"Content-Type":"application/json",Authorization:`Bearer ${tabSession.token()}`},body:JSON.stringify({messages:apiMessages,stream:true,privacyConfirmed:true}) });
      if(generation!==sessionGeneration.current||!tabSession.token())return;
      if(res.status===401){tabSession.clear('expired');return;}
      if(res.status===422)setPrivacyConfirmed(false);
      const typer=createTypewriter(text=>{
        if(generation!==sessionGeneration.current||!tabSession.token()||controller.signal.aborted)return;
        setHistory([...nh,{role:"assistant",content:text}]);
      },{instant:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches});
      controller.signal.addEventListener("abort",()=>typer.stop());
      let reply;
      try {
        reply=await readCoachReply(res,text=>typer.push(text),meta=>{if(meta?.light&&generation===sessionGeneration.current)setLightMode(true);});
      } catch(err) { typer.stop(); throw err; }
      await typer.finish(reply);
      if(generation!==sessionGeneration.current||!tabSession.token())return;
      if(controller.signal.aborted)throw new DOMException("Gestopt","AbortError");
      const newHistory=[...nh,{role:"assistant",content:reply}];
      setHistory(newHistory);
      updateCurrentConversation(newHistory,currentId,currentConvs);
      if(!regenerate) {setEditIndex(null);storeDraft("",currentId,false,null);}
    } catch(e) {
      if(generation!==sessionGeneration.current||!tabSession.token())return;
      setHistory(history);
      if(!regenerate)changeInput(msg,currentId);
      if(controller.signal.aborted) setChatStatus(regenerate?"Nieuw antwoord gestopt. Je vorige antwoord blijft staan.":"Antwoord gestopt. Je bericht staat weer klaar in het tekstvak.");
      else setChatError(e.message||"Er ging iets mis. Probeer opnieuw.");
    } finally {
      if(generation===sessionGeneration.current){requestPending.current=false;chatController.current=null;setLoading(false);}
    }
  }

  async function answerConsent(choice) {
    setConsentSaving(true); setConsentError("");
    try { await api("session", { method: "POST", body: JSON.stringify({ action: "consent", choice }) }); setConsentNeeded(false); }
    catch (e) { setConsentError(e.message || "Opslaan lukt niet. Probeer het opnieuw."); }
    finally { setConsentSaving(false); }
  }

  function logout() {
    let notice = "";
    draftWrite.current++; conversationWrite.current++;
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { notice = "De browser kon het concept niet wissen. Wis de sitegegevens van de Bot in je browser."; }
    try { localStorage.removeItem(CONVERSATION_KEY); clearLegacy(); }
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
      changeInput("", id,null); setSelectedSituation(null); setPrivacyConfirmed(false); setEditIndex(null); saveConversations([conv, ...conversations], id); setActiveId(id); setHistory(restored); closeMobileMenu();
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
        {!loading && <div className="message-actions">
          {!isUser && <button className="small-action" type="button" onClick={()=>copyAnswer(text,i)}>⧉ {copyStatus?.index===i?copyStatus.text:"Kopieer antwoord"}</button>}
          {!isUser && i===history.length-1 && <button className="small-action" type="button" disabled={!!input.trim()||editIndex!==null} aria-describedby="privacy-reminder" onClick={()=>send({regenerate:true})}>↻ {privacyConfirmed?"Nieuw antwoord":"Bevestig en vraag nieuw antwoord"}</button>}
          {isUser && i===lastUserIndex(history) && <button className="small-action" type="button" disabled={!!input.trim()} onClick={()=>editMessage(i)}>✎ Bewerken</button>}
        </div>}
      </div>
    );
  }

  const composerVisible=shouldShowComposer({history,input,selectedSituation,loading});
  const showNameTip = !privacyReview && !loading && history.length === 0;

  const CSS = `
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
.header-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.small-action{border:0;background:transparent;color:var(--tekst-meta,#6b5344);font-size:12px;padding:8px 6px;min-height:36px;font-family:inherit;text-align:left;cursor:pointer;border-radius:8px}
.message-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:3px;align-items:center}
.privacy-check{background:#F6F2E9;color:#5A4E48;border:1px solid #EAE3D2;border-radius:14px;padding:10px 12px;margin:0 0 8px;font-size:13px;line-height:1.45;max-height:28dvh;overflow:auto;overflow-wrap:anywhere}
.privacy-check strong{display:block;color:#6B5344;font-size:14px;margin-bottom:3px}
.privacy-check p{margin:0}.privacy-check p+p{margin-top:5px}
.composer-controls{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px}
.send-control{background:#6B5344!important;color:white;border:1px solid #6B5344;padding:9px 16px;border-radius:12px;min-height:44px;font-weight:600;cursor:pointer}
.composer-options input{width:18px;height:18px;flex-shrink:0}
.privacy-reminder,.composer-footer,.composer-status{font-size:11px;line-height:1.45;color:#796961;margin:5px 0}
.composer-options{display:grid;gap:8px;font-size:12px;line-height:1.45;max-height:180px;overflow:auto;background:#fffcf8;border:1px solid #eae3d2;border-radius:12px;padding:10px;margin-top:7px;color:#5a4e48}
.composer-options label{display:flex;align-items:center;gap:8px}
.install-control{padding:8px 16px;max-width:560px;margin:0 auto;width:100%}.install-help{font-size:12px;line-height:1.55;color:#5a4e48;margin:5px 0}

@media(max-width:720px){
.hdr-bar{padding:12px max(14px,env(safe-area-inset-right)) 12px max(14px,env(safe-area-inset-left))!important}.hdr-brand{flex:1 1 180px;flex-wrap:wrap;gap:8px!important}
.hdr-sub{font-size:9px!important;white-space:normal!important;overflow-wrap:anywhere}.hdr-divider{display:none!important}
.brand-logo{height:32px!important}.header-actions button{padding:7px 10px!important;font-size:11px!important;min-height:36px}.desktop-logout{display:none!important}.hdr-brand{flex:1 1 auto!important;flex-wrap:nowrap!important}.hdr-sub{display:none!important}
.chat-sidebar{position:absolute;inset:0 auto 0 0;z-index:20;width:min(280px,85vw)!important;min-width:0!important}
.menu-backdrop{display:block;position:absolute;inset:0;background:rgba(28,20,16,.22);border:0;z-index:19}
.chat-messages{padding:24px 18px!important}.welcome{padding:0 0 18px!important}
.welcome h2{font-size:27px!important;margin-bottom:8px!important}.quick-choices{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;margin:16px 0!important}.quick-card{padding:11px!important;min-height:64px;border-radius:10px}.quick-card .quick-detail{display:none}.welcome .intro-note{font-size:13px!important}.send-control{font-size:13px;padding:9px 12px}.composer-controls .small-action{font-size:11px}
.composer{padding:8px max(12px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))!important}.composer-options{max-height:110px}.privacy-reminder{font-size:12px}.composer-footer{font-size:10px}.message-actions button{min-height:44px}.chat-messages{padding-bottom:12px!important}input,textarea,select{font-size:16px!important}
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
      {installControl()}
      <EmailLogin api={api} styles={g} notice={sessionNotice} onLogin={async data => { setChecking(true); setSessionNotice(""); const generation=sessionGeneration.current; await restoreConversation(data); if(generation===sessionGeneration.current&&tabSession.token()){ setConsentNeeded(data?.consentAnswered === false); setLoggedIn(true); } setChecking(false); }} />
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
      <BrandHeader loggedIn sidebarOpen={sidebarOpen} onMenu={() => setSidebarOpen(open => !open)} onLogout={logout} onNew={newConversation} loading={loading} />
      {idleSeconds !== null && <div role="alert" style={{ padding: "12px 18px", background: C.light, borderBottom: `1px solid ${C.border}`, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
        <span>Je wordt over {idleSeconds} seconden automatisch uitgelogd. Niet-bewaarde tekst verdwijnt.</span>
        <button style={g.ghostBtn} onClick={() => { if (tabSession.touch()) setIdleSeconds(null); }}>Ingelogd blijven</button>
        <button style={g.ghostBtn} onClick={logout}>Nu uitloggen</button>
      </div>}

      <div style={g.layout}>
        {sidebarOpen && <button className="menu-backdrop" aria-label="Gesprekkenmenu sluiten" onClick={() => setSidebarOpen(false)} />}
        {sidebarOpen && <aside id="gesprekkenmenu" aria-label="Gesprekken" className="chat-sidebar" style={g.sidebar}>
          <button style={g.newBtn} disabled={loading} onClick={newConversation}>+ Nieuw gesprek</button>
          <div style={g.sideHeader}>Gesprekken</div>
          <div style={{fontSize:"12px",color:C.muted,padding:"0 16px"}}>{storageReady && <label><input type="checkbox" checked={rememberConversation} disabled={loading} onChange={e=>toggleRememberConversation(e.target.checked)} /> Onthoud mijn laatste gesprek (30 dagen)</label>}<p>Versleuteld op je eigen apparaat. Alleen inschakelen op een beveiligd privéapparaat. Uitloggen wist de lokale kopie.</p>{storageError&&<p role="alert">{storageError}</p>}</div>
          {conversations.length === 0 && <div style={{ padding: "10px 16px", fontSize: "12px", color: C.muted }}>Nog geen gesprekken</div>}
          {conversations.map(conv => (
            <div key={conv.id} style={g.convItem(conv.id === activeId)}>
              <button disabled={loading} aria-current={conv.id === activeId ? "page" : undefined} style={g.convTitle(conv.id === activeId)} onClick={() => loadConversation(conv)}>{conv.title}</button>
              <div style={g.convDate}>{conv.date} <button type="button" disabled={loading} aria-label="Gesprek verwijderen" onClick={e => { e.stopPropagation(); deleteConversation(conv.id); }} style={{ border: "none", background: "transparent", color: C.muted, cursor: "pointer", float: "right" }}>Verwijder</button></div>
            </div>
          ))}
          {installControl()}
          <button type="button" className="small-action" onClick={logout} disabled={loading}>Uitloggen</button>
          <CrisisNote style={{ padding: "20px 16px 14px", marginTop: "auto", fontSize: "11px", lineHeight: 1.65, borderTop: `1px solid ${K.kleur.randStructuur}` }} />
          <AccountLinks style={{ padding: "0 16px 20px" }} />
        </aside>}

        <main style={g.mainArea}>
          <div ref={scrollRef} onScroll={e=>{const el=e.currentTarget;followLatest.current=el.scrollHeight-el.scrollTop-el.clientHeight<100;}} style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "block" }}>
            <div className="chat-messages" style={g.msgs}>
              {history.map((m, i) => renderMessage(m, i))}
              {loading && history[history.length - 1]?.role !== "assistant" && (
                <div style={g.bubble("assistant")}>
                  <div style={g.bLbl}>Always In Control Bot</div>
                  <div style={g.bBody("assistant")}><span style={g.dot("0s")} /><span style={g.dot("0.2s")} /><span style={g.dot("0.4s")} /></div>
                </div>
              )}
              <div ref={endRef} />
              {!composerVisible && <div className="welcome" style={g.emptyWrap}>
                <h2 style={g.emptyH}>Wat houdt je nu bezig?</h2>
                <p className="intro-note" style={g.emptyP}>Kies waar je mee aan de slag wilt.</p>
                <div className="quick-choices" style={g.quickBtns}>{QUICK_CHOICES.map(q => (
                  <button type="button" className="quick-card" disabled={loading} key={q.title} style={{ ...g.quickBtn, background: q.tint, border: `1px solid ${q.edge}`, borderLeft: `4px solid ${q.edge}` }} onClick={()=>chooseSituation(q)}>
                    <span style={g.quickTitle}>{q.title}</span>
                    <span className="quick-detail" style={g.quickDetail}>{q.detail}</span>
                  </button>
                ))}</div>
                <input ref={fileRef} type="file" accept=".txt,text/plain" style={{ display: "none" }} onChange={e => { importConversation(e.target.files?.[0]); e.target.value = ""; }} />
                <p style={{ ...g.emptyP, fontSize: "13px" }}>
                  <button type="button" onClick={() => fileRef.current?.click()} style={{ background: "none", border: "none", padding: 0, color: C.dark, textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer", fontSize: "13px" }}>Verder met een eerder gesprek</button>
                  {" "}· open een eerder gedownload gespreksbestand.
                </p>
                <p style={{ ...g.emptyP, fontSize: "12px", color: C.muted, marginTop: "14px" }}>Je praat met een AI-coach, niet met een mens; dit is geen juridisch, therapeutisch of medisch advies. Je kunt een geanonimiseerd gesprek zelf downloaden. Bewaar dit alleen op een veilig eigen apparaat.</p>
                {!sidebarOpen && <CrisisNote style={{ marginTop: "14px", maxWidth: "560px", fontSize: "12px" }} />}
              </div>}
              {composerVisible && history.length===0 && selectedSituation && <div className="welcome" style={g.emptyWrap}>
                <button className="small-action" type="button" onClick={changeSituation}>← Andere situatie kiezen</button>
                <h2 style={g.emptyH}>{selectedSituation.title}</h2>
              </div>}
            </div>
          </div>
          <div style={g.inputBarOuter}>
            <div className="composer" style={g.inputBar}>
              {lightMode && <p role="status" style={{ fontSize: "12px", color: K.kleur.tekstZacht, lineHeight: 1.5, margin: "0 0 8px" }}>Je hebt vandaag je berichten met de uitgebreide coach gebruikt. De coach helpt je verder in een lichtere versie. Morgen staat de uitgebreide coach weer voor je klaar.</p>}
              {chatError && <p role="alert" style={g.err}>{chatError}</p>}{chatStatus && <p role="status" className="composer-status">{chatStatus}</p>}
              {draftRestored && <p role="status" style={{ fontSize: "13px", color: K.kleur.tekstZacht, margin: "0 0 8px" }}>{draftRestored}</p>}
              {editIndex!==null && <p className="composer-status">Je bewerkt je laatste bericht. <button className="small-action" type="button" disabled={loading} onClick={()=>{setEditIndex(null);changeInput("",activeId,null);}}>Annuleren</button></p>}
              {privacyReview && composerVisible && <div id="local-privacy-check" className="privacy-check" role="status" aria-atomic="true" tabIndex={0}>
                <strong>Even je privacy beschermen 🤎</strong>
                <p>{privacyReview}</p>
                {privacyReview!==HISTORY_PRIVACY_MESSAGE && <p>Ook voornamen kunnen herkenbaar zijn. {childNameTip}</p>}
              </div>}
              {composerVisible && <> <textarea aria-label="Jouw bericht" aria-describedby={privacyReview ? "local-privacy-check" : showNameTip ? "child-name-tip" : undefined} ref={taRef} style={{ ...g.chatTa, borderRadius:"14px" }} value={input} readOnly={loading}
                onChange={e => { changeInput(e.target.value); if (taRef.current) { taRef.current.style.height = "auto"; taRef.current.style.height = Math.min(taRef.current.scrollHeight, 120) + "px"; } }}
                enterKeyHint="enter"
                placeholder="Vertel me wat er speelt…" rows={1} />
              {showNameTip && <p id="child-name-tip" className="privacy-reminder">{childNameTip}</p>}
              <p id="privacy-reminder" className="privacy-reminder">Met versturen of een nieuw antwoord bevestig je dat je geen namen, herkenbare of gevoelige gegevens deelt.</p></>}
              <div className="composer-controls">
                <button type="button" className="small-action" aria-expanded={settingsOpen} onClick={()=>setSettingsOpen(open=>!open)}>⚙ Bewaren &amp; opties</button>
                {composerVisible && (loading ? <button type="button" className="send-control" onClick={()=>chatController.current?.abort()}>■ Stop</button> : <button type="button" aria-describedby="privacy-reminder" className="send-control" onClick={()=>send()} disabled={!input.trim()}>{!privacyConfirmed?"Bevestig en verstuur":editIndex!==null?"Opnieuw versturen":"Versturen"} ↑</button>)}
              </div>
              {settingsOpen && <div className="composer-options">
                {storageReady && <>
                  <label><input type="checkbox" checked={rememberDraft} disabled={loading} onChange={e=>toggleRememberDraft(e.target.checked)} /> Bewaar mijn concept (30 minuten)</label>
                  <label><input type="checkbox" checked={rememberConversation} disabled={loading} onChange={e=>toggleRememberConversation(e.target.checked)} /> Onthoud mijn laatste gesprek (30 dagen)</label>
                  <span>Versleuteld op dit privéapparaat. Uitzetten wist de lokale kopie.</span>
                </>}
                <span>Inspreken? Gebruik het microfoontje van je eigen toetsenbord als dit lokaal werkt. De Bot ontvangt geen audio.</span>
                {history.length>0&&<button type="button" className="small-action" onClick={downloadConversation} disabled={loading}>↓ Gesprek downloaden</button>}
                <button className="small-action" type="button" onClick={()=>setPrivacyConfirmed(false)} disabled={loading}>Privacybevestiging opnieuw tonen</button>
              </div>}
              {draftError&&<span role="alert" className="composer-status">{draftError}</span>}{storageError&&<span role="alert" className="composer-status">{storageError}</span>}
              <p className="composer-footer">AI-coach · geen juridisch of medisch advies {composerVisible && <span className="keyboard-hint"> · Enter voor nieuwe regel</span>}</p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}


