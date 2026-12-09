# 01 · Trattamenti fitosanitari

**Stato: aperta.** Prima voce del [piano Operazioni](2026-12-09-quaderno-operazioni.md).

## Riferimento e ambito

Il menu fornito conferma il nome della voce. Il collegamento ricevuto punta a [Trattamenti fitosanitari in QdC](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiTrattamenti). Dal menu originale è stato verificato il primo passaggio di Nuova operazione. I requisiti già confermati dall’utente sono accesso dal Quaderno, riuso degli archivi, data effettiva esplicita e lavoro locale.

## Intervento e prove

| Passo | Dove lavorare | Prova di accettazione |
| --- | --- | --- |
| 1. Accesso dal Quaderno | Selettore Operazioni in app/app/quaderno e navigazione esistente | La voce mostra il nome del riferimento. Anche un vecchio collegamento a Trattamenti apre lo stesso elenco. Il comando di inserimento conserva orto e collegamento di ritorno. |
| 2. Data effettiva | TreatmentPlanner e servizi di esecuzione | Un’operazione pianificata per un giorno ed eseguita un altro conserva il secondo giorno in registro. Una data assente o impossibile impedisce la registrazione. Verificare anche la rilettura a cavallo di anno. |
| 3. Archivio e scarico | treatment_register, servizio di registrazione e movimenti di magazzino esistenti | Controllare che la stessa conferma ripetuta produca un solo trattamento e un solo scarico. Verificare prodotto, quantità, unità e orto. Distinguere il rifiuto della transazione (il ritento riparte dallo stesso piano) dalla registrazione con avviso di scorta insufficiente (lo scarico resta a zero). |
| 4. Storico | Quaderno, rettifiche, annullamenti e collegamenti ai rilievi | Aprire il dettaglio di una registrazione, verificare l’esposizione della data e i percorsi esistenti di consultazione, anche per dati storici. Verificare che orto archiviato e modalità di sola consultazione escludano l’inserimento. |
| 5. Confronto finale | Modulo di riferimento e modulo locale | Annotare i campi effettivamente osservati e colmare le differenze documentate. Registrare test, revisione indipendente e questioni ancora aperte. |

## Schema

Il Quaderno legge treatment_register.treatment_date. Gli script locali notebook_treatments e notebook_revisions descrivono registrazione, movimenti e revisioni. L’indice per garden_id e planner_execution_id riguarda le esecuzioni che forniscono quell’identificativo. La verifica del codice SQL offre evidenza sulla definizione presente nel repository. Le prove applicative vanno tracciate separatamente.


## Evidenze locali del 9 dicembre 2026

- La revisione del piano ha confrontato le 17 voci con il menu e i nove dati di Fertilizzazioni con la schermata. Ruflo AI Team ha registrato il solo ciclo 01 in locale. Sviluppo, schema e revisione hanno avuto incarichi distinti.
- Il test dell’interfaccia Quaderno con archivi simulati è passato a 1440 e 390 pixel. Ha verificato accesso dal menu, nome visibile, rilettura del collegamento storico dopo il ricaricamento, orto e ritorno nel link di inserimento, e assenza dei comandi di inserimento per l’orto archiviato.
- Prova completa in Chrome su localhost. Dal Quaderno si apre Nuova operazione. Un doppio clic registra «Prodotto due», 11 marzo 2026, 4 g/L. Torna al Quaderno ripristina orto, campagna 2026 e filtro Trattamenti. Dopo un ricaricamento senza cache si ritrova una sola registrazione, con lo stesso prodotto e la stessa data. Le pagine, il servizio di esecuzione e la proiezione dell’elenco sono quelli del progetto. La persistenza e le risposte del database sono simulate.
- Le suite locali di registrazione, persistenza, visualizzazione, monitoraggi ed esportazione hanno superato 80 test, compresi quelli del pianificatore e della conferma concorrente. Build delle pagine Quaderno e Nutrizione, controllo TypeScript del progetto e sincronizzazione dei 47 capitoli della guida superati. I test usano dati di prova e provider locali o simulati.
- In Chrome, con i componenti reali e i servizi dati simulati, sono stati verificati data e categoria inizialmente vuote, blocco prima dell’inserimento in assenza di data o prodotto, cambio di prodotto con dose e relativa unità, doppio clic, ritento sullo stesso piano dopo un errore e consultazione dell’orto archiviato. Un’altra prova ha simulato due schede che aggiornano lo stesso trattamento fra la lettura e il salvataggio.
- Per un lavoro registrato direttamente, il planner usa il giorno effettivo anche per il proprio campo obbligatorio scheduled_date. Un piano esistente conserva la data prevista originaria. Iniezione al tronco e fumigazione sono conservate nelle note perché il registro strutturato prevede quattro modalità. Il metodo per la concia viene salvato come seed e quello per il terreno come soil.
- L’ispezione degli script ha individuato l’indice di unicità per orto ed esecuzione e il trigger che aggiorna il lotto nella transazione del registro. Il test SQL notebookExecution.sql contiene casi di secondo invio e scorta insufficiente. Una lettura del catalogo PostgreSQL del container locale di audit OrtoMio ha confermato la presenza di treatment_register e l’assenza di notebook_finish_execution() e farm_profiles. Il test transazionale richiede questi oggetti e resta da eseguire su uno schema idoneo. Nessuna migrazione applicata.

