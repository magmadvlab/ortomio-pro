# Collaudo dei moduli OrtoMio

<a id="consolidamento"></a>
## Consolidamento del 14 dicembre 2026

Il [piano aggiornato](moduli/README.md) calcola gli esiti dalle schede numerate. Le osservazioni iniziali più in basso documentano la situazione alla data della prova. Per le verifiche successive usare le evidenze datate delle schede, comprese le prove parziali.

| Modulo e casi acquisiti | Evidenza recuperata | Verifica funzionale residua |
|---|---|---|
| [01 Lavorazioni](moduli/01-mechanical.md) 1–6 | Modifica, cancellazione, blocco annata e costo zero | Solo verifiche finali |
| [02 Diario](moduli/02-diary.md) 1–5 | Cronologia, correzioni, storno, filtri ed export per ID | Solo verifiche finali |
| [03 Irrigazione](moduli/03-irrigation.md) 1–4 | 120 L pianificati e una sola conferma da 108 L | 03.5 sensore e valvola sul banco |
| [04 Nutrizione](moduli/04-nutrition.md) 1–6 | Storno su più prodotti, errore sulla seconda riga e saldo | Solo verifiche finali |
| [05 Export](moduli/05-export.md) 1–5 | Formati, checksum, separazione utenti e modelli regionali | Solo verifiche finali |
| [06 Certificazioni](moduli/06-certifications.md) 1–4 | Rinnovo, storico, allegati e accesso negato | Solo verifiche finali |
| [07 Planner](moduli/07-planner.md) 1–4 | Proposta, conferma ripetuta, servizio assente e salvataggio parziale | Solo verifiche finali |
| [08 Configurazione satellite](moduli/08-satellite-config.md) 1–2 | Restrizioni lato interfaccia e API | 08.3–4 configurazione amministrativa e riservatezza |
| [09 NDVI](moduli/09-ndvi.md) 1 | Apertura della dashboard | 09.2–4 scena Sentinel, errori e storico |
| [10 Mappe](moduli/10-prescription-maps.md) 1–3 | Geometrie, quantità e revisioni | 10.4 confronto del file con la scena validata |
| [11 Smart Hub](moduli/11-smart.md) 1 | Stato senza dispositivi. Prove parziali sul gateway virtuale | 11.2–4 dispositivo fisico, conferma e riconnessione |

### Prove successive alla PR #193

- PR #197, [verbale locale](superpowers/reports/2026-12-14-quaderno-35.md). Include il collaudo dei file e del Diario. Preview Vercel isolata su ec0a35c0 con Supabase locale, 12 scenari e 13 download. La correzione Diario di 74d21431 è successiva alla prova autenticata in preview.
- Produzione 93c56e89, 14 dicembre. Accesso autenticato a Diario e Quaderno. Cinque eventi attivi e zero operazioni completate per il terreno esaminato. CSV e PDF generati in memoria con lo stesso codice sui dati letti in sola lettura. Nessun download dall’endpoint di produzione con scrittura di audit. La prova non copre il protocollo V completo.
- PR #192, 86d1e22d. Il cambiamento copriva i menu e lasciava visibile il banner interno. Il nuovo controllo locale copre anche pagine, sottopagine e testi pubblici. Non modifica gli esiti delle prove sul campo.

### Interfaccia dei moduli · 14 dicembre 2026

Branch locale `codex/etichette-interfaccia`, base 74d21431 con lo stesso albero del merge 93c56e89. Nessuna modifica alla classificazione o alle regole di accesso.

- Prima della correzione tre prove riproducevano il problema. Dopo la correzione 12/12 verifiche mirate e 865/865 test di rilascio, zero salti. TypeScript, lint dei file applicativi modificati, build Next e sincronizzazione dei 47 capitoli superati.
- Chrome con account PRO sintetico su Supabase locale, Next su 127.0.0.1 e traffico esterno bloccato. Primo tentativo interrotto dal tempo di caricamento del Diario e dalla guida iniziale delle mappe. Ripetuto con attesa di 18 secondi e chiusura della guida. [Controllo ripetibile](../scripts/audit/module-labels.mjs) superato su 11 pagine e relativi menu a 1440 e 375 px, oltre a pagina iniziale, privacy e condizioni.
- [Test di rendering](../__tests__/manual/capabilityVisuals.test.tsx) superato per le due simulazioni e per una sottopagina simulata di prova. Il test copre la visibilità dell’avviso. Le prove con hardware reale restano nelle schede 03 e 11.



[Piano master e stato corrente](moduli/README.md) · [Manuale tecnico per funzione](moduli/FUNZIONI.md)

