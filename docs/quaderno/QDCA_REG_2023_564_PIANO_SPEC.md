# Quaderno di campagna digitale: conformità Reg. (UE) 2023/564 — piano e spec

Data: 2026-12-08 · Stato: bozza per approvazione · Branch: `claude/peaceful-pasteur-sl7ozd`

## 1. Fonti verificate (testo primario letto)

| Fonte | Cosa stabilisce |
|---|---|
| Reg. (UE) 2023/564, art. 1 e allegato | Contenuto minimo del registro (vedi §3). |
| Reg. (UE) 2023/564, art. 2 | Formato elettronico leggibile meccanicamente (dir. UE 2019/1024, art. 2 p.13). |
| Reg. (UE) 2023/564, art. 3 | Registrare "senza indebito ritardo" ogni utilizzo. Se non creato in formato elettronico, conversione entro **30 giorni** dall'uso. Gli Stati possono accorciare il termine. Fino al 1/1/2030 possono consentire termini più lunghi, purché tutto sia disponibile entro il **31 gennaio dell'anno successivo**. |
| Reg. (UE) 2023/564, art. 4 | Informazioni all'autorità senza indebito ritardo. Se richieste prima della scadenza del termine: entro il termine oppure entro **10 giorni lavorativi**, se antecedente. Chi opera per conto terzi (contoterzista) dà alla persona contraente accesso al registro o copia senza ritardi o restrizioni. |
| Reg. (UE) 2023/564, art. 5 | Applicabile dal 1/1/2026. |
| Decreto MASAF 30/12/2025 (GU n. 94, 23/04/2026), art. 1 | In Italia i registri sono "obbligatoriamente convertiti nel formato elettronico prescritto entro il 31 dicembre 2026". In vigore dal 24/04/2026. Il decreto non elenca campi, esoneri o sanzioni. |
| Reg. (UE) 2026/148 | Elimina solo l'obbligo di includere i dati fitosanitari nella domanda geospaziale PAC (art. 8 par. 3 lett. f, Reg. 2022/1173). Il considerando 4 conferma che resta l'obbligo di registro dell'art. 67 par. 1 Reg. 1107/2009. |

Non verificato: sanzioni nazionali, esoneri soggettivi (hobbisti), listini dei concorrenti. Non vanno dichiarati nel prodotto finché non c'è la fonte.

## 2. Stato attuale del repo

Già presente (verificato nel codice): `treatment_register` con data, ora, EPPO, BBCH, prodotto, n. autorizzazione, dose e unità, area trattata, operatore, patentino, attrezzatura, lotto, avversità, miscela; catalogo ministeriale fitosanitari; riferimenti catastali; revisioni e annullamenti tracciati; export JSON/PDF (`services/notebookExport.server.ts`); interfaccia SIAN disattivata.

## 3. Mappa allegato → repo e gap

Tipo di utilizzo A: trattamento di superfici (campo aperto).

| Campo allegato | Repo | Gap |
|---|---|---|
| Denominazione prodotto + n. autorizzazione | `product_name`, `registration_number` | OK |
| Data e, se pertinente, ora | `treatment_date`, `application_time` | OK |
| Quantitativo per ettaro (kg/L) | `dosage` + `dosage_unit` (alcune unità totali) | **G1** normalizzare a kg/L per ettaro |
| Unità fondiaria (domanda geospaziale) o metodo alternativo di identificazione | `parcel_id`, riferimenti catastali | **G2** registrare esplicitamente il metodo di identificazione (art. 1 par. 2) |
| Ettari trattati | `area_treated` (m²) | **G1** esporre in ha |
| Coltura / situazione d'uso con codice EPPO, stadio BBCH | `eppo_code`, `bbch_stage` | OK |
| Tipo di superficie (agricola, ricreativa, ferroviaria, non coltivata, serra) | assente | **G3** |

Tipo B: ambienti chiusi (magazzini, depositi, serre permanenti) e tipo C: sementi e materiale di moltiplicazione. Entrambi assenti: **G4**, **G5**. Rilevanti per aziende con serre e per chi tratta sementi, non per l'orto base.

Requisiti trasversali:

| Requisito | Repo | Gap |
|---|---|---|
| Formato leggibile meccanicamente | JSON `ortomio-notebook-v1`, PDF | **G6** esporre CSV/JSON con nomi campo dell'allegato e versione dello schema |
| Registrazione senza indebito ritardo, conversione entro 30 giorni | nessun controllo | **G7** indicatore di ritardo di registrazione e avvisi |
| Risposta all'autorità entro 10 giorni lavorativi | export manuale | **G8** export a periodo con un clic, tracciato |
| Accesso del contoterzista / persona contraente | ruoli e inviti organizzazione | **G9** link o ruolo di sola lettura per il committente |

