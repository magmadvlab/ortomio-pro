# Spec — Quaderno 2027, chiusura degli scarti (Q1–Q4)

Data: 2026-12-08 · Stato: bozza per approvazione · Origine: `docs/superpowers/specs/2026-12-08-quaderno-analisi-scarti-requisiti-2027.md` · Piano: `docs/superpowers/plans/2026-12-08-quaderno-q1-q4.md`
Base di codice: `main` con Fasi 0–5 integrate (`services/campaignNotebookService.ts`, `services/treatmentCompletenessService.ts`, `components/quaderno/*`, `app/app/quaderno/page.tsx`, migrazioni `20261208*`).

## Problema
L’app non aiuta l'utente su sei punti richiesti o attesi dalla normativa 2027: termine di registrazione, conservazione, soggezione all'obbligo, dati di concimazione e irrigazione, controlli su macchine e operatori, trattamenti su sementi e prodotti stoccati. Scadenza operativa: 1/1/2027.

## Principi
1. **Mai dichiarare conformità.** L'app segnala e stima; la decisione resta all'utente e al CAA. Ogni esito di soggezione porta le sue ipotesi in chiaro.
2. **Regole come dati.** Termini, soglie ed esenzioni stanno in configurazione versionata (`rules/*.json`) con data di validità, perché la bozza AGEA può cambiare.
3. **Una sola regola, più ingressi.** Verifica patentino, taratura e termini è una funzione pura usata sia dal percorso planner sia dagli inserimenti diretti.
4. **Dati privati e storico intatto.** Nessuna modifica rende un record storico meno conservato di oggi. Migrazioni senza perdita di dati, con RLS e `search_path=''` come le esistenti.
5. **Dato mancante non è dato falso.** Se manca un'informazione, l'esito è «da verificare», mai «non dovuto».

## Requisiti (accettazione = test automatici + verifica manuale indicata)

### Q1 — Tempo e conservazione
- **R1.1 Termine.** `deadlineFor(treatmentDate, regime)`: regime `standard` = data + 30 giorni; regime `annual` = 31 gennaio dell'anno successivo (ipotesi da confermare per l’Italia). Il regime è una scelta del profilo azienda, predefinito `standard`.
- **R1.2 Stato ritardo.** Usare `Europe/Rome`. Calcolare il ritardo delle righe registrate dalla data effettiva di trattamento e dalla registrazione attendibile. Per i piani ancora senza registro collegato, solo un’esecuzione confermata permette di calcolare `in_scadenza` dal giorno 20 o segnalare il termine superato. Una data prevista da sola non prova un trattamento. Testare giorni 19/20/29/30/31, anno bisestile, fine anno, piano annullato e duplicati.
- **R1.3 Visibilità.** Nel quaderno e nella lista trattamenti compare «Registrato in ritardo» o «Da registrare entro il …». Compare anche nel PDF/JSON/CSV (campo `lateness`, `deadline`).
- **R1.4 Data di inserimento affidabile.** Il server sovrascrive `created_at` all’inserimento e ne impedisce ogni modifica, anche con una motivazione. Per i dati pregressi non verificabili indicare «da verificare». Rettifica e annullamento producono una revisione ciascuno senza alterare la data iniziale.
- **R1.5 Conservazione.** La rimozione di un orto con registrazioni archivia l’orto intero e conserva collegamenti, proprietario, storico ed etichette. Sono inclusi trattamenti e revisioni, concimazioni, irrigazioni, lavorazioni, semine, trapianti e raccolti. Verificare anche richieste dirette al database, errori e operazioni concorrenti. Nessuna modifica ai vincoli dell’account in questa fase.
- **R1.6 Consultazione.** L’orto scompare dagli attivi. Il proprietario può aprire «Orti archiviati», consultare ed esportare il Quaderno anche senza altri orti attivi. Verificare che un secondo utente non possa consultarlo, esportarlo o archiviarlo. L’export non autorizza la cancellazione.

