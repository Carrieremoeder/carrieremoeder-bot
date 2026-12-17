# Lokale opname en transcriptie (proefversie)

Voor browsers zonder de expliciete lokale Web Speech API. Nieuw: eigen microfoon met een lokaal Whisper-tiny-model, maximaal drie minuten per opname. Niets wordt naar de coach verstuurd totdat de klant tekst nakijkt en zelf Versturen kiest.

- Eerste expliciete installatie: circa 64 MiB software/model via dezelfde bot-origin. Modelversie en SHA-256 per bestand vastgezet in scripts/prepare-dictation.mjs; de pakketlock bevat de runtimeversie. Cloudflare ontvangt niet meer dan statische downloads; tijdens opname/inferentie is geen netwerk nodig. Geen externe model-CDN in de browser.
- De worker laadt uitsluitend vooraf bepaalde statische bronnen en blokkeert fetch tijdens transcriptie. De worker krijgt geen sessietoken. CSP beperkt netwerk tot de eigen origin. Audio blijft in tijdelijk RAM, geen MediaRecorder-bestand, localStorage, opnamecache of audio-API. Bibliotheek-interne tijdelijke kopieën vallen onder garbage collection; geen garantie op forensisch wissen.
- Bij stop, annuleren, tab verbergen, uitloggen of gesprek wisselen worden tracks gestopt; annuleren beëindigt ook de worker. Geen automatische cloudfallback. De browser kan toestemmingen en statische softwarecaches beheren.
- De kleine meertalige modelvariant is niet gelijkwaardig aan ChatGPT-transcriptie qua nauwkeurigheid; herkenningsfouten of verzonnen woorden zijn mogelijk. Controle vóór versturen is noodzakelijk.

## Technische test 17 december 2026
Vite-productiebundel en modelbestanden voorbereid. Headless Chromium met virtuele microfoon en lokaal gegenereerde fictieve Nederlandse spraak: model geladen, opname gestart, tekst ontvangen (met herkenningsfouten), nul netwerkverzoeken tijdens opname en inferentie. Testserver met dezelfde worker-CSP. Een echte iPhone/Safari of Android is nog niet gevalideerd; bij gebruik als proefversie markeren. Test ook toestemming weigeren, annuleren, achtergrond, uitloggen, beperkte geheugenruimte, offline na downloaden en meerdere opnames. Bij afwijking de functie uitschakelen; geen cloudfallback.

Model: https://huggingface.co/Xenova/whisper-tiny/tree/5332fcc35e32a33b86612b9a57a89be7906102b1 (Apache-2.0). Transformers.js 3.8.1 (Apache-2.0); ONNX Runtime (MIT).