## Confronto con il modulo originale

L’elenco dei trattamenti dichiara otto gruppi di dati: data, unità produttive, agrofarmaci, volume d’acqua impiegato, totale acqua utilizzata, attrezzature, operatori e nota. In Nuova operazione il primo passaggio consente di selezionare più unità produttive, anche con colture diverse, e proseguire insieme. La data «Mostra attive al» è un filtro delle unità. Ogni registrazione conserva separatamente la propria data di esecuzione.

Nella schermata iniziale si può filtrare per unità o codice, coltura, varietà, anno delle raccolte, stato di conferma, data di attività e piano di fertilizzazione o irrigazione. La tabella riporta identificativo, coltura/varietà, tipo di coltivazione, comune, pratica, superficie, periodo, impianto e raccolte. Nell’azienda di prova del riferimento l’elenco è vuoto. La verifica diretta dei passaggi successivi richiede una schermata ottenuta dopo la scelta delle unità. Il valore esistente «Miscela (L)» del planner va distinto dai due dati acqua dichiarati dal riferimento.

### Verifica della struttura dati della scheda 01

| Gruppo dichiarato dal riferimento 2026 | Riscontro in OrtoMio e verifica residua |
| --- | --- |
| Data | Il salvataggio richiede la data effettiva. La prova in Chrome l’ha ritrovata dopo il ricaricamento. |
| Unità produttive | Scelta iniziale multipla dall’archivio del Piano, ricerca per nome/codice, coltura e varietà. In Chrome, con persistenza simulata, un unico trattamento associato a Campo Nord e Campo Sud compare in entrambi i filtri. Lo schema locale predisposto salva anche i nomi alla registrazione. Restano da confrontare gli ulteriori filtri del riferimento e il legame fra prodotto, coltura e rilievi su unità con colture diverse: il registro attuale conserva un solo codice EPPO del trattamento. |
| Agrofarmaci | Il percorso locale registra un prodotto con dose, unità e metodo. La guida storica descrive anche più prodotti nella stessa operazione. La gestione di una miscela multiprodotto resta da verificare nel modulo corrente e da confrontare con il registro locale. |
| Volume d’acqua impiegato | La guida del 2019 descrive un volume specifico in hL/ha. Verificare unità e modalità nel modulo corrente prima di completare il campo dedicato. |
| Totale acqua utilizzata | La guida del 2019 descrive il totale in hL. Verificare il campo corrente e il suo rapporto con il volume di miscela già disponibile nel planner locale in litri. |
| Attrezzature | Esiste una selezione dall’archivio macchinari. Da verificare se il modulo corrente consente più attrezzature sulla stessa registrazione. |
| Operatori | Il registro conserva l’operatore. Da verificare possibilità di più operatori, ruoli e obbligatorietà nel modulo corrente. |
| Nota | Il planner e il dettaglio del registro dispongono del campo note. Verificare la rilettura insieme agli altri campi nella prova finale di parità. |

Fonti: [elenco attuale Trattamenti fitosanitari](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiTrattamenti) e [guida ai trattamenti, luglio 2019](https://quadernodicampagna.imagelinenetwork.com/includes/manualiFunzioni/interventiTrattamenti.pdf), pp. 3–8. Il riferimento corrente ammette più colture nella stessa operazione. L’esempio storico della figura 4 distingue superficie, volume specifico e totale, senza stabilire una quantità da proporre all’utente.

**Vincolo per le prove su database.** La nuova selezione multipla usa la migrazione locale `20261209200000_treatment_production_units.sql`, preparata e verificata a livello di codice. Le letture dello storico continuano a funzionare anche con lo schema precedente. Il salvataggio con unità esplicite segnala un errore se il database è privo dei campi necessari. La prova transazionale sul database resta aperta.

La verifica successiva della selezione multipla ha superato 101 test locali. In Chrome, dopo il ricaricamento dell’elenco, la registrazione su due unità compariva una sola volta e si ritrovava filtrando per ciascuna unità. Le prove degli export hanno verificato che le due unità restino sulla stessa riga. Sono passati anche la build delle pagine Quaderno e Nutrizione e il controllo della guida.