## 4. Spec funzionale

- **G1 Dose e superficie.** Calcolare `quantity_per_ha` (kg o L) dai valori inseriti e dalle unità note. Se manca l'area o l'unità non è convertibile, il campo resta vuoto e la riga è segnalata incompleta. Nessun numero inventato (coerente con la distinzione misurato/stimato di `PRODUCT.md`).
- **G2 Identificazione area.** Nuovo campo `area_identification_method` (enum: `catastale`, `geospaziale_pac`, `gps`, `altro` con testo). Obbligatorio se manca l'unità fondiaria PAC.
- **G3 Tipo superficie.** Enum `surface_type` con le categorie dell'allegato.
- **G4 / G5 Altri tipi di utilizzo.** Campo `use_type` (`superfici`, `ambiente_chiuso`, `sementi`) e relativi campi (m³/m², numero deposito/serra, quantità trattata, lotto sementi). Il modulo del form cambia in base al tipo.
- **G6 Export.** Schema `ortomio-qdca-v1` con i campi dell'allegato più `generatedAt`, azienda, CUAA. Formati JSON e CSV (UTF-8, separatore documentato). Test di validazione dello schema.
- **G7 Ritardo.** Calcolare `registered_at - treatment_date`. Mostrare un avviso quando mancano 7 giorni alla finestra di 30 e quando è superata. Il termine usato è configurabile, con default 30 giorni, e verificato sul testo nazionale quando disponibile.
- **G8 Esporta per autorità.** Pulsante "Esporta per controllo" con periodo, che scrive una voce nel registro attività.
- **G9 Accesso committente.** Link di sola lettura limitato ai trattamenti selezionati, con periodo e scadenza obbligatori.

Vincoli: nessuna modifica distruttiva ai dati esistenti, migrazioni retrocompatibili, RLS invariata, revisioni obbligatorie per ogni modifica (già in vigore).

## 5. Piano

| Fase | Contenuto | Uscita |
|---|---|---|
| 0 | Approvazione di questo documento e decisione sul nome | Via libera |
| 1 | G1, G2, G3 + migrazione e test unitari | Campo aperto conforme all'allegato |
| 2 | G6 + G7 | Export macchina-leggibile e avvisi di ritardo |
| 3 | G8 + G9 | Flusso controllo e contoterzisti |
| 4 | G4 + G5 | Ambienti chiusi e sementi |
| 5 | Verifica con 2-3 agronomi e un CAA, aggiornamento guide | Pronto per il 1/1/2027 |

Priorità per la scadenza del 31/12/2026: fasi 1 e 2.

## 6. Criteri di accettazione

1. Ogni riga di trattamento di superfici esportata contiene tutti i campi dell'allegato o un avviso esplicito sul campo mancante.
2. L'export valida lo schema `ortomio-notebook-v1` esteso con i campi dell'allegato (scelta additiva, nessuno schema separato) in test automatici.
3. Un trattamento registrato dopo 30 giorni è segnalato in ritardo.
4. Nessun valore derivato (kg/ha, ha) è mostrato se non calcolabile.
5. Type-check, lint e test esistenti restano verdi.

## 7. Punti aperti

- Esoneri e sanzioni nazionali: fonte non ancora letta.
- Se il termine nazionale per la conversione resta 30 giorni o il 31 gennaio successivo (art. 3 comma 3): da confermare con CAA o MASAF.
- Interoperabilità con SIAN o CAA: la funzione è disattivata, serve il formato di caricamento richiesto dal CAA.
- Prezzi e posizionamento rispetto a Image Line e TeamSystem: ricerca non completata.

## 8. Avanzamento (2026-12-08)

Strumento di coordinamento: ruflo-ai-team (team "QDCA Reg. 2023/564 — fase 1-2", ruoli coordinator, builder, verifier). Scelto perché il lavoro è composto da task limitati con un verificatore indipendente. Ruflo registra lo stato, non esegue codice.

