# 01 · Trattamenti fitosanitari

**Stato: aperta.** Prima voce del [piano Operazioni](2026-12-09-quaderno-operazioni.md).

## Riferimento e ambito

Il menu fornito conferma il nome della voce. Il collegamento ricevuto punta a [Trattamenti fitosanitari in QdC](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiTrattamenti). La pagina di inserimento va confrontata campo per campo prima della chiusura. I requisiti già confermati dall’utente sono accesso dal Quaderno, riuso degli archivi, data effettiva esplicita e lavoro locale.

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
- Le suite locali di registrazione, persistenza, visualizzazione, monitoraggi ed esportazione hanno superato 80 test, compresi quelli del pianificatore e della conferma concorrente. Build delle pagine Quaderno e Nutrizione, controllo TypeScript del progetto e sincronizzazione dei 47 capitoli della guida superati. I test usano dati di prova e provider locali o simulati.
- In Chrome, con i componenti reali e i servizi dati simulati, sono stati verificati data e categoria inizialmente vuote, blocco prima dell’inserimento in assenza di data o prodotto, cambio di prodotto con dose e relativa unità, doppio clic, ritento sullo stesso piano dopo un errore e consultazione dell’orto archiviato. Un’altra prova ha simulato due schede che aggiornano lo stesso trattamento fra la lettura e il salvataggio.
- Per un lavoro registrato direttamente, il planner usa il giorno effettivo anche per il proprio campo obbligatorio scheduled_date. Un piano esistente conserva la data prevista originaria. Iniezione al tronco e fumigazione sono conservate nelle note perché il registro strutturato prevede quattro modalità. Il metodo per la concia viene salvato come seed e quello per il terreno come soil.
- L’ispezione degli script ha individuato l’indice di unicità per orto ed esecuzione e il trigger che aggiorna il lotto nella transazione del registro. Il test SQL notebookExecution.sql contiene casi di secondo invio e scorta insufficiente. Una lettura del catalogo PostgreSQL del container locale di audit OrtoMio ha confermato la presenza di treatment_register e l’assenza di notebook_finish_execution() e farm_profiles. Il test transazionale richiede questi oggetti e resta da eseguire su uno schema idoneo. Nessuna migrazione applicata.

**Confronto ancora aperto.** Il link della voce 01, aperto nella sessione del sito di riferimento, ha mostrato una pagina vuota. Serve la schermata «Trattamenti fitosanitari → Nuova operazione» per verificare campi e passaggi. La schermata disponibile per Fertilizzazioni appartiene alla voce 02.
