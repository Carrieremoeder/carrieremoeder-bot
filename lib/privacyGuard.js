// Shared deterministic minimisation, not a guarantee of anonymity.
// Never retain or transmit the matched excerpts; use only fixed feedback.
export const PRIVACY_MESSAGE = 'Laat namen, contactgegevens en andere herkenbare details weg en probeer opnieuw.';
export const SENSITIVE_PRIVACY_MESSAGE = 'Omschrijf de situatie zonder specifieke medische, strafrechtelijke of andere gevoelige persoonsgegevens. De algemene context (bijvoorbeeld een conflict of een afspraak) mag je wel delen. Bij direct gevaar: bel 112. Bij zorgen over huiselijk geweld of kindveiligheid: Veilig Thuis 0800-2000.';
export const HISTORY_PRIVACY_MESSAGE = 'In een eerder bericht staan mogelijk herkenbare of gevoelige gegevens. Begin een nieuw gesprek en geef de noodzakelijke context in algemene woorden.';
export const NAME_REPLACEMENT_MESSAGE = 'Ik heb een mogelijke naam vervangen door [naam]. Controleer de tekst en verstuur hem opnieuw.';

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
  /\b\p{Lu}\p{Ll}{1,}(?:\s+(?:van|de|der|den|ten|ter|het|von)){0,2}\s+\p{Lu}\p{Ll}{1,}\b/u,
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
function rawText(message) {
  return typeof message?.content === 'string' ? message.content : Array.isArray(message?.content) ? message.content.map(part => part?.text || '').join(' ') : '';
}
export function privacyFinding(messages) {
  if (!Array.isArray(messages)) return {kind:'identifier', index:-1};
  for (let index=0; index<messages.length; index++) {
    const message = messages[index];
    const value = normalize(rawText(message));
    const checked = value.replace(safePhrases, '');
    if (identifiers.some(pattern => pattern.test(checked)) || replaceLikelyNames(checked) !== checked) return {kind:'identifier',index};
    if (message?.role !== 'assistant' && (specificSensitive.test(checked) || concreteSensitive.some(pattern=>pattern.test(checked)))) return {kind:'sensitive',index};
  }
  return null;
}
export function privacyIssue(messages) { return Boolean(privacyFinding(messages)); }
