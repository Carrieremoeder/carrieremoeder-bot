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
      <p>Je kunt ervoor kiezen je laatste gesprek in deze browser te bewaren om later verder te gaan. De browser bewaart alleen de tekst van dat gesprek en een code om het aan je account te koppelen. De lokale kopie van het gesprek wordt niet naar een opslagserver gestuurd. Als je een nieuw bericht verstuurt, verwerkt de coach je bericht en de recente gesprekstekst om te antwoorden.</p>
      <p>De keuze staat standaard uit. Gebruik ze alleen op je eigen apparaat. Je kunt de lokale kopie wissen via het gesprekkenmenu, door uit te loggen of door de sitegegevens van de Bot te wissen. Na 30 dagen zonder update van de lokale kopie vervalt die en wordt ze bij het volgende bezoek verwijderd.</p>
    </details>
  </nav>;
}
