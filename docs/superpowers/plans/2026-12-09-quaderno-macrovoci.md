# Quaderno di campagna · Piano delle nove sezioni

## Perimetro e stato

Ricognizione del 9 dicembre 2026 sul worktree con base `2202a515`, incluse le modifiche locali alla navigazione. Le schermate ricevute fissano nomi e ordine delle sezioni e delle voci in Azienda, Piano di coltivazione, Magazzini, Monitoraggi e Operazioni. Per Rintracciabilità, Stampe ed Elaborazioni sono descritti i collegamenti effettivi di OrtoMio. Il Riepilogo è un accesso ai totali della campagna. [Navigazione](../../../services/workspaceNavigation.ts) · [Pagina Quaderno](../../../app/app/quaderno/page.tsx)

**Modificabile** indica un percorso per aggiornare una scheda salvata. **Registrabile** indica un percorso di inserimento e salvataggio. **Consultazione** indica lettura, calcolo, stampa o export. **Parziale** identifica la funzione disponibile e quella ancora aperta. **Mancante** indica l'assenza del percorso richiesto nella voce del Quaderno. Queste classificazioni derivano dal codice. Le prove già eseguite e il relativo ambito restano nei verbali delle singole schede. L'orto archiviato, i permessi e la versione dello schema possono limitare le azioni disponibili.

### 1. Azienda

La sezione riusa le anagrafiche dell'applicazione. [Menu Azienda](../../../components/quaderno/NotebookCompany.tsx) · [Elenco e modifica schede](../../../components/quaderno/NotebookDirectory.tsx)

| Voce | Stato e percorso |
| --- | --- |
| Anagrafica azienda | Modificabile. Scheda azienda e gestione del profilo con CUAA. [Modulo](../../../components/quaderno/FarmProfileForm.tsx) |
| Gestione documenti | Registrabile. Allegato, metadati, associazione a una scheda e sostituzione con storico. [Fascicolo](../../../components/quaderno/NotebookDossier.tsx) |
| Isole aziendali / Poderi / Lotti | Parziale. Creazione e modifica dei poderi, collegamento agli appezzamenti. Manca una gestione distinta di isole e lotti aziendali. |
| Operatori | Modificabile. Nominativo, patentino e scadenza. [Risorse aziendali](../../../components/quaderno/FarmResources.tsx) |
| Contoterzisti | Modificabile. Il registro seleziona i fornitori contrassegnati come contoterzisti e permette di salvarne la scheda. |
| Macchine e attrezzi | Modificabile. Tipologia, matricola o targa e taratura. [Risorse aziendali](../../../components/quaderno/FarmResources.tsx) |
| Fornitori | Modificabile. Anagrafica, tipo di fornitura e approvazione nel registro fornitori. |

#### Verifica delle azioni di gestione

I sette ingressi sono stati aperti in Chrome con dati simulati nella verifica delle macrovoci. Il controllo dei moduli e dei servizi del Quaderno conferma questi percorsi di gestione.

- **Anagrafica azienda.** Apri un profilo e scegli **Modifica anagrafica aziendale**. Per creare un profilo si segue **Gestisci azienda e appezzamenti** verso Impostazioni.
- **Gestione documenti.** Il fascicolo permette di archiviare un file, riaprirlo, collegarlo a una scheda e conservare lo storico delle sostituzioni. Il fascicolo completo richiede lo schema esteso.
- **Isole aziendali / Poderi / Lotti.** Si può creare o rinominare un podere e assegnargli unità produttive. Lo schema dei poderi è nella migrazione `20261209100000_notebook_directory.sql`. Le schede distinte di isole e lotti aziendali sono da sviluppare.
- **Operatori e Macchine e attrezzi.** L'elenco apre la creazione e il dettaglio della singola scheda apre la modifica, con salvataggio nelle anagrafiche esistenti.
- **Contoterzisti e Fornitori.** Entrambi usano l'archivio fornitori. Il filtro dei contoterzisti e il modulo fornitori del Quaderno usano il campo `is_contractor` della migrazione delle anagrafiche.

Per il collaudo finale eseguire un salvataggio e una riapertura per ogni tipo di scheda con account di prova e schema aggiornato. Includere il caricamento e la rilettura di un documento, l'associazione di un'unità a un podere e la verifica che un contoterzista compaia anche tra i fornitori. Il presente controllo attesta navigazione e disponibilità del codice di gestione. I salvataggi su database restano da collaudare.

