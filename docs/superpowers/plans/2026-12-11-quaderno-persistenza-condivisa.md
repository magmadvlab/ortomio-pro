# Piano esecutivo — Quaderno 2027 persistenza condivisa

## Aggiornamento del 12 dicembre 2026

Branch `codex/elaborazioni-irrigazioni`, PR #191 in bozza. Ripristinare il dump sintetico precedente alle modifiche in un database locale nuovo. Applicare in ordine le 21 migrazioni da 20261211140000 a 20261212003500, ciascuna in transazione. Eseguire i test SQL sullo schema completo, isolando la prova delle produzioni in ingresso in un database vuoto. Eseguire separatamente il runner dei registri minimi, le prove browser, la build, la suite di rilascio e il controllo del manuale. Esiti nel verbale. Nessun merge o rilascio.

## Base storica dell’intervento

Spec: ../specs/2026-12-11-quaderno-persistenza-condivisa.md
Branch dedicato; nessun merge su main o intervento produzione.
## Verifica successiva alla PR #188
- [x] Confrontare le versioni di dicembre e il catalogo PostgreSQL del Quaderno, ripetere i test isolati e verificare la rimozione del badge nel browser. Esiti e rollback nel verbale.

## Sequenza e gate
- [x] P0. Fissare SHA base, inventariare tutte le chiavi browser, servizi, provider, flag e migrazioni; tracciare CRUD, letture export, dipendenze e test. Verificare modello farm/tenant e ruoli; documentare lacune. Gate: matrice con file/righe e schema locale.
- [x] P1. Definire vincoli e helper autorizzazione riusabili, test negativi cross-tenant e archiviati; non modificare policy esistenti senza test di regressione.
- [x] P2. Catasto: migration additiva, RPC transazionale, repository TypeScript, integrazione UI, test superfici e concorrenza.
- [x] P3. Rotazioni: persistenza riferimenti canonici, aggiornamento idempotente, integrazione assegnazioni condivise, test.
- [x] P4. Aree fertilizzazione: migration e RPC, UI remota, test campagna/coltura/piano e nessun consumo.
- [x] P5. Import legacy: snapshot, dry run, ledger import, mapping ID, conflitti, retry e verifica; integrare cicli/sedi/irrigazione/monitoraggi già migrabili; test replay e crash.
- [x] P6. Magazzini: analisi per categoria, riconciliazione movimenti e inventario, migrazione controllata dei flag, test saldi e collegamenti operazioni.
- [x] P7. Integrare stampe, export e controlli; verificare documenti multi-orto e storico campagne; test browser multipli.
- [x] P8. Eseguire suite unitari, SQL locale, typecheck, build e test end-to-end con dati sintetici. Registrare comandi, esiti, SHA e difetti; correggere e ripetere fino a gate verde.
- [x] P9. PR dedicata con report, procedura rollback e checklist rilascio; lasciare produzione intatta. Non dichiarare completato senza evidenze.
## Tracciamento
Ogni fase: commit separato, aggiornamento checklist solo dopo test, evidenze nel report. Blocchi espliciti, nessuna cancellazione legacy, nessun reset DB remoto. Rollback applicativo preserva dati importati e snapshot; eventuali correzioni schema additive.

Il verbale P0 identifica ruoli, assegnazioni e titolarità già presenti. L’accesso condiviso richiede una delega verificata per ciascun orto.

La prova SQL parte da fixture minime in un cluster nuovo e da una copia del solo schema Supabase locale per l’upgrade. Il ripristino di un backup viene verificato su un database distinto. I test di regressione della landing seguono il design attuale su richiesta esplicita. Il blocco storico esterno al Quaderno è riportato nel verbale.