Le tabelle iniziali conservano le osservazioni al momento della prova. Per le verifiche successive fanno fede le schede del piano e le integrazioni datate in fondo al verbale.

Ambiente di prova locale, 12 dicembre 2026. Perimetro ricavato da config/capabilities.ts. Il registro delle prove distingue i test automatici dal collaudo con utente autenticato. Per ogni modifica verificare anche la rilettura dopo logout, il rifiuto di dati invalidi e l'isolamento tra aziende. Usare dati sintetici identificabili, senza inviare comandi a dispositivi in produzione.

| Ordine e modulo | Prova di accettazione | Evidenza iniziale e verifica residua |
|---|---|---|
| 1 Lavorazioni | Creare, correggere e cancellare una prova. Confrontare quantità, costi e Diario | Riletti 125 m², 45 min, 35 euro, 0 mm. Verificare modifica, cancellazione e vincolo di archivio |
| 2 Diario operativo | Confrontare fonte e cronologia, cambiare periodo e azienda, modificare e annullare una nota | Mancano le arature nella vista. Verificare anche la cronologia automatica |
| 3 Irrigazione | Distinguere piano, consuntivo, comando, risposta e misura. Ripetere conferma | Riletti 120 L previsti e 108 L confermati. Provare programmazione, errore valvola e sensore su banco |
| 4 Nutrizione e trattamenti | Collegare lotto, applicare dose e superficie, riconciliare giacenze, NPK e stampa | Provare quantità insufficiente e annullamento senza doppio scarico |
| 5 Export | Esportare intervallo e terreno di prova, riaprire file, confrontare righe, unità e totali | Verificare file vuoto, filtri e autorizzazioni |
| 6 Certificazioni | Inserire certificato e scadenza, allegare documento, rileggere, rinnovare | Provare accesso ad allegati da altro account e scadenza superata |
| 7 Planner AI | Generare piano per coltura nota, correggere, confermare una volta, rileggere attività | Verificare rotazioni e indisponibilità del servizio AI |
| 8 Configurazione satellite | Controllare accesso amministratore e utente, validazione provider e revoca | Nessun segreto deve essere esposto al client |
| 9 NDVI satellitare | Confrontare immagine, data, geometria e indice con fonte Sentinel | Distinguere assenza di dati, nuvole e dati storici |
| 10 Prescription Maps | Generare mappa da rilievo verificato, confrontare dosi e superfici ed esportare | Riaprire file geografico e verificare confini e unità |
| 11 Smart Hub | Associare dispositivo di prova, leggere telemetria, testare comando, risposta, timeout e disconnessione | Escludere dispositivi demo dal collaudo fisico |

## Chiusura

Per ogni voce registrare versione, ambiente, dati attesi e osservati. Ripetere i flussi in preview dopo le migrazioni e controllare il menu e la pagina. Cambiare la maturità solo dopo le prove pertinenti. Una dipendenza esterna indisponibile sospende la singola prova, mentre le altre proseguono.

## Verbale del 12 dicembre 2026

Ambiente Supabase locale ortomio-audit-local, server Next su localhost 3120. Tutte le undici pagine aperte direttamente nel browser. L'apertura verifica la raggiungibilità della pagina e non certifica le sue funzioni. Nessuna modifica alle etichette.

| Modulo | Esito osservato | Prossimo controllo |
|---|---|---|
| Lavorazioni | Corretto il trigger senza updated_at. Dopo nuovo accesso due arature, 250 m² totali e costo osservato aggiornato da 35 a 38 euro. Cancellazione SQL con ruolo authenticated, una riga cancellata e zero residue, poi rollback | Conferma da interfaccia su dato eliminabile e test su annata chiusa |
| Diario operativo | Due arature dal registro. Seconda sessione con 125 m² e durata corretta da 45 a 50 minuti. Le righe derivate rimandano al modulo di origine | Nota manuale, annullamento, filtri e confronto con export Diario che legge daily_diary_entries |
| Irrigazione | Dopo integrazione dei rami, dashboard con 108 L e stato Completata | Verifiche automatiche e fisiche della tabella precedente |
| Nutrizione | Saldi verificati dopo nuovo accesso e superficie parziale corretta nel PDF SRA01 | Ripetere lo storno in preview e su un intervento multiprodotto |
| Export | CSV Quaderno 2026 rispondeva export_unavailable. Applicate 13 migrazioni locali dei registri dal 20261211095900 al 20261211120000 esclusa 20261211113000. Recuperata e verificata la particella 185/902 e assegnazione. Nuovo audit CSV con 10 righe | Riapertura file e confronto checksum. Dipendenza post_notebook_seeds risolta nel collaudo successivo |
| Certificazioni | Biologico con dati DB, GlobalG.A.P. parziale, SQNPI e GRASP informative | Completare gestione delle evidenze per ciascuna prima di dichiarare operativa la sezione |
| Planner AI | Pagina aperta, intestazione Centrale Operativa | Generazione e salvataggio senza duplicare attività |
| Configurazione satellite | Accesso ordinario con avviso di restrizione e pulsante di connessione disabilitato | Prova con ruolo amministrativo |
| NDVI | Dashboard raggiunta | Rilievo datato su terreno georeferenziato |
| Prescription Maps | Pagina raggiunta | Confronto di aree, dosi e geometrie esportate |
| Smart Hub | Nessun dispositivo nell'azienda locale | Banco con dispositivo reale, nessuna simulazione come prova di esecuzione |