#### Scheda attiva · Anagrafica azienda

Le tre schermate delle 15.59.42, 15.59.56 e 16.00.05 documentano **Dati anagrafici**. Si vede anche la scheda **Altri dati aziendali**. Il suo contenuto resta da acquisire.

| Gruppo | Campi visibili nel QdC | Copertura OrtoMio |
| --- | --- | --- |
| Sede principale o legale | Ragione sociale, telefono, fax, e-mail, nazione, provincia, comune, CAP, indirizzo | Già disponibili denominazione, indirizzo, comune e provincia. Da integrare telefono, fax, e-mail, nazione e CAP. |
| Mappa della sede | Latitudine e longitudine inseribili a mano, azione di aggiornamento della mappa | Da integrare nella scheda della sede. |
| Dati del titolare | Cognome, nome, e-mail | Da integrare separatamente dai recapiti aziendali. |
| Nascita | Data, comune, CAP, provincia, Stato | Da integrare come dati del titolare. |
| Residenza | Indirizzo con civico, comune, CAP, provincia | Da integrare separatamente dalla sede legale. |
| Foto e note | Foto fino a 360 × 360 pixel e note nella sezione del titolare | Da integrare la foto del titolare. Il profilo attuale ha un logo e note aziendali. |

Nel riferimento hanno l'asterisco telefono, nazione, provincia, comune, CAP e indirizzo della sede, oltre a cognome, nome ed e-mail del titolare. Telefono e fax accettano cifre senza spazi. La sequenza di implementazione parte dal profilo esistente nel Quaderno e dai suoi dati già salvati. Integrare i nuovi dati mantenendo accessibili i profili storici incompleti. Il collaudo dovrà verificare formato dei recapiti, coordinate, caricamento della foto, salvataggio, ricaricamento e rilettura di sede e titolare sulla stessa scheda. Preparare l'eventuale SQL per la fase finale. [Modulo attuale](../../../components/quaderno/FarmProfileForm.tsx) · [Modello dati](../../../types/farmRegistry.ts)

**Implementazione locale.** Il modulo del Quaderno ora comprende i dati osservati e la mappa Leaflet della sede. Il punto si imposta sulla mappa o tramite coordinate e appartiene al profilo aziendale, mentre le geometrie coltivate restano negli appezzamenti. La migrazione `20261209230000_notebook_farm_identity.sql` aggiunge i dati al profilo esistente. Superati TypeScript, otto test mirati e analisi sintattica SQL. Restano il collaudo visivo della mappa e il salvataggio con schema aggiornato.

#### Gestione documenti · riferimento delle 16.04.15

La schermata documenta cinque viste, nell’ordine **Documenti azienda**, **Documenti unità produttive**, **Documenti operazioni**, **Documenti operatori aziendali**, **Documenti attrezzature**, seguite da **Nuovo documento azienda**. Mostra quattro filtri, **Descrizione**, **Tipo**, **Caricato nell’anno** e **Valido nell’anno**. La tabella riporta **Descrizione**, **Collegato a**, **Rintraccia**, **Validità dal**, **Validità al**, **Scarica file** e **Tipo documento**.

Il fascicolo esistente offre caricamento, download, categoria, titolo, scadenza, storico delle sostituzioni e collegamenti alle schede. L’elenco corrente è per orto, anche quando mostra più campagne. I documenti aziendali del riferimento valgono per tutta l’azienda. Per integrarli occorre definire il legame al profilo aziendale e verificare il caso di più orti della stessa azienda. Le viste di unità produttive, operazioni, operatori e attrezzature possono riusare i collegamenti esistenti. Servono ancora i filtri espliciti, la data di inizio validità e la tabella comune. L’anno di caricamento deriva dalla data del file archiviato. L’anno di validità si ricava dall’intersezione con l’intervallo di validità del documento.

La schermata indica PDF per i documenti aziendali e cita la possibilità di includerli in alcune stampe. Per definire il modulo di inserimento e le regole di stampa occorrono i relativi riferimenti. La prova di chiusura verifica un PDF aziendale e un allegato per ciascun tipo di scheda, filtri per anno, riapertura del collegamento e download. [Fascicolo esistente](../../../components/quaderno/NotebookDossier.tsx) · [Collegamenti alle schede](../../../components/quaderno/DocumentLinks.tsx)

