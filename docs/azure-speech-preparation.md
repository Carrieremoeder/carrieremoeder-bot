# Inspreken via Azure (voorbereid, NIET actief)

De geluidsbalk werkt lokaal. De server ondersteunt optionele Azure Fast Transcription, maar alleen met alle vier instellingen:
- BOT_SPEECH_ENABLED=true
- BOT_SPEECH_PRIVACY_VERIFIED=true (pas na gedocumenteerde vrijgave)
- AZURE_SPEECH_REGION=westeurope of northeurope
- AZURE_SPEECH_KEY (secret van de betreffende Speech-resource; niet de Azure OpenAI-sleutel).

Productie: alle flags uit laten totdat Masha de concrete resource, de DPA en internationale toegang, bewaartermijnen, uitgeschakelde audio-/inhoudlogging, Cloudflare route/logging en privacyverklaring/register heeft gecontroleerd en de DPIA heeft geaccordeerd. Stel Azure-budget/quota en rate limiting in vóór vrijgave. Verifieer met fictieve audio op iPhone/Safari en Android/desktop en controleer netwerkgedrag. Geen batchmodus, diarization, externe fallback of klantidentificatie richting Azure. Alleen bij bewuste Stop en schrijf uit; bij overschrijding of onderbreking geen upload. Het transcript verschijnt als concept.

Microsoft: https://learn.microsoft.com/en-us/legal/cognitive-services/speech-service/speech-to-text/data-privacy-security (Fast Transcription no-data-trace), https://learn.microsoft.com/en-us/rest/api/speechtotext/transcriptions/transcribe (API), https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support (Nederlands).
