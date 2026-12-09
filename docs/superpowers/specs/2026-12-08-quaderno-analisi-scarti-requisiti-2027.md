# Analisi scarti — Quaderno di Campagna 2027

Data: 2026-12-08 · Base: `main` a `3dfdb39` (Fasi 0–5 già integrate) · Fonte requisiti: comunicazione di categoria ricevuta dall'utente (Reg. UE 2023/564, Reg. UE 2025/2203, DM MASAF n. 696551 del 30/12/2025, Circolare AGEA n. 21371/2024, Istruzioni operative n. 58/2024). Le esenzioni all'invio citate nella comunicazione sono **ipotesi di bozza**, non norma definitiva.

Limite: analisi del codice e degli schemi SQL, non una prova su dati reali. Conformità legale non dichiarabile senza revisione specialistica e validazione di un CAA.

## Esito in una riga
La [prova su database](../plans/2026-12-08-quaderno-prova-database-RECAP-claude.md) ha rilevato un problema nelle rettifiche e nell’annullamento. Mancano i controlli sul **tempo** (30 giorni), la **conservazione** a prova di cancellazione, i **dati di esenzione** dell'azienda, la **fonte idrica** delle irrigazioni e parte dei dati su **concimazioni, macchine e abilitazioni**. Mancano 24 giorni al 1/1/2027.

## Matrice requisito → stato
Stati: OK = coperto · PARZ = coperto in parte · MANCA = assente.