### Q2 — Dati azienda ed esenzioni
- **R2.1 Tipo profilo.** `farm_profiles.profile_kind` ∈ `professional` | `family`. Se `family`, il quaderno mostra che l'obbligo non si applica agli orti familiari per autoconsumo e rimanda al CAA per conferma. Il valore non blocca la registrazione volontaria.
- **R2.2 Certificazione.** `farm_profiles.organic_cert` ∈ `none` | `bio` | `sqnpi` | `uni11233` | `mixed_unknown`, con `organic_cert_expiry` e `cert_covers_all_area` (bool).
- **R2.3 Categoria colturale.** `farm_parcels.crop_category` ∈ `estensiva` | `arborea` | `orticola_floricola_vivaistica` | `prato_pascolo` | `mista_non_definita`. Proposta automatica da `eppo_crop_code` tramite tabella di mappatura modificabile.
- **R2.4 ZVN e PSR.** `farm_parcels.nitrate_vulnerable_zone` (bool, da dichiarazione utente) e `farm_profiles.psr_second_pillar` (bool).
- **R2.5 Calcolo soggezione.** `obligationFor(farm, parcels, usage)` → `{ send: 'dovuto' | 'probabilmente_non_dovuto' | 'da_verificare', reasons, assumptions, rulesVersion }`. Casi minimi testati:
  - orto `family` → `probabilmente_non_dovuto`;
  - bio/integrato su **tutta** la superficie e certificazione valida → `probabilmente_non_dovuto`;
  - tutte le particelle estensive, totale < 10 ha → `probabilmente_non_dovuto`; stessa regola per solo arboree, solo orticole-floricole-vivaistiche;
  - prato/pascolo senza alcun trattamento, concimazione o spandimento registrato → `probabilmente_non_dovuto`; con un solo trattamento → `da_verificare`;
  - categorie miste, superficie esattamente 10 ha, certificazione scaduta o parziale, dati mancanti → `da_verificare`;
  - altrimenti → `dovuto`.
- **R2.6 Regole versionate.** Le soglie (10 ha) e le categorie stanno in `rules/obligation-2027.json` con `validFrom`, `status: "bozza"`, fonte. Cambiarle non richiede modificare il codice.
- **R2.7 Interfaccia.** Pannello «Sei soggetto all'invio?» con esito, motivi, ipotesi e frase fissa: «Stima basata su una bozza. Conferma con il tuo CAA». Nessuna parola come «conforme» o «a norma».