**Stato locale.** Le cinque viste e i filtri usano il fascicolo e i relativi collegamenti. I nuovi PDF aziendali hanno un contrassegno esplicito. I documenti precedenti privi di collegamenti restano accessibili da un elenco dedicato. Il caricamento dei PDF aziendali e la validità iniziale richiedono la migrazione `20261209231000_notebook_document_views.sql`. L'ambito di accesso attuale è quello dell'orto selezionato. Resta aperto il caso di più orti della stessa azienda.

### 2. Piano di coltivazione

| Voce | Stato e percorso |
| --- | --- |
| Unità produttive | Modificabile tramite gestione appezzamenti. Il Quaderno mostra superficie, colture e collegamento alle successioni. |
| Successioni colturali | Parziale. Storico dei cicli in consultazione e registrazione di semine o trapianti **programmati**. La modifica diretta di un ciclo storico è da verificare. |
| Catasto | Modificabile tramite scheda e gestione dell'appezzamento. Mostra comune catastale, foglio, particella e subalterno. |
| Piani di fertilizzazione | Consultazione delle programmazioni e degli apporti previsti, con collegamento al planner per la gestione. Il consuntivo si registra in Operazioni. |
| Piani di irrigazione | Registrabile. Programma di zona e singolo intervento pianificato. [Programmazione](../../../components/quaderno/PlanIrrigationSchedule.tsx) |
| Piogge | Registrabile. Data, millimetri e zona quando associata. Le letture sono distinte dalle previsioni. |
| Fotografie | Registrabile. Data dello scatto, campo, titolo e allegato riapribile dal fascicolo. |

Riferimenti per rieseguire la verifica. [Sezioni e azioni del piano](../../../components/quaderno/CultivationPlan.tsx) · [Piogge e fotografie](../../../components/quaderno/PlanObservations.tsx) · [Piano di dettaglio](2026-12-09-quaderno-piano-coltivazione.md)

#### Unità produttive · modulo del Piano

Il riferimento completo delle 16.32.16 specifica descrizione, periodo, superficie, fioritura e prima raccolta prevista, protocolli, impegni PAC, vincoli e destinazione. Il modulo locale collega ogni ciclo a un appezzamento del Quaderno, permette di registrarlo per campagna e di rileggerlo nell’elenco filtrabile. La modifica multipla aggiorna «Da confermare». Le variazioni di protocollo registrano data e descrizione. La sede di conferimento si può riusare dai cicli locali o aggiungere al momento. Il podere si sceglie dall’archivio esistente oppure si usa l’associazione dell’appezzamento.

Il registro usa la memoria del browser per account e orto. La migrazione `20261209232000_notebook_production_cycles.sql` è preparata per il collegamento al database. Il collaudo dovrà verificare salvataggio e riapertura, filtri, modifica multipla, collegamento al podere e compatibilità con gli archivi esistenti. La prima data utile tiene conto dei trattamenti registrati per lo stesso appezzamento nel periodo del ciclo e segnala i tempi di carenza mancanti. Successioni mostra i cicli che intersecano la campagna e apre la voce corrispondente. Elenco dei cicli e dettaglio delle Operazioni si collegano per appezzamento e data. I percorsi di Fertilizzazioni, Trattamenti fitosanitari con unità selezionate e pianificazione dal Piano verificano la copertura del periodo, inclusi inizio e fine. Gli appezzamenti senza cicli mantengono il comportamento precedente. Se più cicli si sovrappongono, vengono indicati tutti i compatibili. Il catalogo delle sedi resta disponibile per utente e orto nel browser anche dopo una modifica della destinazione del ciclo. In Chrome con archivi simulati sono stati verificati creazione di ciclo e sede, ricaricamento, riapertura da Successioni, rifiuto di una fertilizzazione fuori periodo e registrazione con collegamento quando la data rientra nel ciclo. Dieci test mirati superati. Il controllo si estenderà ai moduli Operazioni ancora da implementare e ai percorsi di scrittura esterni al Quaderno durante il collaudo condiviso. Restano da confrontare le opzioni dei menu non aperti nel riferimento.

#### Successioni colturali · riferimento delle 16.48.52

