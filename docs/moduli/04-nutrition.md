# 04 Nutrizione e trattamenti

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m04) · [Manuale utente](../manual/16-nutrition-treatments.md)

**Obiettivo** — Lotti, impieghi e storni. Percorso `/app/nutrition`.

**Dati da confrontare** — fertilizer_application_logs, notebook_fertilizer_movements, fertilizer_inventory e phyto_inventory.

## Prove completate in locale

- [x] 04.1 Verificati lotto da 12 kg, rifiuto di 13 kg e saldo storico di 8,5 kg dopo reso e nuovo accesso. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`
- [x] 04.2 Verificato passaggio da 85 a 81 kg con 4 kg su 1 ha e titoli 12/8/16 in SRA01. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`
- [x] 04.3 Verificati storno da browser e rilettura di 85 kg in seconda sessione, doppio invio SQL e PDF corretto. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`

## Criteri di accettazione

- [x] 04.4 Stornare un intervento su due prodotti e verificare un reintegro per ciascun lotto senza duplicati.
- [x] 04.5 Forzare in ambiente isolato un errore sulla seconda riga e verificare che nessuna quantità cambi.
- [x] 04.6 Completare un trattamento su lotto di agrofarmaci e confrontare scarico, unità e registro dopo nuovo accesso.
- [x] 04.7 Cercare un agrofarmaco nel catalogo precaricato e registrarlo senza una scheda aziendale.
- [x] 04.8 Filtrare i campi per coltura e varietà del piano senza collegamenti a filari o zone.
- [x] 04.9 Verificare dose, concentrazione, superficie, lotto, registro ed esportazioni con quantità frazionarie.
- [x] 04.10 Distinguere le varietà di cicli diversi e verificare la coltura alla data effettiva.
- [x] 04.11 Cercare nel piano, nelle ricorrenze e nelle giacenze. Distinguere errori di lettura e archivi vuoti.
- [x] 04.12 Registrare e stornare con e senza magazzino. Verificare i tentativi ripetuti.
- [ ] 04.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 04.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se il saldo cambia due volte confronta operationId, movementId e lotto. Per una superficie errata controlla area_applied e la richiesta originale prima della scheda 05.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 04.6–04.12 · 04.R | 16 dicembre 2026 · f4d624e8 e 9ed4c928 · PostgreSQL isolato, Chrome e WebKit locali | 342/342, 893 test di rilascio e 20 prove SQL. Verificati catalogo, memoria, primo ripristino periodico e migrazioni. | [Verbale](../reports/quaderno-audit-2026-12-16/CATALOGO-E-BACKUP.md) · Restano verifiche fuori dal laboratorio. |
| 04.V · 04.R | 16 dicembre 2026 · a7967c3b e 414eb1a5 · PostgreSQL isolato, Chrome e WebKit locali | Due ripristini riusciti. Nove migrazioni applicate alla copia mantenendo i dati iniziali. La chiusura dell’account di prova con solo documento richiede ora un riesame. | Preview database saltata. Restano convalida agronomica, dispositivi fisici e conferma del committente. |
| 04.6–04.12 | 16 dicembre 2026 · 414eb1a5 · Chrome e WebKit sullo stesso Mac | Invio interrotto dopo la scrittura, riavvio e un solo scarico. Ricezione simulata, revoca e originali integri. | T11a e T12b parziali. Se la transazione locale fallisce subito con quota simulata, resta visibile il messaggio tecnico del browser. Verificare anche la freschezza del catalogo già popolato. |
| 04.9 · 04.R | 16 dicembre 2026 · Chrome e Supabase locali · base 16087a6b | R1. Stessa fila con campi diversi visibile in entrambi i filtri. 342/342 e 7 prove specifiche superate. | [Verifica finale](../reports/quaderno-audit-2026-12-16/VERIFICA-FINALE.md) · Istantanea discordante simulata in Chrome. |
| 04.9 · 04.R | 16 dicembre 2026 · R1–R4 su 2603bbf3 · Chrome e Supabase locali | Carenza, passaggi, quote e reflui verificati. 342 prove superate. Resta la validazione fuori dal laboratorio. | [Ricollaudo](../reports/quaderno-audit-2026-12-16/RICOLLAUDO.md) |
| 04.9 · 04.R | 16 dicembre 2026 · 2603bbf3 · Chrome e Supabase locali | R1–R4 riprodotti nei controlli. Campagne e simulazioni su dati sintetici. Restano aperti carenza, quote, passaggi e reflui. | [Audit di sei aziende](../reports/quaderno-audit-2026-12-16/README.md) |
| 04.6–04.12 | 16 dicembre 2026 · Chrome e Supabase locali · revisione su 07dd3dd9 | T11a parziale. Quota esaurita, versione precedente conservata, ripresa e una sola registrazione su due profili isolati. | [Prove residue](../reports/QUADERNO_RESIDUI_2026-12-16.md) · Mancano due dispositivi fisici. |
| 04.6–04.12 | 16 dicembre 2026 · a7967c3b · Supabase locale, Chrome e WebKit | Catalogo da 17.754 a 17.763 voci via API. Prove riuscite su edizione precedente, incompleta, duplicata e rettificata. Avviso italiano con errore di quota immediato e durante la scrittura. | [Prova di pubblicazione](../../scripts/test-phyto-catalog-refresh.mjs) · [Bozze](../../scripts/test-notebook-drafts.mjs) · Due telefoni ancora da verificare. |
| 04.6–04.12 | 16 dicembre 2026 · Chrome e Supabase locali · base 2603bbf3 | T11a. Dopo il riavvio con risposta persa, il collegamento diretto mostra la coda e recupera una sola ricevuta con un solo scarico. | [Prova automatica](../../scripts/test-notebook-pending-launch.mjs) · Restano i due dispositivi fisici. |
| 04.6–04.12 | 16 dicembre 2026 · Chrome e Supabase locali · v3 su de804b24 | Prove su bozze, catalogo, ripartizione tra lotti, esaurimento e ripresa, rettifica e annullamento. | [Esiti e limiti](../reports/QUADERNO_V3_2026-12-16.md) |
| 04.4–04.5 | 16 dicembre 2026 · Supabase locale · 5e9d3c94 | Su due concimi il rifiuto della seconda riga lascia entrambi i saldi a 10 kg. Gli agrofarmaci usano due registrazioni indipendenti. Con il secondo lotto insufficiente, il primo passa da 1 a 0,4 L. | [Prova di concorrenza](../../scripts/test-notebook-phyto-concurrency.mjs). Resta aperto il salvataggio unico dei prodotti di uno stesso lavoro. |
| 04.6 e 04.12 | 16 dicembre 2026 · Supabase locale e Chrome · 5e9d3c94 | Tre conferme simultanee dopo rettifica fanno un unico scarico di 0,006 L. Due annullamenti simultanei producono una sola revisione senza reintegro. | Aperta la compensazione motivata. Con rete assente, chiudendo la scheda prima della riconnessione mancano piano e trattamento al rientro. |
| 04.8–04.11 | 16 dicembre 2026 · Chrome e due istanze locali · 5e9d3c94 | 5.000 m² su 1 ha, poi un trattamento su due campi riletto con entrambi i filtri. Fallimento della seconda pagina simulato su 1.001 righe, riprova e azzeramento filtri riusciti. | In esportazione una concimazione mantiene campo e coltura ma mancano azienda e CUAA. [Verbale](../reports/QUADERNO_REGRESSIONE_2026-12-16.md). |
| 04.6 | 16 dicembre 2026 · Supabase locale · base 5b3df4ba | Scarico sospeso per volume mancante. Dopo rettifica due conferme portano 10 L a 9,994 L una sola volta. | [SQL autenticato](../../supabase/tests/notebook_integrity.sql) superato due volte. |
| 04.7 | 16 dicembre 2026 · Chrome e Supabase locali · base 5b3df4ba | Spintor Fly, spinosad, 12768 e 012768 restituiscono la voce ufficiale. Una scheda aziendale discordante resta separata. | Prova locale superata. Verificare anche la copia del catalogo in preview. |
| 04.9 | 16 dicembre 2026 · Chrome e Supabase locali · base 5b3df4ba | Superficie di 5.000 m², dose frazionaria, lotto e operatore riletti. Sementi e ambiente chiuso registrati senza superficie agricola. | [Controlli](../../__tests__/precision-hub/notebookIntegrity.test.ts) e prova locale superati. |
| 04.11 | 16 dicembre 2026 · Chrome e Supabase locali · base 5b3df4ba | Ritrovata la voce oltre il limite di 1.000 righe nel piano. Verificati sette termini nel registro. | Con client locale autenticato i quattro servizi hanno restituito ciascuno 1.001 ID distinti per piano, ricorrenze, prodotti e concimi. Pagine mancanti o ripetute intercettate nei test. |
| 04.4 | 12 dicembre 2026 · locale · PR #193 | SQL autenticato. Scarichi di 1 e 2 kg seguiti da due richieste di storno. Verificati due reintegri su prodotti distinti e ripristino esatto dei saldi. | Prova superata |
| 04.5 | 12 dicembre 2026 · locale · PR #193 | SQL autenticato. Richiesti 11 kg su 10 disponibili per la seconda riga. Operazione respinta, nessun movimento residuo e saldi invariati. [Test](../../supabase/tests/multiproduct_fertilization.sql). | Prova superata |
| 04.6 | 12 dicembre 2026 · locale · PR #193 | Rilettura autenticata Supabase locale del trattamento già completato nella PR #185. Lotto QA185-LOT-SCARICO, carico 10 kg, una riga di registro collegata al piano 94986631 per 2 kg, residuo 8 kg. Nessun nuovo scarico. | Prova superata |
| 04.7 | 15 dicembre 2026 · locale · base 6b627fad | Chrome sul modulo con ricerca PostgreSQL e servizi esterni simulati. Trovato Spintor Fly per nome, spinosad e 12768. Conservata la scelta prima del tipo. Prova separata con ruolo autenticato su Supabase locale, senza scheda aziendale. Registro con 012768 e SPINOSAD, senza nuova giacenza. | [Ricerca](../../supabase/tests/phyto_catalog_search.sql) e [registrazione](../../supabase/tests/phyto_catalog_registration.sql) superate. Da ripetere in preview. |
| 04.8 | 15 dicembre 2026 · locale · base 85df8e7b | Chrome a 375 px con dati simulati. Verificati filtro Vite e Merlot per il solo campo associato, piano vuoto, ripristino dopo errore di lettura e campo Coltura modificabile su unità nuova ed esistente. | [Test di associazione](../../__tests__/capabilities/cultivationPlan.test.ts) superato. Da ripetere in preview. |
| 04.9 | 15 dicembre 2026 · locale · base e932bc56 | Concentrazione 0,024 e dose 0,004 conservate. Su 1 ha rifiutati 20.000 m² anche in rettifica. Un solo scarico sul lotto L1. | [SQL](../../supabase/tests/phyto_catalog_workflow.sql) e [PDF, CSV e JSON con dati sintetici](../../__tests__/regulatory-exports-admin/notebookExport.test.ts) superati. |
| 04.10 | 15 dicembre 2026 · locale · base e932bc56 | Chrome esclude Vite con Leccino su campo con due cicli. Verificate le nuove colture, il cambio di anno, più campi e il caso senza coltura riconoscibile. | [Cicli](../../__tests__/capabilities/productionCycleRegister.test.ts) e [filtri](../../__tests__/capabilities/cultivationPlan.test.ts) superati. |
| 04.11 | 15 dicembre 2026 · locale · base e932bc56 | Chrome con catalogo PostgreSQL e salvataggio simulato nei tre percorsi. Ricerca per 012768, 12768 e sostanza attiva nelle giacenze. Quattro errori di accesso simulati. | [Giacenze](../../__tests__/capabilities/notebookStock.test.ts) e [servizi del piano](../../__tests__/precision-hub/notebookRetry.test.ts) superati. |
| 04.12 | 15 dicembre 2026 · locale · base e932bc56 | Chrome a 375 px senza inventario con risposta persa simulata. In SQL verificati invio ripetuto, storno dopo riattivazione, due prodotti con saldo sufficiente e insufficiente, annullamento senza doppio reintegro. | [Transazione locale](../../supabase/tests/phyto_catalog_workflow.sql) superata con rollback. Rettifiche fitosanitarie con riconciliazione manuale. |
| 04.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Nutrizione, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. Prospetti, azoto e fonti datate. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

14 dicembre 2026 · base bbbe76db, prova locale superata per bilancio NPK e quadratura. [Limiti e prove delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

14 dicembre 2026 · base 16d2e7cd, test locale notebookTechnicalReview superato per incrocio ZVN, periodo e sospensione del confronto in caso di incertezza.

14 dicembre 2026 · base 11814fab, prova locale ID 13 superata. Estratto Piemonte confrontato con GEOS su tre geometrie sintetiche, inclusa la sospensione al confine.

14 dicembre 2026 · base 585cefe4, ID 28. Riscontro puntuale su estratti datati nazionali ed elenchi UE. 32/32 test mirati locali superati. Resta fuori copertura la verifica generale per date e formulati privi di estratti.

14 dicembre 2026 · base 3c8a0313, ID 28. Verificato il confronto BIO con elenchi datati per i casi descritti nel verbale. 17.763 registrazioni fitosanitarie in transazione locale, 1.778 iscrizioni nei tre aggiornamenti fertilizzanti. Nessuna estensione automatica ad altre date, categorie o formulazioni.

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