| Gap | Stato | Dove |
|---|---|---|
| G1 | Fatto | `services/qdcaCompliance.ts` (`computeTreatmentAmounts`), esposto in export |
| G2 | Fatto: dato, modifica con storico, form di nuovo trattamento (planner) con copia dal piano al registro tramite trigger | migrazioni `20261208200000`, `20261208210000`, `20261208220000`; `TreatmentRevisions.tsx`, `TreatmentFields.tsx` |
| G3 | Come G2 | idem |
| G6 | Fatto in forma additiva: stesso schema `ortomio-notebook-v1` con nuovi campi null per le righe non fitosanitarie. Nessuno schema `ortomio-qdca-v1` separato | `notebookExport.server.ts`, `public/schemas/ortomio-notebook-v1.json` |
| G7 | Dal giorno 23 al 30 il Quaderno e il planner indicano la data limite dei trattamenti conclusi senza registro collegato. Dal giorno 31 segnalano il superamento. I lavori soltanto avviati richiedono conferma. Per le righe registrate si usa la data effettiva di inserimento. | rules/deadline.json, services/registrationReminders.ts e services/qdcaCompliance.ts |
| G4 | Fatto (tipo B, ambienti chiusi): numero deposito/serra, volume m³ o superficie m², quantità per m³/m² calcolata, mai inventata. Nel form, nella rettifica con storico, nel planner e nell'export | `computeStructureAmounts()`, migrazione `20261208240000` |
| G5 | Fatto (tipo C, sementi): quantità trattata in kg, t o numero, quantità per unità calcolata, lotto sementi se presente | `computeSeedAmounts()`, migrazione `20261208240000` |
| G8 | Fatto: pulsante "Esporta per controllo" (PDF e JSON, ultimi 12 mesi, annullati inclusi) nella pagina export. Il download è già tracciato in `export_audit_log` con periodo e SHA-256 | `authorityExportParams()`, `app/app/export/page.tsx` |
| G9 | Link revocabile per 1–100 trattamenti selezionati in un periodo, con scadenza di 1–365 giorni. Token nel frammento, invio via POST, solo hash nel database. Esclusi annullati, CUAA, dati operatore e note. Audit per download e limite di 20 richieste al minuto per link. | Migrazioni 20261208230000 e 20261209002000, servizi di condivisione ed export |
| Fase 5 | Non eseguibile da codice: checklist in `QDCA_VALIDAZIONE_CAMPO.md` | |

### Risultati iniziali, prima dell’integrazione nella PR #180

Nella prima verifica le due migrazioni SQL non sono state eseguite su un database (nessun database locale in questa sessione). Test automatici: 4 unitari e 1 di export nuovi, suite `regulatory-exports-admin` e `precision-hub` verdi tranne `analytics computes stable benchmark and top gaps deterministically`, che fallisce anche senza queste modifiche.

Fasi 1-4 chiuse lato codice. Fase 1 (T4): campi G2/G3 nel planner, colonne su `nutrition_treatments`, trigger `notebook_prepare_execution` esteso (copia completa della funzione precedente più due righe), avviso G7. Un test legge le migrazioni e verifica che gli enum SQL coincidano con quelli del codice. Il limite di 30 giorni è fisso in interfaccia: da rendere configurabile se lo Stato lo accorcia.

Verifica indipendente (verificatore ruflo, commit 91b48ea): conversioni, migrazioni, export e form corretti. Test eseguiti dal verificatore: 20 su 20 su `qdcaCompliance` e `regulatory-exports-admin`. La suite `precision-hub` l'ho eseguita io: 1 fallimento (`analytics computes stable benchmark and top gaps deterministically`), presente anche prima delle modifiche (stash). Criterio 1 parziale: G2 e G3 mancano nel form di nuovo trattamento, G4, G5, G8, G9 non fatti.

Verifica indipendente fasi 2-4 (commit 2a4a6d4): migrazioni, sicurezza del link e export corretti. Difetti trovati e corretti: quantità piccole arrotondate a 0 (ora 6 cifre significative), campi di un tipo di utilizzo precedente esportati dopo un cambio di tipo (ora filtrati per tipo e azzerati nel form). Limiti noti, non corretti: il lotto delle sementi è facoltativo nel form (l'allegato dice "se del caso"); l'endpoint pubblico del link non ha limite di richieste, rischio basso per il token a 256 bit; il token compare nel percorso dell'URL e quindi nei log d'accesso della piattaforma.

### Verifica della versione integrata nella PR #180

La prova locale su PostgreSQL con dati sintetici include le cinque migrazioni iniziali e le due successive per archivio e condivisione. Nella suite completa è passato anche il test di analytics citato sopra. Per i limiti della prova e la validazione ancora necessaria consultare [la checklist](QDCA_VALIDAZIONE_CAMPO.md).

### G7 nella PR #180

La regola operativa condivisa è in `rules/deadline.json`. Per ora si usano 30 giorni e un preavviso di 7 giorni. I calcoli seguono il calendario Europe/Rome. La conferma nazionale resta aperta.

Il confronto usa orto e identificativo del piano. Le righe annullate mantengono il collegamento. I promemoria sono separati dai conteggi delle operazioni e dai file del registro. Per le registrazioni effettive PDF, CSV e JSON riportano data limite indicativa, giorni trascorsi e stato. In assenza della data di registrazione si chiede una verifica.
