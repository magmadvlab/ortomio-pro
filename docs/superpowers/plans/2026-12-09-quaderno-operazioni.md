# Quaderno di campagna · Piano delle operazioni

Questa scheda dettaglia la macrovoce **Operazioni**. La sequenza complessiva e il censimento di Azienda, Magazzini e delle altre aree sono nel [piano delle nove macrovoci](2026-12-09-quaderno-macrovoci.md).

## Ordine di lavoro

La schermata del menu Operazioni del 9 dicembre 2026, ore 14.04.14, stabilisce nomi e ordine. Si lavora su una voce alla volta. Su richiesta dell’utente la voce 02 ha la precedenza mentre la 01 resta sospesa. Per ogni voce si prepara un piano con riferimento, comportamento osservato, codice da riusare, modifiche, prove di accettazione ed esito della revisione. I link ricevuti in anticipo si raccolgono qui. Si apre la voce successiva quando quella precedente ha un verbale di chiusura con esito delle prove e rilievi risolti.

## Cosa deve poter registrare l’utente

Per ognuna delle 17 voci l’utente deve poter partire da **Quaderno → Operazioni**, scegliere la voce, inserire la data e i dati specifici, salvare, tornare nell’elenco e riaprire la registrazione dopo un ricaricamento. Questa è la prova di accettazione di ogni voce. La tabella descrive il risultato richiesto per ciascuna. Lo stato indica l’avanzamento dello sviluppo.

Ogni tipo di operazione ha una scheda di inserimento e di dettaglio propria. Nel suo piano si trascrive la struttura dalla schermata specifica: per ogni campo si documentano etichetta, archivio di origine, valori e unità ammessi, obbligatorietà, eventuali selezioni multiple, destinazione del dato e punto di rilettura. Si riportano come confermate solo le proprietà osservate. Il test di chiusura confronta campo per campo i dati inseriti con il dettaglio riaperto. I nove campi documentati per Fertilizzazioni definiscono la sola scheda 02.