La sottosezione del Piano di coltivazione mostra i cicli annuali e apre le relative Unità produttive. I filtri coprono nome o codice, coltura, anno, stato da confermare e periodo di attività. La cronologia mostra l'intervallo occupato nell'anno selezionato. L'anteprima catastale ordina i cicli visibili per data e li raggruppa per comune catastale, foglio e particella, includendo sezione e subalterno salvo scelta esplicita. Il comando genera un’anteprima dei cicli filtrati e segnala quelli con dati catastali incompleti. Il salvataggio conserva i riferimenti ai cicli nel browser per account e orto. Ripetendo il salvataggio per lo stesso anno, appezzamento e criterio catastale, il prospetto viene aggiornato. I cicli sorgente possono essere riaperti dalla rotazione salvata. Il flusso di anteprima e conferma è una scelta locale, poiché la schermata QdC mostra il comando ma non il passaggio successivo.

#### Catasto · riferimento delle 16.55.40

Da **Piano di coltivazione → Catasto** si apre l’elenco, si filtra per comune, foglio, coltura, unità produttiva e anno e si crea o modifica una particella. La scheda riusa comune, foglio, particella, sezione, subalterno e codice Belfiore. La superficie catastale è un valore della particella. La superficie assegnata è registrata per singolo ciclo, con rimando all’unità produttiva. Le assegnazioni contemporanee rispettano la superficie catastale e ciascun ciclo rispetta la sua superficie coltivata anche quando è assegnato a più particelle. I riferimenti storici degli appezzamenti rimangono consultabili e si possono completare riportando le superfici. I nuovi dati sono salvati nel browser per utente e orto. Il salvataggio condiviso e il riuso delle nuove assegnazioni nella generazione delle rotazioni restano da integrare.

#### Piani di fertilizzazione · aree omogenee

La schermata delle 16.58.31 mostra elenco, nuova area e criteri di omogeneità. Nel Quaderno, l’area locale associa uno o più cicli della stessa coltura a una programmazione comune della campagna. Nome, riferimento al suolo e tipo di impianto irriguo sono dichiarati dall’azienda. Varietà diverse sono ammesse. Elenco e modifica riaprono le unità collegate e recuperano il nome del piano dal planner esistente. I riferimenti sono conservati nel browser per utente, orto e campagna. La verifica del suolo e dell’impianto si basa sui dati dichiarati nel modulo. Il contenuto esatto della schermata di creazione del QdC e il salvataggio condiviso restano da confrontare nella fase successiva.

#### Piani di irrigazione · aree omogenee

Il Quaderno riusa le zone irrigue e le programmazioni OrtoMio della campagna, insieme ai cicli delle unità produttive. Per salvare un’area servono nome, almeno un’unità produttiva, programma comune, tipologia d’impianto, apporto massimo positivo e periodo. Le unità devono avere la stessa coltura. L’apporto è dichiarato in m³/ha per intervento o per campagna: queste unità e questi periodi sono una scelta di OrtoMio in attesa della schermata d’inserimento QdC. La data di riferimento è obbligatoria e deve rientrare nella campagna. Il registro condiviso conserva anche la data di registrazione. La migrazione `20261209233000_notebook_irrigation_areas.sql` dipende dalla migrazione dei cicli produttivi `20261209232000`. Il salvataggio condiviso registra area e cicli selezionati nella stessa transazione e verifica proprietà dell’orto, programma e appartenenza degli appezzamenti. Prima dell’applicazione il Quaderno indica la modalità locale. Dopo l’aggiornamento le schede locali si trasferiscono riaprendole, confermando la data se manca e salvando. La rilettura usa il registro condiviso e mostra programma, data e unità anche senza la cache del browser di origine. Le programmazioni, gli interventi pianificati e le irrigazioni registrate restano consultabili nella stessa sezione. Il valore dichiarato non configura le centraline e non viene dedotto dal solo tempo di funzionamento.

**Collaudo SQL locale, 9 dicembre 2026.** Le due migrazioni sono state applicate nell’ordine previsto a un PostgreSQL 18 isolato con tabelle di appoggio e identità di prova. Verificati inserimento e rilettura di data di riferimento, timestamp di registrazione, programma, valore e unità produttive. Verificati anche secondo salvataggio senza duplicati, rifiuto della data mancante, rifiuto di particelle di un altro orto, isolamento in lettura e scrittura e rollback completo con colture incompatibili. La prova transazionale si è chiusa con rollback e l’istanza locale è stata arrestata. Alla prova locale è seguita l’applicazione su Supabase riportata sotto.

