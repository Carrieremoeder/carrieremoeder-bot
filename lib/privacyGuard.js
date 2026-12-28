// Shared deterministic minimisation, not a guarantee of anonymity.
// Never retain or transmit the matched excerpts; use only fixed feedback.
export const PRIVACY_MESSAGE = 'Je hoeft niet opnieuw te beginnen. Haal namen, contactgegevens en andere herkenbare details uit je bericht. De rest mag blijven staan.';
export const SENSITIVE_PRIVACY_MESSAGE = 'Vertel wat er gebeurde en waar je hulp bij wilt. Laat specifieke diagnoses, strafrechtelijke en andere gevoelige details weg. Bij direct gevaar: bel 112. Bij zorgen over huiselijk geweld of kindveiligheid: Veilig Thuis 0800-2000.';
export const HISTORY_PRIVACY_MESSAGE = 'In een eerder bericht staan mogelijk herkenbare of gevoelige gegevens. Begin een nieuw gesprek en geef de noodzakelijke context in algemene woorden.';
export const NAME_REPLACEMENT_MESSAGE = 'Nog niet verstuurd. Ik heb een mogelijke naam vervangen door [naam]. Kijk of de tekst klopt en pas hem zo nodig aan. Verstuur daarna opnieuw.';

const fullNamePattern = /(?=\b(\p{Lu}\p{Ll}+)(?:\s+(?:van|de|der|den|ten|ter|het|von)){0,2}\s+(\p{Lu}\p{Ll}+)\b)/gu;
const COMMON_WORDS = new Set(`
ik je jij u hij zij ze we wij jullie zij mijn jouw zijn haar ons onze hun het de een dit dat deze die er hier daar
op in met bij na voor om tot van aan uit over naar door tegen zonder tijdens sinds vanaf tussen onder boven achter
en maar of want dus toen als dan omdat terwijl nadat zodra hoewel wel niet geen nog ook al
wat wie waar wanneer waarom hoe welke hoeveel
hoi hallo hey hee hi beste lieve dag dank bedankt groet groeten prima oke oké ja nee sorry fijn goed super top
eerste tweede derde goede stille heilige oude nieuwe vorige volgende komende afgelopen
maandag dinsdag woensdag donderdag vrijdag zaterdag zondag
januari februari maart april mei juni juli augustus september oktober november december
kerst kerstmis kerstdag kerstavond kerstvakantie oud oudjaar oudjaarsavond nieuwjaar nieuwjaarsdag pasen paasdag paasmaandag
pinksteren pinksterdag hemelvaart hemelvaartsdag koningsdag bevrijdingsdag moederdag vaderdag sinterklaas sint nicolaas pakjesavond
voorjaarsvakantie meivakantie zomervakantie herfstvakantie vakantie verjaardag
mama papa moeder vader oma opa ex
wijkteam buurtteam sociaal jeugdzorg jeugdbescherming kinderbescherming gezinsvoogd raad rechtbank gerechtshof gemeente
ggd cjg centrum jeugd gezin school basisschool middelbare kinderopvang opvang bso kdv politie huisarts ziekenhuis
jeugdteam team stichting veilig thuis zorg gecertificeerde instelling advocaat mediator notaris
noord zuid oost west noordelijk zuidelijk holland hollands brabant noorden zuiden oosten westen midden
`.trim().split(/\s+/));
// Na deze woorden volgt doorgaans een plaatsnaam of instantie, geen persoon ("in Den Helder").
const PLACE_BEFORE = new Set('in te uit naar rond regio gemeente provincie wijkteam buurtteam jeugdzorg ggd rechtbank school basisschool kinderopvang politie ziekenhuis stichting'.split(' '));
function isFullName(text, m) {
  if (COMMON_WORDS.has(m[1].toLowerCase()) || COMMON_WORDS.has(m[2].toLowerCase())) return false;
  const before = text.slice(0, m.index).match(/([\p{L}]+)[\s,]*$/u)?.[1]?.toLowerCase();
  if (before && PLACE_BEFORE.has(before)) return false;
  // Plaatsnamen met streepje ("Noord-Holland", "Alphen aan den Rijn"-achtig) of in hoofdletters-afkorting ervoor.
  if (/^-/.test(text.slice(m.index + m[0].length))) return false;
  return true;
}
const identifiers = [
  /[\p{L}\p{N}._%+-]+\s*@\s*[\p{L}\p{N}.-]+\.[\p{L}]{2,}/iu,
  /(?:https?:\/\/|www\.)\S+/iu,
  /\b[1-9]\d{3}\s?[A-Z]{2}\b/u,
  // Lowercase written postal codes, except ordinary Dutch two-letter words
  // following a four-digit year (e.g. "2026 om 12 uur"). Explicit postcode
  // context is still blocked separately.
  /\b[1-9]\d{3}(?:[a-z]{2}|\s+(?!(?:de|en|te|op|om|in|is|ik|je|we|ze|er|al|na|af|nu|ja|of|as)\b)[a-z]{2})\b/u,
  /\bpostcode\s*(?:is\s*)?[:=]?\s*[1-9]\d{3}\s?[a-z]{2}\b/iu,
  /(?:\+31|0031|0)[\s().-]*\d(?:[\s().-]*\d){8}\b/u,
  /\b\d{8,}\b/u,
  /\b(?:straat|laan|weg|plein|kade|gracht|dijk)\s+\d{1,4}\b/iu,
  /\b[\p{L}]+(?:straat|laan|weg|plein|kade|gracht|dijk)\s+\d{1,4}\b/iu,
  /\b(?:bsn|rijksregisternummer|paspoortnummer|dossiernummer|kenteken)\b/iu,
  /\b(?:heet|naam is|achternaam|geboren op|geboortedatum|woont op|adres is|school heet)\s+\S+/iu,
  // Voor- en achternaam samen ("Sanne Jansen"). Gewone woorden die toevallig met een
  // hoofdletter staan (zinsbegin, feestdagen, dagen, maanden, aanhef) tellen niet mee,
  // zodat "Eerste Kerstdag", "Op Nieuwjaarsdag" of "Hoi Sanne" niet worden geweigerd.
  { test: text => [...text.matchAll(fullNamePattern)].some(m => isFullName(text, m)) },
];
// Concrete diagnostic terms, specific allegations or intimate information
// remain excluded. General words ("aangifte", "therapie", "ziekte", etc.)
// are not on their own evidence of sensitive personal data.
const specificSensitive = /\b(?:adhd|autis\w*|ptss|depress\w*|bipolair\w*|psychose\w*|verslav\w*|drugs\w*|strafblad|strafzaak|veroordeeld|veroordeling\w*|verkracht\w*|mishandel\w*|seksueel\w*|homoseks\w*|biseks\w*|transgender\w*|geloofsovertuiging\w*|etniciteit|politieke\s+voorkeur|vakbond\w*|genetisch\w*|biometrisch\w*)\b/iu;
const concreteSensitive = [
  /\b(?:heeft|heb|had|kreeg|krijgt|gekregen|gesteld|vastgesteld)\b[^.!?\n]{0,40}\bdiagnos\w*\b/iu,
  /\bdiagnos\w*\b[^.!?\n]{0,30}\b(?:gesteld|gekregen|vastgesteld|luidt|is)\b/iu,
  /\b(?:heeft|heb|gebruikt|gebruik|slikt|slik|neemt|neem|krijgt|krijg|gestopt met|voorgeschreven|dosering)\b[^.!?\n]{0,45}\b(?:medicatie|medicijn\w*|medicament\w*)\b/iu,
  /\b(?:medicatie|medicijn\w*|medicament\w*)\b[^.!?\n]{0,30}\b(?:slikt|gebruikt|voorgeschreven|dosering|\d+\s*mg)\b/iu,
  /\b(?:bij de|naar de|behandeld door|opgenomen in)\s+(?:psychiater|psychiatrisch ziekenhuis)\b/iu,
  /\b(?:is|ben|werd|wordt)\s+(?:ernstig|chronisch|terminaal)\s+ziek\b/iu,
  /\b(?:is|ben|zit|zitten|was|gaat|ga)\s+(?:in therapie|onder behandeling|naar de psychiater)\b/iu,
  /\b(?:heeft|heb|had|hadden)\s+aangifte\s+gedaan\s+tegen\b/iu,
  /\b(?:is|werd|wordt)\s+(?:gearresteerd|verdacht van)\b/iu,
  /\b(?:aangifte gedaan|aangifte van|aangifte wegens)\b[^.!?\n]{0,60}\b(?:diefstal|fraude|geweld|stalking|bedreiging|misdrijf)\b/iu,
  /\b(?:kind|dochter|zoon|ex|hij|zij|ik)\b[^.!?\n]{0,40}\b(?:zelfmoord\w*|zelfdoding\w*|suïcid\w*|misbruikt)\b/iu,
];
const safePhrases = /Veilig Thuis|0800-2000|0800-0113|113 Zelfmoordpreventie|Grey Rock|Always In Control|Meester Masha|STOP[–—-]KIJK[–—-]KIES/gi;
const normalize = text => String(text ?? '').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu, '');
const namePatterns = [
  // Deliberately narrow Dutch constructions; never infer a person's role.
  /(\b(?:[Mm]ijn|[Oo]nze|[Oo]ns|[Jj]ouw|[Jj]e)\s+(?:dochter|zoon|kind|ex|partner)\s+)(\p{Lu}\p{Ll}{1,}(?:[-']\p{Lu}?\p{Ll}+)?(?:\s+(?:van|de|der|den|ten|ter|het|von)){0,2}(?:\s+\p{Lu}\p{Ll}{1,})?)(?=\s|[,.;!?]|$)/gu,
  /(\b(?:haal(?:t)?|breng(?:t)?|haalde|bracht)\s+)(\p{Lu}\p{Ll}{1,}(?:[-']\p{Lu}?\p{Ll}+)?(?:\s+(?:van|de|der|den|ten|ter|het|von)){0,2}(?:\s+\p{Lu}\p{Ll}{1,})?)(?=\s+(?:zelf|maar|op|weg|terug|naar|morgen|vandaag|vanmiddag|vanavond|niet)\b)/gu,
];
export function replaceLikelyNames(text) {
  let value = normalize(text);
  for (const pattern of namePatterns) value = value.replace(pattern, '$1[naam]');
  return value;
}

// Local review only. Never apply these substitutions on the server or to history.
// Only replace known terms, not surrounding sentences that may describe a safety risk.
const medicalTerms = /\b(?:opgenomen[ \t]+(?:binnen|in)[ \t]+(?:de[ \t]+)?(?:psychiatrie|psychiatrisch[ \t]+ziekenhuis)(?:\s+in\s+verband\s+met\s+psychose\w*)?|psychiatrische[ \t]+opnames?|psychose\w*|adhd|ptss|autisme|autistisch\w*|depressie\w*|depressief|bipolair\w*)\b/giu;
export const MEDICAL_MARKER = '[medische informatie]';
// Narrow cues in medical drafts only. Do not assign a family role from a name.
function maskContextNames(text) {
  return text
    .replace(/(^[ \t]*(?:Beste|beste|Hoi|hoi|Dag|dag|Hallo|hallo)[ \t]+)\p{Lu}\p{Ll}+(?:[-']\p{Lu}?\p{Ll}+)?(?=[,!:]|[ \t]*$)/gmu, '$1[naam]')
    .replace(/\b\p{Lu}\p{Ll}+(?:[-']\p{Lu}?\p{Ll}+)?(?=,[ \t]+(?:de[ \t]+)?(?:partner|vriendin|vriend)[ \t]+van[ \t]+(?:de[ \t]+)?(?:vader|moeder)\b)/gu, '[naam]')
    .replace(/\b(\p{Lu}\p{Ll}+)[ \t]+en[ \t]+(\p{Lu}\p{Ll}+)(?=[ \t]+(?:zijn|waren|hebben|zagen|kregen|vroegen|gingen|komen|gaan|blijven|willen|mogen)\b)/gu,
      (match, a, b) => COMMON_WORDS.has(a.toLowerCase()) || COMMON_WORDS.has(b.toLowerCase()) ? match : '[naam] en [naam]');
}
export function suggestPrivateDraft(text) {
  const original = normalize(text);
  const named = replaceLikelyNames(original);
  const masked = named.replace(medicalTerms, MEDICAL_MARKER);
  if (masked === named) {
    return named === original ? null : { text: named, status: NAME_REPLACEMENT_MESSAGE, marker: '[naam]' };
  }
  const proposed = maskContextNames(masked);
  const names = named === original && proposed === masked ? '' : ' Mogelijke namen zijn vervangen door [naam].';
  return {
    text: proposed,
    marker: MEDICAL_MARKER,
    status: 'Nog niet verstuurd. Ik heb op je apparaat medische termen vervangen door [medische informatie].' + names + ' Haal andere herkenbare details weg. Klopt de tekst nog? Verstuur hem dan opnieuw.'
  };
}
function rawText(message) {
  return typeof message?.content === 'string' ? message.content : Array.isArray(message?.content) ? message.content.map(part => part?.text || '').join(' ') : '';
}
// Exports are plain text; known standalone coaching headings must not be interpreted
// as names together with the first word of the following paragraph. Keep all other
// text (including bold text) subject to the identifier checks.
const COACH_HEADING = /^(?:privacymelding|analyse|emotie\s*(?:&|en)\s*afstand(?:\s*\(emotiemeter\))?|emotiemeter|stop\s*[–—-]\s*kijk\s*[–—-]\s*kies|communicatiemethode|voorbeeldreactie|voorbeeld\s*reactie|mogelijk\s+antwoord|herstel\s*(?:&|en)\s*regie[ -]?check|leerregel)$/iu;
function assistantPrivacyText(value) {
  return value.split(/\r?\n/).map(line => {
    const plain = line.replace(/\*\*/g, '').replace(/^\s*(?:#{1,6}\s+|\d{1,2}[.)]\s+)/, '').trim();
    // Insert punctuation instead of an empty line: name matching spans whitespace.
    return COACH_HEADING.test(plain.replace(/:\s*$/, '')) ? '.' : line.replace(/\*\*/g, '');
  }).join('\n');
}
export function privacyFinding(messages) {
  if (!Array.isArray(messages)) return {kind:'identifier', index:-1};
  for (let index=0; index<messages.length; index++) {
    const message = messages[index];
    const value = normalize(rawText(message));
    const own = message?.role === 'assistant' ? assistantPrivacyText(value) : value;
    const checked = own.replace(safePhrases, '');
    if (identifiers.some(pattern => pattern.test(checked)) || replaceLikelyNames(checked) !== checked) return {kind:'identifier',index};
    if (message?.role !== 'assistant' && (specificSensitive.test(checked) || concreteSensitive.some(pattern=>pattern.test(checked)))) return {kind:'sensitive',index};
  }
  return null;
}
export function privacyIssue(messages) { return Boolean(privacyFinding(messages)); }
