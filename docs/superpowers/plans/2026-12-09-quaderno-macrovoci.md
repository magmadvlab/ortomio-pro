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
| Contoterzisti | Modificabile. Il registro seleziona i fornitori di servizi e permette di salvarne la scheda. |
| Macchine e attrezzi | Modificabile. Tipologia, matricola o targa e taratura. [Risorse aziendali](../../../components/quaderno/FarmResources.tsx) |
| Fornitori | Modificabile. Anagrafica, tipo di fornitura e approvazione nel registro fornitori. |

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
| Gestione soglie di intervento | Registrabile localmente. Area omogenea, unità produttive e soglia con giorno di decorrenza. |
| Trappole e rilievi visivi | Registrabile localmente. Installazione, catture o osservazioni visive, sostituzione erogatore, rimozione e conferma con relativa data. |
| Ispezione in campo | Registrabile localmente. Giornata della visita, unità, operatori, attrezzature, osservazioni ed esito. Può riprendere uno scouting in agenda. |

Il salvataggio locale va verificato nello stesso browser, account e orto. La data pianificata e la data del rilievo effettivo hanno significati distinti. [Moduli ed elenchi](../../../components/quaderno/NotebookMonitoring.tsx) · [Azioni datate](../../../components/quaderno/MonitoringOperations.tsx) · [Persistenza](../../../components/quaderno/useNotebookMonitoring.ts)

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

**Consultazione, copertura parziale.** Si parte dalle semine per ritrovare gli scarichi di sementi, dai trapianti per i lotti del vivaio, dai trattamenti per i prodotti e le unità dichiarate, dalle raccolte per data e coltura. Il collegamento alle giacenze apre il magazzino corrente. La continuità fra input, raccolta, lotto di derrata e sua destinazione resta da dimostrare. Questi sono percorsi di OrtoMio. [Percorsi disponibili](../../../components/quaderno/NotebookReports.tsx) · [Proiezione degli eventi](../../../services/campaignNotebookService.ts)

### 7. Controlli

**Consultazione** di segnalazioni e promemoria, confronto tra intervalli di carenza e raccolte, registrazioni da verificare e prospetto dei dati per il CAA. **Registrabile** per documenti e versioni della pratica nel fascicolo. L'importazione è disponibile quando lo schema la supporta e l'orto è attivo. **Parziale** rispetto al PDF fornito *Elenco Controlli QdC*, che elenca fra l'altro controlli su etichette, certificati, disciplinari di produzione integrata e PAC. La copertura di ciascun controllo richiede una mappatura con regola, dati disponibili e caso di prova. [Vista controlli](../../../app/app/quaderno/page.tsx) · [Fascicolo](../../../components/quaderno/NotebookDossier.tsx) · [Importazione](../../../components/quaderno/NotebookImport.tsx)

### 8. Stampe

**Consultazione e produzione di file.** Stampa del Quaderno e del registro fitosanitario tramite Export su dati server, con orto e periodo. I file possono comprendere più appezzamenti anche partendo da una vista filtrata. Stampa della situazione corrente di magazzino tramite il prospetto locale per gli orti attivi. In modalità base l'interfaccia segnala il requisito di aggiornamento per gli export del registro. [Percorsi Stampe](../../../components/quaderno/NotebookReports.tsx) · [Selezione dataset e periodo](../../../app/app/export/page.tsx) · [Prospetto](../../../components/quaderno/StockStatement.tsx)

### 9. Elaborazioni

**Consultazione di aggregati.** Conteggio operazioni e colture per appezzamento, impieghi di agrofarmaci per anno e per unità produttiva. Per un trattamento su più unità senza ripartizione delle dosi, il prospetto evidenzia il consumo non attribuibile alla singola unità. [Percorsi Elaborazioni](../../../components/quaderno/NotebookReports.tsx) · [Calcolo degli impieghi](../../../services/notebookStock.ts)

## Piano di verifica e passaggio alla voce successiva

1. **Struttura.** Confrontare le nove voci e il loro ordine con il riferimento, aprirle dal Quaderno desktop e mobile, verificare orto, campagna e appezzamento. Per ogni collegamento indicare quando il risultato usa tutti gli appezzamenti o i soli saldi correnti. Verificare anche la riapertura dei vecchi link e l'orto archiviato.
2. **Scheda attiva.** Dopo la verifica delle nove macrovoci, usare questo inventario per completare le sottovoci una alla volta, partendo dalle sette di Azienda riportate nel riferimento. Nel sotto-piano Operazioni, Fertilizzazioni è registrabile e verificata in locale; Trattamenti fitosanitari rimane parziale. Per ogni altra lacuna aprire una sola scheda di lavoro quando arriva il suo turno. Allegare il riferimento specifico e individuare l'archivio riusabile prima di fissare campi e unità.
3. **Prova locale.** Per una registrazione scegliere una data effettiva, salvare, ricaricare e confrontare lo stesso record. Per una modifica riaprire la stessa scheda e controllare il valore aggiornato. Per un prospetto confrontare filtri e valori con i dati sorgente. Per i consumi provare anche annullamento, secondo invio e saldo residuo.
4. **Revisione e chiusura.** Registrare nel verbale della voce le prove eseguite, i rilievi corretti e ciò che è ancora aperto. Passare alla voce seguente solo dopo la chiusura concordata. I file di migrazione eventualmente necessari sono preparati e rivisti in locale. Le prove su schema aggiornato restano assegnate al collaudo finale dell'intero Quaderno.

**Verifica della struttura in locale.** I test di navigazione controllano ordine, macrovoce padre, vecchi indirizzi e contesto. In Chrome con dati simulati sono stati verificati i nove ingressi, il selettore mobile, le sette voci Azienda e le destinazioni dei nuovi pannelli. La compilazione di produzione della pagina Quaderno è riuscita.
