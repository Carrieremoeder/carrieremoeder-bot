import * as K from './designTokens.js';

// Vaste links naar opzeggen, herroepen en de voorwaarden. Staan ook op het inlogscherm,
// zodat herroepen en opzeggen zonder inloggen te vinden zijn (wettelijk verplicht).
export const LINKS = [
  { href: 'https://www.meestermasha.nl/herroepen-bot', label: 'Herroepen (binnen 14 dagen)' },
  { href: 'https://www.meestermasha.nl/opzeggen-bot', label: 'Abonnement opzeggen' },
  { href: 'https://www.meestermasha.nl/gebruiksvoorwaarden-bot', label: 'Gebruiksvoorwaarden' },
  { href: 'https://www.meestermasha.nl/privacybeleid', label: 'Privacyverklaring' }
];

export default function AccountLinks({ style }) {
  const link = { color: K.kleur.tekstMeta, textDecoration: 'underline', textUnderlineOffset: '3px' };
  return <nav aria-label="Abonnement en voorwaarden" style={{ fontSize: '11px', lineHeight: 1.9, color: K.kleur.tekstMeta, ...style }}>
    {LINKS.map((l, i) => <span key={l.href}>
      {i > 0 && <span aria-hidden="true"> · </span>}
      <a href={l.href} target="_blank" rel="noopener" style={link}>{l.label}</a>
    </span>)}
    <details style={{ marginTop: '6px' }}>
      <summary>Privacy bij het bewaren van een gesprek</summary>
      <p>Je kunt vrijwillig één gesprek 30 dagen en een concept maximaal 30 minuten versleuteld in deze browser bewaren. Beide opties staan standaard uit. Herstellen kan alleen na inloggen met hetzelfde account. Een onbevoegde met toegang tot een ontgrendeld apparaat of ingelogde browser kan mogelijk meekijken. Uitloggen of uitschakelen verwijdert de lokale kopie voor zover de browser dit toelaat. Wij houden geen centraal gespreksarchief bij. Bij een nieuw bericht verwerkt de coach de gecontroleerde tekst en beperkte recente context om te antwoorden.</p>
      <p>Verwijder namen, herkenbare details en gevoelige gegevens vóór je iets deelt. Je kunt zelf een geanonimiseerd gesprek downloaden; bewaar het uitsluitend op een eigen beveiligd apparaat. Oude browserkopieën worden bij het openen waar mogelijk gewist; je kunt ook de sitegegevens van de Bot wissen.</p>
      <p><a href="https://www.meestermasha.nl/dpia-bot" target="_blank" rel="noopener" style={link}>Openbare DPIA</a></p>
    </details>
  </nav>;
}