**Applicazione su Supabase, 9 dicembre 2026.** Nel progetto OrtoMio Pro sono state applicate e registrate le migrazioni `20261209231500`, `20261209232000` e `20261209233000` in un’unica transazione, dopo una prova con rollback sullo schema remoto. La prima aggiunge la tabella delle programmazioni irrigue quando manca. Le altre proteggono gli orti archiviati anche in installazioni in cui la colonna di archiviazione non è ancora presente. Dopo il commit sono stati verificati i tre identificativi nella cronologia, RLS sulle tre tabelle, data obbligatoria e permesso RPC riservato agli utenti autenticati. Al momento del controllo le nuove tabelle delle programmazioni e delle aree erano vuote. Il dispiegamento del codice del Quaderno e il trasferimento dalle postazioni di origine sono passaggi distinti.

### 3. Magazzini

| Voce | Stato e percorso |
| --- | --- |
| Magazzino agrofarmaci | Registrabile. Carichi e scarichi manuali datati, giacenze, revoche e scadenze, consumi per anno o unità. [Carico](../../../components/quaderno/StockReceipt.tsx) · [Scarico e movimenti](../../../components/quaderno/StockMovements.tsx) |
| Magazzino fertilizzanti | Registrabile. Inventario esistente, carichi, scarichi e giacenze. La scheda 02 conserva il collegamento al consumo per fertilizzazione. [Fertilizzanti](../../../components/quaderno/FertilizerStock.tsx) |
| Magazzino corroboranti | Registrabile. Lotti e movimenti datati per categoria. L'intervento in campo resta da integrare nella scheda 03. |
| Magazzino sostanze di base | Registrabile. Lotti e movimenti datati per categoria. La distribuzione in campo resta da integrare nella scheda 04. |
| Magazzino sementi | Registrabile. Carichi e scarichi nell'archivio bustine, scarico collegabile a una semina esistente, giacenze. [Sementi](../../../components/quaderno/SeedStock.tsx) |
| Magazzino trappole | Registrabile. Lotti e movimenti datati, selezione del lotto durante l'installazione in Monitoraggi. |
| Magazzino ausiliari | Registrabile. Carichi, scarichi e lotti per categoria. Resta aperto il lancio registrato dalla scheda 09. |
| Magazzino piantine | Registrabile. Lotti del vivaio, carichi, scarichi e saldo. Lo scarico può essere associato a un trapianto esistente. [Piantine](../../../components/quaderno/SeedlingStock.tsx) |
| Magazzino derrate | Parziale. Apre il modulo Raccolte. Manca qui un registro di carico, scarico e giacenze dei lotti di derrate. |
| Settori di stoccaggio | Consultazione. Prospetto delle giacenze raggruppate per settore. Manca un'anagrafica di settori modificabile da questa voce. |
| Etichette e SDS | Parziale. Apre il fascicolo generico, che consente di archiviare documenti. Ricerca e associazione specialistiche per prodotto da verificare. |
| Stampa situazione magazzino | Consultazione e stampa dei saldi correnti di otto categorie. Il prospetto segnala i dati solo browser e le bustine da contare. |

Riferimenti per verificare categorie, filtri e provenienza dei saldi. [Navigazione magazzini](../../../components/quaderno/NotebookStock.tsx) · [Corroboranti, sostanze di base, trappole e ausiliari](../../../components/quaderno/MaterialStock.tsx) · [Prospetto e stampa](../../../components/quaderno/StockStatement.tsx)

### 4. Monitoraggi

| Voce | Stato e percorso |
| --- | --- |
| Gestione soglie di intervento | Registrabile su Supabase. Area omogenea, unità produttive e soglia con giorno di decorrenza. |
| Trappole e rilievi visivi | Registrabile su Supabase. Installazione, catture o osservazioni visive, sostituzione erogatore, rimozione e conferma con relativa data. |
| Ispezione in campo | Registrabile su Supabase. Giornata della visita, unità, operatori, attrezzature, osservazioni ed esito. Può riprendere uno scouting in agenda. |

Il registro condiviso è separato per orto e accessibile dal relativo account. All’apertura in modalità modificabile vengono trasferite le registrazioni locali con identificativi ancora assenti. La soglia associata al rilievo rimane quella registrata alla data del rilievo. La data pianificata e la data del rilievo effettivo hanno significati distinti. [Moduli ed elenchi](../../../components/quaderno/NotebookMonitoring.tsx) · [Azioni datate](../../../components/quaderno/MonitoringOperations.tsx) · [Persistenza](../../../components/quaderno/useNotebookMonitoring.ts)

