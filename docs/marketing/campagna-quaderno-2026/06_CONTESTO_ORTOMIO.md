# 06 — Il Quaderno dentro OrtoMio: landing, video, posizionamento

Data: 8 dicembre 2026 · Fonti lette: `PRODUCT.md`, `components/landing/sections/*`, `docs/video/BRIEF_VIDEO_ORTOMIO_2026-10-25.md`, `video-ortomio/*`, `video-ortomio/post-social-v1.md`.

## 1. Cosa racconta già OrtoMio (landing, in ordine)
| Sezione | Messaggio |
|---|---|
| Hero + ProductFilm | «Dal segnale alla decisione, senza perdere il perché.» Video «OrtoMio in 46 secondi» (`public/video/ortomio-orchestratore.mp4`) |
| ProductGallery | Pianta per pianta: 273 alberi, salute, consigli con il loro perché, semenzaio, diario della pianta |
| ReasonWhy, DecisionScenario, PillarTransparency | Priorità del giorno spiegate: dati usati, dati mancanti, costo del ritardo, alternative. La decisione resta umana |
| PrecisionEvidence | Origine del dato dichiarata: misurato, stimato, mancante |
| PlantIntelligence, PillarTraceability | Carta d'identità della pianta, storia dal semenzaio al raccolto |
| CertificationEvidence | Evidenze per biologico, GlobalG.A.P., filiera: OrtoMio raccoglie, l'organismo certifica |
| **CampaignNotebook** | **Quaderno di campagna digitale · Beta**: registra, controlla, esporta |
| PlanningMemory, SpecialistCrops | Piano colturale e rotazioni; orticole, vigneto, oliveto, frutteto |
| AudienceSplit, FinalCta | Aziende e consulenti; CTA unica «Prenota la prova guidata» |

## 2. Video già prodotti
| Video | Pubblico | Gancio | Nota per questa campagna |
|---|---|---|---|
| Titolare (`OrtoMio-Titolare-*`, ~63 s) | Azienda | «Sono le sei. Il quaderno da una parte, le foto sul telefono…» | Apre già con il **quaderno di carta**: il nuovo video può chiudere quel cerchio |
| Tecnico (`OrtoMio-Tecnico-*`, ~32 s) | Consulente | «Perché abbiamo trattato quel vigneto?» | Il registro con storico risponde alla stessa domanda |
| Brevi per coltura (`OrtoMio-*` in `Brevi.tsx`) | Specialisti | Ravaz, mosca olearia, ticchiolatura | Esempi di difesa che finiscono nel registro |
| Landing «OrtoMio in 46 secondi» | Tutti | Orchestratore delle decisioni | — |

Voce di tutti i video: Adriatico. CTA di tutti: «Prenota la prova guidata · ortomioapp.it». Il nuovo video resta nella stessa serie.

## 3. Come si collega il Quaderno al resto (proposta)
Il Quaderno è la **porta d'ingresso**: il titolare arriva per un obbligo (stare in regola) e trova un prodotto che fa di più con gli stessi dati.

- **Registri una volta, serve tre volte:** lo stesso trattamento finisce nel registro per i controlli, nella storia del filare/pianta e nelle evidenze per le certificazioni (sezioni PillarTraceability e CertificationEvidence).
- **Dal perché al registro:** il consiglio spiegato del mattino diventa, a lavoro finito, la riga del quaderno. Nessuna doppia scrittura.
- **Messaggio ponte:** «Il quaderno in regola. E accanto a ogni trattamento, il suo perché.»

Funnel: annuncio «stare in regola» → sezione `#quaderno-di-campagna` → video Titolare/Tecnico in retargeting → prova guidata.

## 4. Frasi della landing da rivedere (in conflitto con i principi vincolanti)
Segnalate, non modificate: decide il CEO.
| Sezione | Frase | Problema |
|---|---|---|
| ReasonWhySection | «Margine di errore azzerato» | Promessa di rischio zero (principio 2) |
| PlanningMemory | «01 · BASE AGRONOMICA CERTIFICATA» | «Certificata» senza certificazione (principio 3) |
| PlantIntelligence | «Tracciabilità totale dalla semina alla raccolta» | Assoluto non verificabile |
| PrecisionEvidence | «Zero stime al buio» | Accettabile solo se riferito alla dichiarazione dell'origine del dato |
| CampaignNotebook | «Il download non invia dati al SIAN o ad AGEA» | Vero, ma in chiave marketing meglio: «Il formato da consegnare lo concordi con il tuo CAA. Collegamento con il SIAN in sviluppo.» |

## Indicazioni per le demo · 12 dicembre 2026

Per mostrare il Quaderno non occorre attivare Copernicus o collegare sensori. Se la presentazione include NDVI, specificare che l’amministratore deve configurare Sentinel Hub. Per Smart Hub distinguere l’associazione del dispositivo dalla ricezione delle misure e dalla conferma della valvola. Segnalare a schermo le scene sintetiche e i dati simulati. Verificare i requisiti nel [documento commerciale](../../DOCUMENTO_COMMERCIALE_ORTOMIO_PRO_2026-08-15_APPROFONDITO.md).