| # | Requisito (fonte) | Stato | Cosa c'è oggi | Cosa manca |
|---|---|---|---|---|
| 1 | Trattamento: data, prodotto, dose, coltura, superficie (Reg. 1107/2009 art. 67) | OK | `treatment_register` con data, ora, prodotto, n. autorizzazione, sostanza attiva, lotto, dose e unità, superficie, EPPO, BBCH, avversità, carenza, miscela; `treatmentCompletenessService` segnala campi mancanti | — |
| 2 | Trattamenti su colture, **sementi e prodotti agricoli** (AGEA 58/2024) | PARZ | solo trattamenti su coltura/filare/aiuola | campo «oggetto trattato» (coltura / sementi / prodotto stoccato) e relativi vincoli |
| 3 | Registrazione **entro 30 giorni** dall'uso; fino al 2029 possibile 31 gennaio anno successivo | MANCA | `treatment_date` libera, nessun confronto con la data di inserimento, nessun avviso | calcolo ritardo, avviso a scadenza, marcatura «registrato in ritardo», regime configurabile (30 gg / 31 gen) perché la proroga italiana non è ancora confermata |
| 4 | **Conservazione ≥ 3 anni** (art. 67) | PARZ | `DELETE`/`TRUNCATE` revocati, annullamento con motivo, tabella `treatment_register_revisions`, trigger di protezione | Il trigger blocca la cancellazione dei trattamenti. Altre attività rischiano la cancellazione o la perdita di accesso. L’8 dicembre 2026 si è deciso di archiviare l’orto intero con tutto il Quaderno consultabile. |
| 5 | Registro **concimazioni chimiche e organiche** | PARZ | `fertilizer_application_logs` ha `fertilizer_type` (organic/chemical/mineral/mixed), N-P-K, operatore, metodo; il quaderno mostra data, prodotto, dose, superficie | il quaderno non legge tipo, N-P-K né operatore; nessun calcolo dell'azoto apportato (kg N/ha); nessun export dedicato |
| 6 | Registro **irrigazioni** | PARZ | `watering_logs`: data, litri, durata, metodo, zona | volume per ettaro, fonte idrica |
| 7 | Irrigazioni: **concessione di attingimento** (bozza) | MANCA | nessun campo | fonte (pozzo, consorzio, corso d'acqua), n. concessione, scadenza, collegamento all'azienda |
| 8 | **Macchine** con certificato di controllo funzionale (PAN) | PARZ | `farm_equipment`: nome, tipo, matricola, ultima taratura, mesi di validità; avviso «verifica taratura» | n. certificato, data controllo funzionale distinta dalla taratura, ente, allegato; l'avviso scatta solo per esecuzioni del planner (`planner_execution_id`), non per inserimenti diretti |
| 9 | **Operatori** con abilitazione all'acquisto e all'utilizzo | PARZ | `farm_operators`: nome, n. patentino, scadenza; avviso solo se il prodotto ha `requires_license` e solo nel percorso planner | tipo abilitazione (acquisto/utilizzo), ente, data rilascio, allegato; controllo alla data del trattamento anche negli inserimenti diretti; distinzione titolare / terzista |
| 10 | Esclusione: **orti e giardini familiari** per autoconsumo | MANCA | l'onboarding raccoglie «autoconsumo», ma `farm_profiles` non ha alcun flag e il quaderno non lo usa | tipo profilo (professionale / familiare) e testi che spiegano cosa cambia |
| 11 | Esclusione dall'invio: **bio/integrato (SQNPI, UNI 11233) su tutta la superficie** (ipotesi) | MANCA | modulo certificazioni bio separato, non collegato al quaderno | stato certificazione per azienda, scadenza, copertura totale della SAU |
| 12 | Esclusione dall'invio: aziende **< 10 ha** interamente estensive / arboree / orticole-floricole-vivaistiche / prato-pascolo senza trattamenti (ipotesi) | MANCA | `farm_parcels.area_ha` ed `eppo_crop_code` consentono di sommare la superficie | categoria colturale per appezzamento (mappa EPPO → categoria), regola di calcolo «invio probabilmente non dovuto / dovuto / da verificare» |
| 13 | Primo anno: concimazioni solo per **ZVN**, **PSR secondo pilastro**, **fosfati minerali** (bozza) | MANCA | nessun dato | flag ZVN per appezzamento, adesione a interventi PSR, flag fosfato minerale (derivabile da `fertilizer_type` + P%) |
| 14 | **Collegamento al Piano Colturale Grafico** | OK | `farm_parcels.pcg_reference`, dati catastali, area, EPPO | import automatico dal SIAN (dipendenza esterna) |
| 15 | Fasi fenologiche (quaderno italiano più ampio del Reg. UE) | PARZ | BBCH registrato nel trattamento (ultima osservazione entro 14 giorni) | registro fenologico autonomo non richiesto dal Reg. UE; verificare se serve |
| 16 | Operazioni colturali | OK | `mechanical_work_register`, semine, trapianti, raccolte nel quaderno unificato | — |
| 17 | **Invio al SIAN** | Volutamente assente | `NotImplementedSianGateway` fallisce in modo chiuso, nessun dato trasmesso | formato e accesso ufficiali non disponibili: attendere circolare AGEA |
| 18 | Export per CAA/agronomo | OK | JSON validato con schema versionato, PDF, CSV | tracciato accettato dal CAA da confermare |

## Rischi da chiudere per primi (ordine)
1. **Termine di registrazione (#3).** Senza avviso l'utente non sa di essere in ritardo. Costo basso, valore alto.
2. **Conservazione (#4).** La rimozione dell’orto deve preservare tutto il Quaderno. Provare l’archiviazione sullo schema isolato. I vincoli dell’account restano invariati.
3. **Controlli su inserimento diretto (#8, #9).** Oggi patentino e taratura sono verificati solo nel percorso planner: chi registra a mano non vede gli avvisi.
4. **Flag azienda (#10–#13).** Senza questi dati l'app non può dire all'utente se è soggetto all'obbligo. Va presentato come stima, mai come esito legale.
5. **Fonte idrica e concessione (#6–#7)** e **dati concimazione nel quaderno (#5).**

## Piano di lavoro
Ogni voce chiude con `tsc` pulito, test verdi, revisione, commit e push. Funzioni di regola pure con test prima dell'interfaccia.

**Fase Q1 — tempo e conservazione (urgente)**
- Q1.1 Correggere le rettifiche e verificare il trigger di aggiornamento. Imporre `created_at` lato server e preservare la data originaria.
- Q1.2 `services/treatmentDeadlineService.ts` pura: `deadlineFor(date, regime)` (30 giorni; 31 gennaio anno successivo), `lateStatus(...)`: `ok | in_scadenza (≥20 gg) | tardivo`. Test sui bordi (29/30/31 giorni, fine anno, bisestile).
- Q1.3 Avvisi nel quaderno e nella lista trattamenti; impostazione del regime nel profilo azienda.
- Q1.4 Archiviare l’orto con tutto lo storico consultabile ed esportabile. Mantenere i collegamenti originali e separare la chiusura dell’account. Per i dettagli vale il [piano operativo Q1.6–Q1.8](../plans/2026-12-08-quaderno-q1-q4.md).

**Fase Q2 — dati azienda ed esenzioni**
- Q2.1 Migrazione `farm_profiles`: `profile_kind` (professional | family), `organic_cert` (none|bio|sqnpi|uni11233), `organic_cert_expiry`, `psr_second_pillar` bool, `water_concession_*` (vedi Q3).
- Q2.2 Migrazione `farm_parcels`: `crop_category` (estensiva | arborea | orticola | prato_pascolo), `nitrate_vulnerable_zone` bool.
- Q2.3 `services/obligationService.ts` pura: `obligationFor(farm, parcels, treatmentsCount)` → `{ send: 'dovuto' | 'probabilmente_non_dovuto' | 'da_verificare', reasons: string[], assumptions: string[] }`. Regole come configurazione versionata (`rules/obligation-2027.json`) perché sono ipotesi di bozza. Test per ogni caso della comunicazione, più i casi misti (azienda parte bio / parte no, 10 ha esatti, prato con trattamento).
- Q2.4 Pannello «Sei soggetto all'invio?» con testo prudente e rimando al CAA.

**Fase Q3 — concimazioni, irrigazioni, macchine, operatori**
- Q3.1 `campaignNotebookService`: leggere `fertilizer_type`, N-P-K, `operator_name`; mostrare e esportare; calcolo azoto apportato.
- Q3.2 Regola primo anno concimazioni: `fertilizationRequired(parcel, farm, product)` (ZVN, PSR, fosfato minerale), con test.
- Q3.3 Irrigazioni: tabella `water_sources` (tipo, n. concessione, scadenza) e `watering_logs.water_source_id`; volume per ettaro.
- Q3.4 Macchine: `farm_equipment.functional_check_number|date|expiry|body`; regola unica `equipmentStatus(equipment, date)` usata anche dagli inserimenti diretti.
- Q3.5 Operatori: `farm_operators.license_kind` (acquisto|utilizzo|entrambi), `license_issued`, `license_body`; regola `operatorStatus(operator, date)` per inserimenti diretti e planner.
- Q3.6 Trattamenti su sementi/prodotti stoccati: campo `treated_object` con vincoli.
- Q3.7 Allegati certificati (patentino, controllo funzionale) con storage privato.

**Fase Q4 — chiusura**
- Q4.1 Aggiornare export JSON (schema `ortomio-notebook-v2`), PDF e CSV con i nuovi campi; mantenere lettura v1.
- Q4.2 Aggiornare manuale e guide: scrivere cosa è coperto e cosa no, senza dichiarare conformità.
- Q4.3 Prova con un CAA o consulente su un export reale.

## Dipendenze esterne e domande aperte
- Conferma italiana della proroga al 31 gennaio dell'anno successivo (fino al 2029).
- Circolare AGEA 2027: contenuto definitivo, esenzioni, concimazioni primo anno, irrigazioni.
- Tracciato accettato dai CAA e accesso API SIAN per software terzi.
- Intervalli PAN del controllo funzionale per tipo di attrezzatura (non assunti in questa analisi).
- Periodo di conservazione richiesto oltre i 3 anni dell'art. 67.

## Non-obiettivi
Dichiarare conformità, trasmettere al SIAN, sostituire il CAA.