### Riproduzione delle prove automatiche

Dalla radice del progetto, con le dipendenze installate, la selezione seguente ha eseguito 121 test senza errori o esclusioni. La selezione per nome include prove trasversali e non misura la copertura di ogni modulo.

```sh
NODE_OPTIONS=--conditions=react-server ./node_modules/.bin/tsx --test $(find __tests__ -iname '*.test.ts' | grep -Ei 'planner|diary|irrigat|nutri|mechanical|certif|ndvi|prescription|smart|export|satellite|timeline|notebookStock|notebookFertil')
```

### Nutrizione e stampa SRA01 · 12 dicembre

Sul solo Supabase locale sono state applicate le migrazioni 20261209150000, 20261209160000, 20261211113000, 20261211230000, 20261211140000 e 20261211160000. Attivazione del registro fertilizzanti via RPC per il terreno di prova. Il vecchio inventario resta consultabile separatamente, senza sommarlo ai saldi del Quaderno.

- Browser, lotto QA-NUT-1212. Carico 12 kg, scarico di 13 respinto, reso di 3,5. Storico al 12 dicembre e nuovo accesso con 8,5 kg.
- Fertilizzante Concime test PR185. Da 85 kg a 90, tentativo da 91 respinto, reso da 5 e rilettura di 85 kg. Impiego da 4 kg su 10.000 m² di un campo di 2 ha, saldo dopo nuovo accesso 81 kg.
- PDF SRA01 Basilicata generato via API locale. Per la registrazione precedente alla migrazione il PDF riportava 2 ha. Dopo la correzione il testo estratto riporta Concime test PR185, N 12%, P 8%, K 16%, 4 kg e 1 ha.
- Prova SQL autenticata dopo la migrazione. Due invii identici con nuovo identificativo hanno prodotto una riga da 4 kg, area 10.000 m² e saldo 77 kg. Rollback della prova.

### Storno della fertilizzazione · 12 dicembre

Migrazione 20261212170000 applicata solo a ortomio-audit-local. Da Quaderno → Operazioni → Fertilizzazioni aprire il dettaglio, scegliere Storna fertilizzazione, indicare il motivo e confermare. Si reintegrano tutti i prodotti alla data di impiego. L’operazione originale rimane in archivio.

In Chrome il reintegro QA-NUT-STORNO-1212 ha riportato il saldo da 81 a 85 kg. Un nuovo accesso indipendente ha mostrato tre fertilizzazioni attive, lo scarico di 4 kg e il reintegro di 4 kg. Nel PDF SRA01 rigenerato il dettaglio riporta solo 3, 5 e 7 kg. I movimenti includono impiego e storno. La prova SQL supabase/tests/void_fertilization.sql su un altro intervento ha verificato il doppio invio con un solo reintegro e la conservazione del record originale, poi ha eseguito rollback.

La preview Vercel iniziale della PR 193 richiede SSO. Il controllo Supabase Preview è stato saltato. Nessuna migrazione remota applicata.

### Lavorazioni e Diario · 12 dicembre 2026 · 2c598ecc

Prove locali con Chrome e nuovi accessi indipendenti sullo stesso utente sintetico. Migrazioni 20261211150000 e 20261212173000 applicate al solo Supabase ortomio-audit-local.