Le schermate del 9 dicembre, ore 14.35.44 e 14.35.52, documentano rispettivamente i menu Magazzini e Operazioni. Nomi e ordine seguono il secondo menu. Il primo identifica gli archivi da riusare per prodotti, lotti e movimenti. I campi, le unità e gli eventuali automatismi specifici si verificano sul modulo della singola voce. [Pagina di riferimento Operazioni](https://quadernodicampagna.imagelinenetwork.com/default.cfm?gruppo=operazioni)

| N. | Voce | Stato | Registrazione da salvare e riaprire nel Quaderno |
| --- | --- | --- | --- |
| 01 | Trattamenti fitosanitari | Sospesa per priorità alla 02 | Trattamento eseguito, con data effettiva, prodotto e dose. Verificare il collegamento al lotto di agrofarmaco e lo scarico quando previsto. [Piano 01](2026-12-09-quaderno-operazioni-01-trattamenti.md) |
| 02 | Fertilizzazioni | Registrabile in locale, collaudo database finale | Fertilizzazione datata sulle unità produttive interessate, con i nove dati documentati e il collegamento al fertilizzante in inventario. [Scheda 02](2026-12-09-quaderno-operazioni-02-fertilizzazioni.md) |
| 03 | Trattamenti corroboranti | In coda, link ricevuto | Trattamento datato con il corroborante impiegato. Riconciliare la registrazione con il movimento del magazzino corroboranti. [Riferimento QdC](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiCorroboranti). |
| 04 | Distribuzione sostanze di base | In coda, schermata elenco acquisita | Distribuzione datata con la sostanza impiegata. Riconciliare la quantità con il relativo magazzino. [Scheda 04](2026-12-09-quaderno-operazioni-04-sostanze-di-base.md) |
| 05 | Confusione sessuale / Disorientamento | In coda | Intervento datato con la tecnica eseguita e il materiale impiegato. Verificare sul modulo il collegamento a magazzino e monitoraggi. |
| 06 | Concia sementi | In coda | Concia datata con lotto di sementi e prodotto impiegato. Riaprire l’intervento dall’elenco delle conce. |
| 07 | Disinfestazione magazzini derrate | In coda | Disinfestazione datata associata al deposito interessato. Verificare il collegamento ai settori di stoccaggio esistenti. |
| 08 | Trattamenti su Derrata | In coda | Trattamento datato sulla derrata interessata. Verificare l’identificazione della derrata o del lotto nel suo archivio. |
| 09 | Lancio ausiliari | In coda | Lancio datato con l’ausiliare impiegato e il riferimento alla relativa giacenza. |
| 10 | Semine | In coda | Semina con data effettiva e lotto di sementi. Ritrovare lo scarico collegato nella scheda della semina. |
| 11 | Trapianti | In coda | Trapianto con data effettiva e lotto del vivaio. Ritrovare lo scarico delle piantine collegato al trapianto. |
| 12 | Sovesci / consociazioni / trasemine | In coda | Operazione colturale datata con la modalità eseguita. Provare inserimento e rilettura di ciascuna delle tre modalità. |
| 13 | Irrigazioni | In coda | Irrigazione eseguita con la data effettiva, riletta dal registro irriguo. |
| 14 | Altre operazioni colturali | In coda | Lavorazione eseguita con data e tipologia, riletta dal registro delle lavorazioni. |
| 15 | Raccolte | In coda | Raccolta datata con l’unità produttiva interessata, riletta dal registro raccolte esistente. |
| 16 | Smaltimento rifiuti | In coda | Smaltimento datato con i dati specifici del rifiuto. Confermare dal modulo gli eventuali documenti da associare. |
| 17 | Calcola botte | In coda | Calcolo salvato con data, parametri inseriti, unità e risultato. Riaprirlo dall’elenco dei calcoli. La registrazione di un trattamento effettivamente eseguito è un’azione distinta. |

## Quando applicare le migrazioni

La decisione del 9 dicembre 2026 è di preparare i file SQL durante il lavoro e applicarli alla fine. Per ogni voce si registrano le prove locali di inserimento, rilettura e gestione degli errori. Le verifiche che richiedono il database aggiornato rimangono elencate nella scheda della voce per il collaudo finale. La chiusura del piano complessivo richiede l’esito di quel collaudo.

## Strategia concordata

Il risultato atteso è un Quaderno in cui l’utente registra ogni voce dal suo menu, con la data effettiva e i dati specifici della scheda, e la ritrova nello storico della campagna. Le voci che consumano materiali collegano la registrazione agli scarichi e alle giacenze degli archivi esistenti.

Per ogni voce si usa Blueprint o Ruflo per organizzare il lavoro. Prima si confrontano la schermata QdC e il codice esistente. Poi si integrano modulo, registro e archivi. Un secondo agente rivede dati e migrazione, mentre una prova dal menu verifica inserimento, ricaricamento e dettaglio. Il piano riporta separatamente ciò che è verificato in locale, ciò che richiede il confronto con un’altra schermata e ciò che verrà provato sul database alla fine. Una variazione di priorità lascia visibili le verifiche ancora aperte sulla voce sospesa.

## Archivi da riusare

Nel Quaderno locale, la sezione Magazzino dà accesso ad agrofarmaci, fertilizzanti, corroboranti, sostanze di base, sementi, trappole, ausiliari e piantine. Per le derrate apre le raccolte, per le etichette e SDS apre il fascicolo. Sono presenti anche settori di stoccaggio e stampa della situazione di magazzino. Nel piano di ogni operazione che consuma un prodotto si verifica il collegamento al movimento e alla quantità residua nel relativo archivio.

## Chiusura di ciascuna voce

1. Confrontare elenco e inserimento con il riferimento della voce. Annotare i campi visibili, le unità, i passaggi e le incertezze che influiscono sul risultato.
2. Seguire il percorso dal Quaderno ai servizi e alle tabelle. Identificare gli archivi esistenti, i permessi e lo stato delle registrazioni precedenti.
3. Integrare in locale e provare il percorso normale. Ogni registrazione di un’operazione richiede la data effettiva scelta dall’utente. Per ogni voce, compresa Calcola botte, documentare una prova completa di inserimento e salvataggio, ritorno all’elenco, ricaricamento e riapertura del dettaglio. Confrontare tipo, data e dati specifici con quelli inseriti. Verificare filtro campagna, data assente o impossibile, annullamento prima del salvataggio e secondo invio della stessa conferma.
4. Per le operazioni che movimentano prodotti, verificare quantità, unità, collegamento allo scarico e comportamento al secondo invio. Per Calcola botte, verificare il risultato con i dati di esempio e controllare che il solo salvataggio del calcolo mantenga invariate le giacenze.
5. Registrare test eseguiti, loro ambito e revisione indipendente. Rendere esplicita la distinzione tra prove locali e verifiche su database. Eventuali migrazioni necessarie si preparano e si revisionano come file locali. Accumulare i file SQL verificati per la fase finale. Durante lo sviluppo delle singole voci si verificano modulo, servizi e definizioni SQL in locale. Registrare separatamente le prove che richiedono lo schema applicato.
6. Aggiornare la scheda con prove ed esito. Se resta un requisito aperto, indicare il punto preciso e mantenere la stessa voce attiva.