### Q3 — Concimazioni, irrigazioni, macchine, operatori, sementi
- **R3.1 Concimazioni nel quaderno.** Il quaderno legge e mostra `fertilizer_type`, N-P-K, `operator_name`; l'export li include. Calcolo `nitrogenKgPerHa(dose, unit, nPercent, areaSqm)` con test sulle unità `kg, g, L, ml, kg/ha, L/ha`; se mancano dati, `null`, mai 0.
- **R3.2 Concimazione da registrare.** `fertilizationRequired(parcel, farm, product, year)` → `si` | `no` | `da_verificare` secondo la bozza (primo anno: ZVN, PSR, fosfato minerale). Regola in configurazione versionata. Fosfato minerale = `fertilizer_type` in (`mineral`,`chemical`) con P > 0.
- **R3.3 Irrigazioni.** Tabella `water_sources` (tipo: pozzo | consorzio | corso_acqua | acquedotto | altro; n. concessione; ente; scadenza; note) per azienda; `watering_logs.water_source_id` opzionale; volume per ettaro calcolato quando c'è la superficie. Concessione scaduta alla data dell'irrigazione → avviso «Verifica concessione».
- **R3.4 Macchine.** `farm_equipment`: `functional_check_number`, `functional_check_date`, `functional_check_expiry`, `functional_check_body`, allegato opzionale. `equipmentStatus(equipment, date)` → `ok` | `controllo_scaduto` | `controllo_mancante` | `taratura_scaduta`. L'intervallo non è fissato nel codice: viene dal dato (`expiry`) e, per la taratura, da `calibration_months`.
- **R3.5 Operatori.** `farm_operators`: `license_kind` ∈ `acquisto` | `utilizzo` | `entrambi`, `license_issued`, `license_body`, `license_expiry`, allegato opzionale. `operatorStatus(operator, date, productRequiresLicense)` → `ok` | `scaduto` | `mancante` | `non_richiesto`.
- **R3.6 Stessi avvisi ovunque.** Planner, operazioni unificate, registrazione diretta e API devono conservare dati storici di macchina e operatore verificati lato server. Applicare gli stessi controlli e messaggi anche in assenza di `planner_execution_id`. Verificare `register_warnings` dopo la scrittura.
- **R3.7 Oggetto trattato.** `treatment_register.treated_object` ∈ `coltura` | `sementi` | `prodotto_stoccato`, predefinito `coltura`. Per `sementi` e `prodotto_stoccato` non sono obbligatori filare/appezzamento ma lo sono lotto e quantità; `missingTreatmentFields` si adegua.
- **R3.8 Allegati.** Certificati (patentino, controllo funzionale, concessione) in storage privato per utente, con URL firmato a scadenza breve; nessun accesso pubblico.

### Q4 — Esport, documenti, verifica
- **R4.1 Export.** Schema `ortomio-notebook-v2` con i nuovi campi (`lateness`, `deadline`, `treatedObject`, `fertilizerType`, `npk`, `nitrogenKgPerHa`, `waterSource`, `equipmentCheck`, `operatorLicenseKind`). La lettura di v1 continua a funzionare. Validazione con `notebookSchema` aggiornato.
- **R4.2 Documentazione utente.** `docs/manual` e le guide dicono cosa il quaderno copre e cosa no; nessuna dichiarazione di conformità.
- **R4.3 Verifica esterna.** Un consulente o un CAA riceve un export reale (dati di prova) e segnala le differenze dal tracciato atteso. Esito annotato nella spec.

## Non-obiettivi
Dichiarare conformità. Trasmettere al SIAN. Importare il PCG dal SIAN. Registro fenologico autonomo. Sostituire il CAA.

## Rischi
- **Bozza AGEA cambia** → regole in file versionati e `status: "bozza"` mostrato all'utente.
- **Migrazione su dati reali** → preservare le righe storiche, verificare funzioni e trigger su copia isolata; nessun `NOT NULL` senza default; prova su copia del database.
- **Falsa sicurezza** → l'esito `probabilmente_non_dovuto` non nasconde mai la registrazione e non disattiva il quaderno.
- **Archivio** → conservare orto e collegamenti. Verificare consultazione ed esportazione su una copia isolata dello schema con dati sintetici.
- **Proroga 31 gennaio non confermata** → il regime `annual` resta selezionabile ma l'interfaccia scrive che è «da confermare».

## Domande aperte (per l'utente / il consulente)
1. L'Italia concede il regime del 31 gennaio dell'anno successivo? Fino a conferma, predefinito `standard`.
2. Soglia e categorie definitive di esenzione (circolare AGEA 2027).
3. Intervalli PAN per il controllo funzionale per tipo di attrezzatura.
4. Obbligo di conservazione oltre i tre anni dell'art. 67.
5. Formato richiesto dai CAA per l'import.
6. Via di accesso SIAN per software terzi: una sintesi AI (non verificata, fonti non apribili dal sandbox) cita un servizio SIAN «adozione del quaderno di campagna elettronico» (`quadcamp`, portale pre-esercizio) e gestionali privati collegati al fascicolo aziendale. Da verificare su fonte ufficiale: accesso, tracciati, accreditamento. Finché non è chiarito, `services/sian/` resta spento.