- **01.4** — Eliminata dal browser la sola aratura QA Lavorazioni. Il totale passa da 250 a 125 m². Nel registro eventi del Diario resta soltanto QA verifica 2, con 125 m² e 50 minuti.
- **01.5** — L’annata solare 2026 è stata chiusa e poi riaperta dal registro. Una scheda già aperta ha tentato modifica del costo da 38 a 99 € e cancellazione. Entrambe respinte con mechanical_campaign_closed. Ripetizione con un terreno sintetico separato archiviato tramite RPC e risposta archived_garden_read_only. Entrambi i record verificati nel database con i valori iniziali. La prova SQL in transazione verifica anche le date estreme, il tentativo di spostare la data fuori periodo e il diniego di lettura e riapertura da identità diversa.
- **01.6** — Distinti campo vuoto e zero esplicito. Ripetuto cambio da 38 a 0 e ritorno a 38 € sul lavoro residuo. Verificati costo, durata, operatore e superficie in entrambe le viste dopo nuovi accessi. Nessuna voce del terreno archiviato nella cronologia attiva.
- **01.V e 01.R** — La verifica remota e il controllo della versione distribuita restano aperti. Il blocco riguarda le sole lavorazioni del terreno. Non chiude altri registri del Quaderno.

## 12 dicembre 2026 · PR #193 · integrazione locale

Chrome e Supabase isolato con utenti sintetici. Le schede [del piano](moduli/README.md) riportano dati e risultati per caso. Timeline verificata con due terreni, storico e confronto JSON. Irrigazione manuale con doppio invio e singola registrazione. Storno multiprodotto con rollback SQL. Esportazioni riaperte dopo le due migrazioni locali. Per gli otto PDF è stato avviato Storage locale con database e volume qa193_storage e bucket notebook-private. Verificati rinnovo, nuovo accesso e diniego a un altro utente.

La preview richiede accesso Vercel e il controllo Supabase Preview risulta saltato. Nessuna promozione da queste sole prove. In locale mancano una scena Sentinel validata, credenziali del provider e dispositivi fisici. Il salvataggio delle proposte del Planner richiede verifica separata.

Smart Planner manuale, caso 07.3. Verificati doppio invio e perdita della risposta dopo scrittura reale su Supabase locale. Dopo nuovo accesso due nomi distinti e una sola riga per nome sia in elenco sia in calendario. La prova non copre la generazione AI di un ciclo.

## 05.5 · Basilicata · PR #193 · 12 dicembre 2026

Confronto di contenuto su Supabase locale. I bandi consultati non forniscono un facsimile univoco dei due PDF aziendali. Gli elaborati OrtoMio non sostituiscono le domande regionali.

