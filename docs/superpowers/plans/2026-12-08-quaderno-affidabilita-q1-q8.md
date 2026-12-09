# Quaderno di campagna · Piano esecutivo Q1–Q8

8 dicembre 2026 · Avvio autorizzato · [Stato parziale e collaudo](../reports/2026-12-08-quaderno-affidabilita-q1-q8.md) · [Specifica e fonti F1–F7](../specs/2026-12-08-quaderno-affidabilita-q1-q8.md) · Base [#180](https://github.com/magmadvlab/ortomio-pro/pull/180) a `c3b05199`

**Risultato atteso** — Ricostruire una campagna dai soli file consegnati, compresi gli interventi corretti o annullati, e riprodurre lo stesso storico dopo un ripristino. Le caselle indicano lavoro futuro. La [checklist della #180](../../quaderno/QDCA_VALIDAZIONE_CAMPO.md) registra separatamente le prove già svolte.

## Sequenza e responsabilità

Il [piano Q1–Q4 precedente](2026-12-08-quaderno-q1-q4.md) usa identificativi diversi. Per la corrispondenza usare la tabella nella nuova specifica. Conservare il lavoro di G1–G9 e le protezioni dell’archivio. Evitare di introdurre un secondo registro o una seconda copia degli eventi del planner.

| Ordine | Lavoro | Dipendenze | Prova di uscita |
|---|---|---|---|
| 0 | Inventario, dati sintetici e collaudo di base | Schema e sessioni di test | S0 |
| 1 | Fondazioni di Q5 e configurazione minima di Q6 | Inventario | S1 |
| 2 | Q1 tempi e import, Q2 quantità e luoghi | S1 | A1, A2 |
| 3 | Q3 concimazioni e acqua, Q4 documenti e ruoli | S1 e unità di Q2 | A3, A4 |
| 4 | Q5 export, conservazione e ripristino | Q1–Q4 | A5 e collaudo campo |
| 5 | Q6 regole territoriali, Q7 riesame AMS | Profili e fonti verificate | A6, A7 per campagna |
| 6 | Q8 interoperabilità | Specifiche e canale autorizzato | A8 in ambiente di prova |

Lo sviluppo può preparare prove locali e contratti dati mentre si reperiscono le fonti. Chi gestisce Supabase documenta migrazioni e ripristino. Agronomi e CAA verificano i casi operativi. Il referente normativo registra fonte e ambito delle decisioni. Il responsabile del rilascio valuta separatamente registro, PAC, AMS e SIAN.

## S0 · Verificare il punto di partenza

- [ ] **S0.1** Registrare commit, stato della PR e versione dello schema di staging. Inventariare colonne, chiavi esterne, vincoli, funzioni, trigger, permessi e regole di accesso per le fonti di `services/campaignNotebookService.ts`. Confrontare anche `packages/storage-cloud/SupabaseStorageProvider.ts` e `packages/storage-local/LocalStorageProvider.ts`. Documentare divergenze, in particolare su `fertilizer_application_logs`.
- [ ] **S0.2** Verificare sullo schema effettivo i prerequisiti da `20261208090000_treatment_register_eu_fields.sql` fino a `20261208190000_ministry_catalog_parcels.sql`. Su staging isolato con punto di ripristino applicare solo le migrazioni mancanti. Rispettare l’ordine `20261208200000`, `20261208210000`, `20261208220000`, `20261208230000`, `20261208240000`, `20261209001000`, `20261209002000`. Registrare errori e versioni. Non riscrivere migrazioni distribuite.
- [ ] **S0.3** Con dati sintetici preparare due aziende isolate, due committenti, un delegato, un profilo senza PAC, due campagne più una storica, un orto attivo e uno archiviato. Includere tutte le sette attività, tre utilizzi fitosanitari, una rettifica, un annullamento, un evento senza data attendibile e due zone simili. Conservare risultati attesi e conteggi per fonte.
- [ ] **S0.4** Eseguire i test di base indicati in fondo e la checklist SQL della #180. Salvare un campione v1 privo di dati reali. Ripetere i percorsi autenticati con due account su staging e una finestra anonima per il link condiviso. Registrare separatamente simulazioni, prove locali e prove remote.

**Uscita S0** — Matrice schema/codice, esito di ciascuna migrazione e campione ripetibile. Risolvere eventuali discrepanze prima di scrivere dati reali sui nuovi percorsi.

## S1 · Mettere in sicurezza lo storico prima dei nuovi inserimenti

- [ ] **S1.1** Disegnare le nuove migrazioni in `supabase/migrations/` con versioni univoche successive all’ultima disponibile. Privilegiare estensioni additive. Fissare per ogni evento azienda, orto, fonte, chiave originale, revisione, autore, istante server e riferimenti storici con provenienza. Riutilizzare le revisioni dei trattamenti. Definire come rappresentare semina e trapianto separati quando provengono dallo stesso lotto.
- [ ] **S1.2** Introdurre una chiave univoca per azienda, origine e operazione. Collegare salvataggio, revisione e impatto sul magazzino nella stessa transazione. Implementare protezioni su modifiche dirette, cancellazioni, scritture concorrenti e vincoli a cascata. Conservare RLS, privilegi minimi e `search_path` esplicito nelle funzioni privilegiate.
- [ ] **S1.3** Eseguire una simulazione del recupero storico, contare righe certe, ricostruite e irrisolte. Rendere il recupero ripetibile a lotti. Nessuna attribuzione silenziosa della parcella o del CUAA attuali ai dati storici. Escludere aggiornamenti a `created_at` e conservare i documenti originali.
- [ ] **S1.4** Definire in `rules/` e in un servizio condiviso il contratto delle regole con fonte, versione, stato di verifica, validità, profilo, territorio ed esito motivato. Applicare solo le regole confermate. Separare soglia di promemoria configurabile e termine normativo. Preparare lettori v1 e una versione v2 sperimentale dietro configurazione disattivabile.

**Uscita S1** — Doppio invio e ripresa dopo perdita di rete producono una sola operazione. Due correzioni concorrenti non si sovrascrivono. Nessun aggiornamento dello storico in un orto archiviato o appartenente a un altro utente.

## Q1 · Date, raccolta e importazione

- [ ] **Q1.1** Estendere `__tests__/precision-hub/registrationReminders.test.ts` e `qdcaCompliance.test.ts` nella stessa cartella con A1. Coprire origine cartacea, digitale, importata e ignota, mezzanotte italiana, giorni 22/23/30/31, anno bisestile, raccolte scalari, più colture sulla stessa parcella e lavori senza data effettiva.
- [ ] **Q1.2** Estendere schema e tipi per annotazione, supporto, conversione e provenienza. In `services/qdcaCompliance.ts` e `services/registrationReminders.ts` restituire esiti separati con termine, fonte, motivo e prossimo passo. Conservare la regola di `rules/deadline.json` dove applicabile. Escludere piani futuri e duplicati. Richiedere conferma per lavori in corso e lasciare chiusi i collegamenti esplicitamente annullati.
- [ ] **Q1.3** Integrare `app/app/quaderno/page.tsx`, `components/nutrition/TreatmentPlanner.tsx`, `components/quaderno/useRegistrationDay.ts` e `components/shared/TodayActions.tsx`. Mostrare una coda per registrazioni da completare anche fuori planner. Collegare gli avvisi alla raccolta pertinente. Distinguere le segnalazioni di carenza. Verificare l’aggiornamento al ritorno nell’app e al cambio di giorno.
- [ ] **Q1.4** Aggiungere importazione privata con anteprima CSV/XLSX, limiti su dimensioni e righe, celle non eseguibili, date e decimali italiani, mappatura delle unità, impronta del file e riferimenti alla riga. Confermare gli inserimenti validi e restituire un elenco degli scarti. Correggere una riga già importata tramite revisione motivata.
- [ ] **Q1.5** Provare due import dello stesso file, file riordinato, correzione, interruzione e ripresa. Confrontare registro, scarti e magazzino. Con un trattamento del 2 giugno e raccolta prevista l’8, osservare il promemoria prima dell’8. Documentare il trattamento prudenziale del pregresso 2026.

## Q2 · Quantità e luoghi

- [ ] **Q2.1** Aggiungere casi A2 in `__tests__/precision-hub/qdcaCompliance.test.ts` e `__tests__/regulatory-exports-admin/qdcaExport.test.ts`. Usare dati sintetici per totale, dose per ettaro, per miscela, per superficie o volume di struttura e per unità di sementi. Coprire precisione, valori impossibili, dati mancanti e unità incompatibili.
- [ ] **Q2.2** In `services/qdcaCompliance.ts` centralizzare la conversione con unità e precisione esplicite. Conservare input, area della coltura, porzione trattata, totale normalizzato e motivazione dei nulli. In `services/treatmentCompletenessService.ts` distinguere dato richiesto, facoltativo e da verificare per uso e prescrizione. Riconciliare la quantità con il magazzino mantenendo distinto il volume di miscela.
- [ ] **Q2.3** Estendere `components/quaderno/TreatmentFields.tsx`, `ParcelList.tsx`, `MinistryCatalog.tsx` e `TreatmentRevisions.tsx` nella stessa cartella. Registrare identificativi, campagna, porzione e valori del metodo scelto. Conservare il riferimento all’edizione del catalogo e all’etichetta pertinente. Verificare gli stessi vincoli sul server, attraverso planner, inserimento diretto e rettifica.
- [ ] **Q2.4** Portare i dati in `services/campaignNotebookService.ts` e `services/notebookExport.server.ts`. Provare 0,5 ha trattati su 2 ha e totale 1 L nel caso A2. Ripetere dopo cambio metodo, variazione della zona e passaggio da sementi a superficie. Controllare la copia pubblica per evitare esposizione di coordinate o riferimenti estranei.

## Q3 · Concimi, irrigazione e fertirrigazione

- [ ] **Q3.1** Rilevare le colonne realmente disponibili su `fertilizer_application_logs` e `watering_logs`. Confrontare la migrazione `20261119113000_row_operation_registers.sql`, i tipi e i provider. Riusare i campi già persistiti. Aggiungere solo quelli mancanti, inclusa la base del titolo dichiarato, e distinguere dato originale da valore derivato.
- [ ] **Q3.2** Estendere inserimento e modifica, inclusi `components/irrigation/WateringLogForm.tsx` e i percorsi di concimazione individuati in S0. Collegare fonte idrica, concessione, volume e superficie, apporto di concime e documento sostitutivo. Per la comunicazione del centro usare i riferimenti privati di Q4. Fino alla relativa verifica mantenerla in stato pendente.
- [ ] **Q3.3** Estendere la selezione delle colonne, i controlli per attività e la proiezione v2. Verificare con A3 la corrispondenza tra campi scritti, riletti ed esportati. Un rapporto NPK testuale ambiguo non autorizza a ricavare il P. Provare anche un prodotto organico con titolo dichiarato, un caso fuori profilo e una concessione scaduta alla data dell'uso.

## Q4 · Responsabilità e archivio documentale

- [ ] **Q4.1** Modellare incarichi limitati per azienda, soggetto, campagna e validità. Distinguere operatore censito e utente autorizzato. Definire versioni private dei documenti, collegamenti agli eventi e traccia delle sostituzioni. Creare regole di accesso per metadati e oggetti Supabase Storage, URL firmati brevi, controllo del tipo effettivo, limiti e gestione dei caricamenti interrotti.
- [ ] **Q4.2** Estendere `components/quaderno/FarmResources.tsx` e i dettagli di registro con fatture, deleghe, patentini, controlli funzionali, regolazioni e relative prove. Implementare percorsi alternativi per scheda del contoterzista e annotazione controfirmata. Collegare la sottoscrizione alla versione esatta. Una successiva rettifica richiede verifica della sottoscrizione.
- [ ] **Q4.3** In `services/notebookShare.server.ts`, `app/api/quaderno/share/route.ts`, `app/api/quaderno/shared/route.ts` e `app/app/export/page.tsx` consentire una consegna completa per committente oltre le 100 righe. Paginare la selezione, fissare l’insieme autorizzato e ricontrollarlo a ogni accesso. Conservare token protetti, scadenza, revoca, limiti di richiesta e separazione dagli allegati.
- [ ] **Q4.4** Provare A4 tramite UI e chiamate dirette. Coprire revoca durante la paginazione, URL scaduto, ID di un’altra azienda, operatore privo di accesso e orto archiviato. Controllare che copia e log non contengano token o documenti non assegnati. Verificare con il referente le modalità di firma e conservazione prima di presentarle come valide.

## Q5 · Export coerente e recupero

- [ ] **Q5.1** Completare S1 su tutte le fonti di `services/campaignNotebookService.ts`. Per gli export introdurre una lettura coerente lato database o una copia fissata per identificativi e revisioni. Evitare di mescolare pagine lette prima e dopo una modifica. In `app/api/export/handler.ts` verificare titolarità, periodo, formato e poteri di accesso anche per orti archiviati.
- [ ] **Q5.2** In `services/notebookExport.server.ts` definire lo schema v2 e generare `public/schemas/ortomio-notebook-v2.json`. Preservare `public/schemas/ortomio-notebook-v1.json` e provare la lettura del campione S0. Generare PDF, CSV e JSON dalla stessa proiezione, con ordinamento deterministico, unità e avvisi. Proteggere le celle CSV dalle formule e controllare impaginazione e testi lunghi nel PDF.
- [ ] **Q5.3** Preparare indice del fascicolo, versioni, conteggi, impronte, allegati selezionati e log di consegna. Aggiungere in Export periodo libero, più campagne, storico e richieste dell’autorità. Testare termine ordinario, richiesta anticipata, festività e calendario non disponibile. Mantenere separati i dati ammessi per committente.
- [ ] **Q5.4** Definire con il gestore tempi di recupero e perdita di dati tollerabile. Eseguire A5 su staging con oltre 500 eventi e backup distinto di database e file. Ripristinare in ambiente isolato. Confrontare conteggi per fonte, versioni, relazioni, impronte degli allegati e contenuto dei file al netto dei metadati di generazione. Verificare nuovamente autorizzazioni e revoche dopo il ripristino.
- [ ] **Q5.5** Aggiornare `docs/manual/47-quaderno-campagna.md`, `docs/manual/23-export-system.md`, guide contestuali e `components/landing/sections/CampaignNotebook.tsx` in base alle funzioni effettivamente attive. Eseguire `npm run docs:sync` e verificare le copie pubbliche. Collaudare navigazione annidata, tastiera, schermi stretti e assenza di orti attivi.

## Q6 · Regole territoriali e PAC

- [ ] **Q6.1** Estendere il profilo e la parcella tramite `types/farmRegistry.ts`, `services/farmRegistryService.ts`, `components/quaderno/FarmProfileForm.tsx` e `components/quaderno/ParcelList.tsx`. Aggiungere solo i dati che modificano la valutazione, con periodo di validità e origine.
- [ ] **Q6.2** Creare una tabella di decisione per profilo, campagna, regione, organismo, impegno, superficie e deroghe. Verificare separatamente CGO 1/5/7/8 e BCAA 6. Documentare il conflitto tra atti e rimandare alla verifica umana se resta irrisolto. Nessuna regola in bozza attiva automaticamente esenzioni o proroghe.
- [ ] **Q6.3** Eseguire A6 con profili affiancati e due versioni della regola. Pubblicare l’elenco dei territori coperti, i dati mancanti e il motivo di ogni esito.

## Q7 · Supporto al riesame AMS

- [ ] **Q7.1** Acquisire allegati 4 e 5 richiamati da F5 e verificare organismo, campagna e tabelle dei singoli controlli. Chiarire la finestra BCAA 6 prima di attivare il relativo calcolo. Distinguere i termini contenuti nelle comunicazioni individuali da quelli di altre procedure.
- [ ] **Q7.2** Collegare la comunicazione originale al piano colturale della campagna e alle attività. Creare una vista per le prove richieste, con mappa di corrispondenza, scadenza e stato di ogni documento. Generare il fascicolo di supporto e conservare l’eventuale ricevuta esterna.
- [ ] **Q7.3** Eseguire A7 per prato, copertura e identificativi discordanti. Verificare che un’immagine interna o un indice satellitare dell’app non soddisfi automaticamente una prova Agrifoto obbligatoria. Mantenere disabilitato l’invio ufficiale.

## Q8 · Interoperabilità SIAN

- [ ] **Q8.1** Confrontare v2 con il tracciato vigente campo per campo. Verificare eventi e fasi colturali, trattamenti sulle colture, prodotti agricoli e sementi, fertilizzazione organica e chimica, irrigazioni, siti di stoccaggio, macchine e operatori. Segnalare le corrispondenze incomplete e registrare versione e titolare della specifica.
- [ ] **Q8.2** Acquisire autorizzazione, deleghe, credenziali protette e ambiente di prova. Fino ad allora mantenere `NotImplementedSianGateway` in `services/sian/sianGateway.ts` e le simulazioni nei test. Preparare prove di contratto senza inventare endpoint, ricevute o formati ufficiali.
- [ ] **Q8.3** Solo con il canale disponibile implementare il connettore, l’identificativo della richiesta, la riconciliazione delle risposte incerte e la gestione degli scarti. Eseguire A8 in ambiente autorizzato, inclusi delega revocata e timeout. Registrare ricevute e limiti. L’attivazione in produzione richiede una decisione separata.

## Verifiche e rilascio

Eseguire le prove mirate a ogni modifica. Prima della consegna eseguire le suite complete secondo la configurazione del repository. Controllare il numero di test effettivamente eseguiti.

```sh
NODE_OPTIONS=--conditions=react-server ./node_modules/.bin/tsx --test \
  __tests__/precision-hub/*.test.ts \
  __tests__/regulatory-exports-admin/*.test.ts
./node_modules/.bin/tsc --noEmit
npm run lint
npm run docs:check
npm run docs:hygiene
npm run test:app
npm run build
```

Su database di prova isolato verificare i prerequisiti degli script e usare `ON_ERROR_STOP=1`. Includere `__tests__/precision-hub/notebookRevisions.sql`, `__tests__/precision-hub/notebookArchive.sql` e `__tests__/regulatory-exports-admin/p7_sql_assertions.sql`. Aggiungere test SQL per le nuove regole di accesso, la concorrenza e la lettura coerente. Conservare distinta la verifica con sessioni Supabase reali.

- [ ] **V1 · Tecnica.** A1–A5 superate, migrazioni e recupero verificati su staging completo. Nessuna perdita di righe, esposizione tra aziende o doppia registrazione. Annotare commit, schema, ambiente, prove, conteggi ed eventuali limiti in `docs/quaderno/QDCA_VALIDAZIONE_CAMPO.md`.
- [ ] **V2 · Campo.** Con 2–3 agronomi e un CAA ricostruire dai soli file una campagna sintetica con trattamento parziale, deposito, sementi, concimazione, delega e documenti sostituiti. Verificare metodo alternativo di ubicazione, pregresso 2026, firma e formato accettato. Conservare data, ruolo, fonte, esito e riprova per ogni scarto.
- [ ] **V3 · Attivazione.** Abilitare solo i profili collaudati. Per Q6–Q8 richiedere rispettivamente A6–A8 e le fonti o ricevute necessarie. Verificare che l’indisponibilità di SIAN lasci funzionante il registro. Controllare che manuale, sito e interfaccia descrivano la stessa copertura.
- [ ] **V4 · Rientro in caso di errore.** Disabilitare il percorso difettoso, bloccare le sole scritture a rischio e mantenere consultazione ed export compatibili. Conservare le nuove righe, le revisioni e gli allegati. Riconciliare le operazioni in corso prima di riattivare. Se occorre recuperare dati, verificare prima la copia isolata e predisporre una correzione incrementale. Evitare ripristini distruttivi e rimozione di colonne in uso.