P0–P9 verificati. La [PR draft #186](https://github.com/magmadvlab/ortomio-pro/pull/186) contiene verbale, esiti dei test e procedura di rollback.

## Consolidamento con le produzioni in ingresso e le elaborazioni

Completato il consolidamento di `9df48f90` (#185) sul branch della #186. Risolti i tre conflitti nel Catasto e nelle esportazioni, verificato lo schema pilota e quello normalizzato, ripetuti i test di release, SQL e browser. Gli esiti sono nel verbale di collaudo. La #182 riguarda la campagna commerciale.

## Operazioni esportate e raccolte per il DDT

Verificare su due database sintetici separati PDF, CSV, JSON, ZIP, SRA01, salvataggio ripetuto del DDT e rilettura di 7 kg residui su 12 kg dopo una spedizione di 5 kg.

## Collaudo locale delle elaborazioni

Registrare un’irrigazione con nota univoca, riaprire i costi e controllare volume e stima dell’acqua. Importare due volte lo stesso CSV con due cicli sovrapposti, confrontando in banca dati le righe e i loro identificativi. Selezionare entrambi i cicli nei PDF Piemonte e Lombardia e contare nel testo estratto la nota dell’irrigazione.

## Verifiche sulle superfici e sui DDT

Confrontare passaggi, terreno interessato e selezioni di cicli sovrapposti nei PDF. Provare gli interventi parziali, gli annullamenti e la registrazione di una concimazione con più prodotti. Modificare la nota nel profilo aziendale, personalizzarla in emissione e confrontare testate e righe storiche dopo una seconda modifica della preferenza. Provare due orti della stessa azienda e l’isolamento rispetto a un altro proprietario.

## Collaudo annata agraria

Verificare le quattro decorrenze anche nell’anno bisestile. In un orto isolato selezionare la campagna 2024/25, registrare una semina e una raccolta sui due lati di Capodanno e inserire due controlli nelle campagne adiacenti. Controllare registro, costi, statistiche, Excel, PDF/CSV/JSON e i due PDF regionali. Emettere due DDT a dicembre e uno a gennaio ripetendo le chiamate, quindi leggere dal database gli anni e i numeri assegnati.

## Apporti NPK per ettaro

Implementati i calcoli sui movimenti storici, il riepilogo del periodo e la preferenza di stampa. Collaudo ripetibile con la suite di rilascio e con `scripts/test-notebook-nutrients.mjs` su app e Supabase locali.

## Reflui liquidi con analisi sul secco

Estesi maschera di fertilizzazione, validazione, storico prodotto e stampe. Verifica ripetibile tramite la suite di rilascio e lo script locale test-notebook-nutrients.mjs.

## Azoto da reflui per appezzamento

Collegato il controllo alla selezione della campagna e dell’appezzamento in Quaderno → Controlli. Verifica nel browser locale con scripts/test-notebook-nitrates.mjs e regressioni per superfici parziali, multiparcellari e classificazioni storiche.

## Controlli documentali PAC

Estesi gli impegni dichiarabili sulle unità produttive e aggiunto il controllo in Quaderno → Controlli. Collaudo ripetibile tramite scripts/test-notebook-pac.mjs e suite di rilascio, usando il registro condiviso dei cicli e le associazioni documentali già presenti.

## Fase fenologica BBCH negli interventi

Estesi maschere, vincoli locali, registro, profili PDF e statistiche. Il collaudo scripts/test-notebook-bbch.mjs segue il codice di una semina inserita dal browser fino ai file scaricati e include trattamento, fertilizzazione multiprodotto e riga senza fase.

## Schede dei trattamenti fitosanitari

Collegati planner e dettaglio del registro alle due schede e al PDF del trattamento. Aggiunta preferenza per orto e acquisizione delle istruzioni alla registrazione. Collaudo tramite scripts/test-notebook-treatment-sheets.mjs e suite di rilascio locali.

### Dose di catalogo per ettaro

Estendere le impostazioni del Quaderno e rendere facoltativa la dose di catalogo. Esporre dose e unità nella scheda dell’agrofarmaco. Applicare la proposta alla selezione del prodotto nel trattamento e nella programmazione. Collaudare con prodotti fittizi, cambio unità, modifica manuale, dati mancanti, dose per litro e preferenza disattivata.

### Numerazione delle unità produttive

Gestire l’assegnazione nel database condiviso alla creazione del ciclo. Collegare la preferenza del Quaderno al modulo di inserimento. Eseguire il collaudo con creazioni concorrenti, duplicati manuali, retry del salvataggio, import ripetuto e cambio di modalità. Ripetere la migrazione su dati storici con codici coincidenti e mancanti.

### Tolleranza delle superfici grafiche

Salvare la soglia per orto. Calcolare l’area dalle coordinate e pubblicare gli esiti in Controlli con il filtro appezzamento. Verificare su Supabase locale uno scostamento sotto soglia, uno esattamente al limite e uno sopra, confrontando i dati originari prima e dopo la consultazione e il cambio della preferenza.

### Soglia delle giacenze residue

Integrare la preferenza con gli archivi di magazzino, i settori e la stampa. Usare il saldo corrente di ciascun lotto senza rettifiche automatiche. Verificare in browser con tre carichi e tre scarichi, inclusione dei lotti azzerati, PDF e ritorno alla soglia zero. Confrontare righe di inventario, movimenti e saldi storici prima e dopo.

### Gestione magazzino

Completate in locale la preferenza per orto, la protezione SQL delle scritture e la consultazione delle giacenze con gestione sospesa. Collaudati salvataggio, ricaricamento, sospensione, registrazione di interventi, riattivazione e ripetizione di uno scarico. Risultati nel verbale.

### Evidenziazione dei filtri di ricerca

Aggiunta la preferenza ai dati condivisi del Quaderno. Il collaudo da browser confronta lo stile calcolato e le righe complete, in ordine, con ricerca vuota, parziale, puntuale e senza corrispondenze.

### Numerazione dei DDT nelle partite di produzione

Aggiunta la modalità manuale nella RPC e nella nuova partita. Il collaudo comprende cambio di modalità da browser, numero obbligatorio e valido, duplicato, concorrenza, ripetizione dopo il cambio di modalità, confronto delle testate e righe storiche, indipendenza degli anni solari.

### Nota aziendale nella stampa dei DDT

Collegare la preferenza del Quaderno alla nuova partita e riutilizzare i campi persistenti notes e share_notes per stampa e ristampa. Verificare su PDF la nota presente e assente, la scelta sul singolo DDT e il contenuto storico dopo modifiche alla configurazione e al testo aziendale.

### Volumi d’acqua nelle stampe

Collaudare da browser la preferenza esistente nei due stati e dopo la riattivazione. Confrontare PDF standard, regionali, tracciatura e PDF incluso nello ZIP con irrigazioni, trattamenti e concimazioni registrati. Verificare anche la stampa delle schede di trattamento.

### Somma delle superfici visualizzate in stampa

Collaudare attivazione, disattivazione e riattivazione da browser, due appezzamenti, passaggi ripetuti, cicli sovrapposti, restrizione per nome e data, sovrapposizione parziale ignota e totale catastale con più assegnazioni.

### Dettaglio delle superfici parziali

Collaudare in locale una lavorazione parziale e un trattamento integrato con una fascia esclusa. Alternare la preferenza aziendale e confrontare il testo dei PDF, le somme e i dati sorgente per entrambe le operazioni.

### Intestazione della stampa SQNPI

Salvare e ricaricare la preferenza aziendale. Confrontare il testo estratto dai PDF SQNPI prima, durante e dopo l’attivazione, verificando ogni pagina, gli interventi, i due totali e il PDF standard.

### Controllo finale delle impostazioni

Completato il confronto delle 20 voci, il salvataggio combinato da due schede e il collaudo dei flussi in ambiente isolato. La matrice funzionale e gli scostamenti sono riportati nel verbale conclusivo.

### Criterio della dose minima per ettaro

Applicare la migrazione additiva nel database isolato. Collaudare dal catalogo al trattamento entrambi i criteri, minima esplicita, prodotto senza minima, cambio prodotto, modifica salvata e spegnimento della proposta.

### Attivazione del controllo nitrati

Confrontare prima e dopo due cicli di disattivazione e riattivazione sia un totale calcolabile sia una selezione con analisi incompleta. Verificare persistenza dopo ricarica, dettaglio delle segnalazioni e integrità del registro delle fertilizzazioni.

### Attivazione indipendente dei controlli PAC

Provare le quattro combinazioni su un ciclo con SRA19 documentato ed ECO 5 incompleto. Confrontare le segnalazioni e i dati salvati a ogni passaggio e l’intero prospetto dopo la riattivazione.

### Base predefinita per i reflui liquidi

Alternare la preferenza predefinita dopo avere registrato concimazioni ordinarie e reflui con analisi completa e incompleta. Confrontare dati e apporti in stampa e verificare la proposta modificabile sui nuovi reflui.

### Attivazione delle fasi BBCH

Disattivare e riattivare BBCH in un orto con trattamento, semina e fertilizzazione già registrati. Verificare i moduli, una nuova semina senza fase, i codici storici e il valore assente in registro, PDF, CSV, JSON, XLSX e ZIP.

### Inserimento manuale della superficie

Disattivare e riattivare la preferenza. Confrontare i dati storici e i PDF di più periodi, con interventi ripetuti e parziali. Provare la registrazione su intere unità e l’inserimento manuale dopo la riattivazione.
