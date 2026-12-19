// Shared deterministic, deliberately conservative minimisation. Never a guarantee
// of anonymity. Do not retain or transmit matched excerpts.
export const PRIVACY_MESSAGE = 'Ik kan dit bericht nog niet veilig verwerken. Laat namen, contactgegevens en herkenbare details weg; omschrijf gevoelige informatie alleen als een algemene situatie, bijvoorbeeld “een lastige afspraak”. Begin zo nodig een nieuw gesprek. Bij direct gevaar: bel 112. Bij zorgen over huiselijk geweld of kindveiligheid: Veilig Thuis 0800-2000.';
const identifiers = [
  /[\p{L}\p{N}._%+-]+\s*@\s*[\p{L}\p{N}.-]+\.[\p{L}]{2,}/iu,
  /(?:https?:\/\/|www\.)\S+/iu,
  /\b\d{4}\s?[a-z]{2}\b/iu,
  /(?:\+31|0031|0)[\s().-]*\d(?:[\s().-]*\d){8}\b/u,
  /\b\d{8,}\b/u,
  /\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/u,
  /\b(?:straat|laan|weg|plein|kade|gracht|dijk)\s+\d{1,4}\b/iu,
  /\b[\p{L}]+(?:straat|laan|weg|plein|kade|gracht|dijk)\s+\d{1,4}\b/iu,
  /\b(?:bsn|rijksregisternummer|paspoortnummer|dossiernummer|kenteken)\b/iu,
  /\b(?:heet|naam is|achternaam|geboren op|woont op|adres is|school heet)\s+\S+/iu,
  /\b\p{Lu}\p{Ll}{1,}(?:\s+(?:van|de|der|den|ten|ter|het|von)){0,2}\s+\p{Lu}\p{Ll}{1,}\b/u,
];
const sensitive = /\b(?:diagnos\w*|adhd|autis\w*|ptss|depress\w*|bipolair\w*|medicijn\w*|medicatie|ziekte\w*|psychose\w*|therap\w*|psychiatr\w*|verslav\w*|drugs\w*|strafblad|strafzaak|veroordeeld|veroordeling\w*|verdacht\w*|aangifte\w*|arreste\w*|misbruik\w*|verkracht\w*|mishandel\w*|zelfmoord\w*|zelfdoding\w*|suïcid\w*|seksueel\w*|homoseks\w*|biseks\w*|transgender\w*|religie\w*|geloofsovertuiging\w*|etniciteit|politieke\s+voorkeur|vakbond\w*|genetisch\w*|biometrisch\w*)\b/iu;
export function privacyIssue(messages) {
  if (!Array.isArray(messages)) return true;
  return messages.some(message => {
    const raw = typeof message?.content === 'string' ? message.content : Array.isArray(message?.content) ? message.content.map(part => part?.text || '').join(' ') : '';
    const value = raw.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu, '');
    // Assistant content can contain general safety referrals; never send direct contact identifiers
    // originating from user messages. User history is rechecked on every request.
    const checked = message?.role === 'assistant' ? value.replace(/Veilig Thuis|0800-2000|0800-0113|113 Zelfmoordpreventie/gi, '') : value;
    return identifiers.some(pattern => pattern.test(checked)) || sensitive.test(checked);
  });
}