| Riferimento | Riscontro nel PDF e differenze |
|---|---|
| [Misura 10.1.1, DD 217, allegato 1](https://europa.regione.basilicata.it/feasr/wp-content/uploads/2022/03/Allegato-1-alla-DD.00217.pdf) | La proroga riguarda il 2022 e rinvia alla DGR 1178/2016. Il PDF 2022 specifica l’annualità. Le giacenze alla stampa restano separate dai movimenti del periodo. Non contiene la domanda di pagamento. |
| [SRA01, avviso 2026](https://basilicatacsr.it/wp-content/uploads/2026/02/SRA01-2026-BANDO.pdf) | DGR 952/2022 e fascicolo SQNPI. Il riferimento strutturato identifica anche titoli generici. Verificata la scadenza con l’export 2025. Un allegato non dimostra l’adesione. |
| [DPI 2026, registro fertilizzazioni](https://www.regione.basilicata.it/wp-content/uploads/2026/03/Disciplinari-di-Produzione-Integrata-Annualita-2026.pdf) | Il 10 dicembre, mais, Concime test PR185, N/P/K 12/8/16%, 5 e 7 kg su 2 ha per riga. Riga da 3 kg senza titoli. Il PDF evidenzia parcella dichiarativa assente, catasto incompleto e zona nitrati indeterminata nel campione. Le superfici dedotte sono segnalate. Non si convertono litri in kg senza densità. |

## Dipendenze del collaudo finale · 12 dicembre 2026 · PR #193

- Tutte le schede V e R richiedono un ambiente di preview isolato. Il controllo Supabase Preview è saltato e il valore NEXT_PUBLIC_SUPABASE_URL risulta configurato insieme per Production, Preview e Development. L’accesso anonimo alla preview reindirizza a Vercel SSO. Non sono state eseguite scritture di prova sulla preview.
- 08–10 richiedono client Copernicus di collaudo revocabile, scena georiferita con campione di confronto, periodo nuvoloso e poligono senza dati. Le due revisioni della mappa locale non derivano da Sentinel.
- 03.5 e 11.2–11.4 richiedono un banco Smart Hub isolato con sensore e valvola e riscontro fisico di comandi, disconnessione e riconnessione.

## PR #193 · 12 dicembre 2026 · preparazione della preview · 75d5ca26

Supabase ha rifiutato la creazione di pr-193 per codex/collaudo-moduli con HTTP 402, entitlement_required, branching_limit. L’elenco remoto contiene solo main. Nessun aggiornamento dello schema remoto o delle variabili Vercel. Tutti i casi V restano aperti.

### Ripetizione locale da zero

Usata la [procedura di ricostruzione](reports/2026-12-11-ricostruzione-piattaforma.md) in un nuovo progetto Docker ortomio-pr193-75d5. Prima delle prove, zero utenti. Il registro coincide con i 36 file preparati, baseline verificata 20261211124000, catalogo 20261211124001 e 34 migrazioni successive fino a 20261212173000. Il replay storico integrale non equivale a questa procedura.

- [Preflight in sola lettura](../supabase/tests/module_preview_preflight.sql) superato. 25 tabelle con RLS e almeno una policy, quattro funzioni eseguibili da authenticated e bucket notebook-private privato. La presenza delle policy non prova l’isolamento applicativo.
- Con due utenti sintetici, due terreni e una lavorazione di prova sono passati manual_zone_plans.sql, planner_batch_retry.sql e mechanical_campaign_locks.sql. Tutti e tre hanno terminato con rollback.

### Ripresa dopo abilitazione del branching

1. Controllare se la PR ha già un branch automatico. Se assente creare pr-193 associato a codex/collaudo-moduli senza copiare i dati.
2. Verificare che il riferimento sia diverso da main e controllare il registro delle migrazioni del branch. Se lo schema è vuoto usare la baseline privata verificata. Se contiene già lo schema confrontare versioni e definizioni prima di eseguire le sole differenze. Evitare il push indiscriminato dello storico.
3. Ripetere il preflight. Collegare le sole variabili Preview di codex/collaudo-moduli, verificare la destinazione effettiva del deploy e iniziare i casi V da Lavorazioni con account separati.

## Sei moduli · controlli locali aggiuntivi · 12 dicembre 2026

PR #193, base 03371973 con correzioni responsive. Chrome locale con due terreni sintetici. Il [controllo del menu](../scripts/audit/module-layout.mjs) richiede una pagina Playwright autenticata in locale. Eseguire checkModuleLayout(page). Verificati ricerca, apertura dal menu a 1440 e 375 px e larghezza delle pagine principali a 320, 375, 768 e 1440 px. Nessun superamento della larghezza del documento dopo le correzioni. Non copre ogni finestra modale né dispositivi fisici.

| Modulo | Lettura autenticata su Supabase locale |
|---|---|
| Lavorazioni | 1 lavorazione |
| Diario | 4 eventi |
| Nutrizione | 3 fertilizzazioni e 3 lotti di agrofarmaci |
| Export | 17 operazioni del Quaderno |
| Certificazioni | 1 scheda BIO e 8 documenti |
| Planner | 4 attività e 1 suggerimento |

I conteggi e i primi 16 caratteri esadecimali delle impronte SHA-256 per tabella coincidono su 42 righe ordinate per ID dopo due accessi indipendenti dello stesso utente. Un utente estraneo ha letto zero righe dalle nove tabelle. Download documentali negati da API e Storage e risposta 404 per JSON, CSV, PDF e ZIP. Account estraneo rimosso. I controlli integrano le prove locali e non sostituiscono V e R.

## Cinque moduli · 12 dicembre 2026 · PR #193 su 067388c3

Chrome locale a 320, 375, 768 e 1440 px, senza scorrimento orizzontale della pagina dopo le correzioni. Su Supabase locale il titolare vede due zone, due registrazioni irrigue e due mappe. Il profilo estraneo vede zero righe ed è stato eliminato. Cache NDVI e dispositivi vuoti anche per il titolare, quindi isolamento con dati ancora da provare per queste due tabelle.

462 test selezionati superati. Il test SQL dei piani manuali termina con rollback. Provider, pixel e comandi simulati. Consultare le schede 03 e 08–11 per gli esiti e i requisiti residui. Nessun comando fisico o cambio di piano Supabase.

Nel menu PRO ordinario senza Sentinel, ricerca e apertura di Irrigazione, Prescription Maps e Smart Hub su desktop e mobile. Configurazione satellite riservata agli amministratori e NDVI subordinato al provider risultano assenti come previsto dal registro. Accesso diretto alle due pagine verificato separatamente.

## Guide account e gateway · 12 dicembre 2026 · PR #193 su 3cb1a8ef

Chrome locale, ricerca NDVI, pagina NDVI e selezione dei tre provider nella scheda di associazione. Guida amministrativa verificata con risposta del profilo simulata, API di configurazione protetta. 463 test superati inclusa telemetria del gateway in memoria. Nessuna comunicazione con hardware o provider reale.