### 5. Operazioni

| N. | Voce | Stato dal menu Operazioni |
| --- | --- | --- |
| 01 | Trattamenti fitosanitari | Parziale. Registrabile tramite planner, con data e unità produttive. Completamento multiprodotto e prove sul database aperti. |
| 02 | Fertilizzazioni | Registrabile in locale. Nove gruppi di dati, più prodotti e unità, scarichi e dettaglio riapribile. Collaudo su database pendente. |
| 03 | Trattamenti corroboranti | Mancante. Voce raggiungibile, modulo di registrazione da integrare. |
| 04 | Distribuzione sostanze di base | Mancante. Elenco di riferimento documentato, modulo da integrare. |
| 05 | Confusione sessuale / Disorientamento | Mancante. Modulo da integrare. |
| 06 | Concia sementi | Mancante. Modulo dedicato da integrare. |
| 07 | Disinfestazione magazzini derrate | Mancante. Modulo da integrare. |
| 08 | Trattamenti su Derrata | Mancante. Modulo da integrare. |
| 09 | Lancio ausiliari | Mancante. Modulo da collegare agli ausiliari in magazzino. |
| 10 | Semine | Consultazione delle registrazioni e accesso allo scarico sementi. Inserimento dalla voce da completare. |
| 11 | Trapianti | Consultazione delle registrazioni e accesso allo scarico piantine. Inserimento dalla voce da completare. |
| 12 | Sovesci / consociazioni / trasemine | Mancante. Modulo da integrare. |
| 13 | Irrigazioni | Consultazione degli interventi registrati. Inserimento dalla voce da completare. |
| 14 | Altre operazioni colturali | Consultazione delle lavorazioni. Inserimento dalla voce da completare. |
| 15 | Raccolte | Consultazione delle raccolte. Inserimento dalla voce da completare. |
| 16 | Smaltimento rifiuti | Mancante. Modulo da integrare. |
| 17 | Calcola botte | Mancante. Prevedere salvataggio e rilettura di data, parametri, unità e risultato. |

Per ciascuna voce verificare il ramo di creazione, l'elenco per tipo e la riapertura dallo storico. Per la scheda 02 i nove gruppi sono data, unità produttive, fertilizzanti, volume d'acqua impiegato, totale acqua utilizzata, modalità di applicazione, attrezzature, operatori e nota. [Pagina Quaderno](../../../app/app/quaderno/page.tsx) · [Menu delle 17 voci](../../../services/workspaceNavigation.ts) · [Piano operativo](2026-12-09-quaderno-operazioni.md) · [Scheda 01](2026-12-09-quaderno-operazioni-01-trattamenti.md) · [Scheda 02](2026-12-09-quaderno-operazioni-02-fertilizzazioni.md)

### 6. Rintracciabilità

**Partite in uscita registrabili su Supabase.** Le produzioni aziendali mostrano raccolta, quantità caricata e residua. La partita in uscita conserva raccolte di origine, destinazione, quantità, colli e DDT progressivo per orto e anno. Il salvataggio e la rilettura sono stati provati da due sessioni locali. La scheda degli ingressi resta da integrare. [Percorsi](../../../components/quaderno/NotebookReports.tsx) · [Partite](../../../components/quaderno/ProductionDispatches.tsx)

### 7. Controlli

**Consultazione** di segnalazioni e promemoria, confronto tra intervalli di carenza e raccolte, registrazioni da verificare e prospetto dei dati per il CAA. **Registrabile** per documenti e versioni della pratica nel fascicolo. L'importazione è disponibile quando lo schema la supporta e l'orto è attivo. **Parziale** rispetto al PDF fornito *Elenco Controlli QdC*, che elenca fra l'altro controlli su etichette, certificati, disciplinari di produzione integrata e PAC. La copertura di ciascun controllo richiede una mappatura con regola, dati disponibili e caso di prova. [Vista controlli](../../../app/app/quaderno/page.tsx) · [Fascicolo](../../../components/quaderno/NotebookDossier.tsx) · [Importazione](../../../components/quaderno/NotebookImport.tsx)

### 8. Stampe

**PDF del Quaderno e Registro fitosanitario** tramite Export su dati server per orto e periodo. **Misura 10.1.1 Basilicata** riusa il PDF del Quaderno con sezioni per anagrafica, superfici, cicli, operazioni integrative, magazzini e macchine. I movimenti si riferiscono al periodo e i saldi sono consultati alla stampa. Il PDF è un prospetto OrtoMio basato sull’avviso regionale. Il download è stato verificato con dati sintetici e controllo delle sezioni. Il registro dei movimenti manuali di agrofarmaci è attivo sul Supabase collegato. Un carico sintetico è stato verificato nella sezione dei movimenti del PDF. Le giacenze alla data di stampa sono indicate a parte. Sono disponibili anche il prospetto del magazzino e i collegamenti telefonici al 112 e al Centro Antiveleni Niguarda. **SRA01 Basilicata** è disponibile come prospetto distinto con riferimenti del bando 2026, evidenze SQNPI del fascicolo e sezioni dedicate a suolo e irrigazione. Il PDF locale è stato verificato per intestazione, riferimenti, sezioni e movimento di prova. Le stampe Misura 214, CSR, SQNPI, Condizionalità e i tre moduli operativi restano da verificare. [Percorsi Stampe](../../../components/quaderno/NotebookReports.tsx) · [Fonti del prospetto Misura 10](../../../services/basilicataMeasure10.server.ts)

### 9. Elaborazioni

**Consultazione di aggregati.** Conteggio operazioni e colture per appezzamento, impieghi di agrofarmaci per anno e per unità produttiva. Per un trattamento su più unità senza ripartizione delle dosi, il prospetto evidenzia il consumo non attribuibile alla singola unità. [Percorsi Elaborazioni](../../../components/quaderno/NotebookReports.tsx) · [Calcolo degli impieghi](../../../services/notebookStock.ts)

## Piano di verifica e passaggio alla voce successiva

1. **Struttura.** Confrontare le nove voci e il loro ordine con il riferimento, aprirle dal Quaderno desktop e mobile, verificare orto, campagna e appezzamento. Per ogni collegamento indicare quando il risultato usa tutti gli appezzamenti o i soli saldi correnti. Verificare anche la riapertura dei vecchi link e l'orto archiviato.
2. **Scheda attiva.** Dopo la verifica delle nove macrovoci, usare questo inventario per completare le sottovoci una alla volta, partendo dalle sette di Azienda riportate nel riferimento. Nel sotto-piano Operazioni, Fertilizzazioni è registrabile e verificata in locale; Trattamenti fitosanitari rimane parziale. Per ogni altra lacuna aprire una sola scheda di lavoro quando arriva il suo turno. Allegare il riferimento specifico e individuare l'archivio riusabile prima di fissare campi e unità.
3. **Prova locale.** Per una registrazione scegliere una data effettiva, salvare, ricaricare e confrontare lo stesso record. Per una modifica riaprire la stessa scheda e controllare il valore aggiornato. Per un prospetto confrontare filtri e valori con i dati sorgente. Per i consumi provare anche annullamento, secondo invio e saldo residuo.
4. **Revisione e chiusura.** Registrare nel verbale della voce le prove eseguite, i rilievi corretti e ciò che è ancora aperto. Passare alla voce seguente solo dopo la chiusura concordata. I file di migrazione eventualmente necessari sono preparati e rivisti in locale. Le prove su schema aggiornato restano assegnate al collaudo finale dell'intero Quaderno.

**Verifica della struttura in locale.** I test di navigazione controllano ordine, macrovoce padre, vecchi indirizzi e contesto. In Chrome con dati simulati sono stati verificati i nove ingressi, il selettore mobile, le sette voci Azienda e le destinazioni dei nuovi pannelli. La compilazione di produzione della pagina Quaderno è riuscita.

## Verifica della struttura · 9 dicembre 2026

Nel sorgente attuale la selezione mobile e i collegamenti desktop derivano dallo stesso elenco di nove sezioni. La chiave storica `Magazzino` e l'alias `Magazzini` portano alla stessa sezione. La verifica automatica su `notebookMacroSections.test.ts` e `workspaceNavigation.test.ts` ha superato 6 test su 6, inclusi il mantenimento dei parametri nell'URL e le destinazioni distinte delle 17 operazioni. Verificate le destinazioni dei 38 collegamenti del presente piano. Queste prove riguardano il percorso di navigazione e l'inventario. I singoli salvataggi, le stampe e il collaudo database hanno verifiche proprie.
