# Mappe di prescrizione: preparare e controllare una mappa

Una mappa di prescrizione descrive un piano differenziato per aree. Il file prodotto è una proposta da verificare; non prova che una macchina abbia applicato il lavoro.

## Dove andare e cosa preparare

Apri **Prescription Maps** e verifica il terreno. Servono dati spaziali attendibili e una decisione agronomica validata su tipo di lavoro, dose e unità. Il modulo è beta.

## Creare la mappa

1. Premi **Crea Nuova Mappa** o **Crea Prima Mappa**.
2. Compila **Nome Mappa** con un nome che includa terreno e scopo.
3. Scegli **Tipo Mappa**: fertilizzazione, semina, irrigazione, trattamento o raccolta, secondo l’uso previsto.
4. Inserisci una descrizione e controlla **Dose Base**, **Unità** e **Variazione Max (%)**.
5. Sostituisci i valori precompilati con quelli concordati per il caso. Non sono raccomandazioni da applicare automaticamente.
6. Conferma la generazione e controlla l’esito, le zone e le fonti disponibili.
7. Riapri la mappa salvata prima di usarla o esportarla.

## Controllare l’anteprima

1. Nella scheda della mappa premi **Anteprima**.
2. Verifica nome, terreno e revisione nel titolo.
3. Osserva le geometrie: il Nord è in alto e i colori distinguono le zone.
4. Seleziona il nome di una zona nella tabella per evidenziarla.
5. Confronta area, dose, unità e prodotto con il piano approvato.
6. Premi **Chiudi** per tornare all’elenco.

## Revisioni, esportazione ed esecuzione

Una **Nuova revisione** serve a distinguere un piano modificato da quello precedente. Controlla quale versione stai aprendo. Nel comando **Esporta** verifica formato, geometria, coordinate e unità con chi dovrà usare il file.

Prima di caricare una mappa su una macchina, il responsabile deve verificarne compatibilità e correttezza in un ambiente di prova appropriato. Il download non è una conferma di esecuzione. Registra separatamente l’applicazione e le misure effettive nei percorsi disponibili.

## Quando intervenire

Rivedi la mappa se cambiano geometria, coltura, prodotto, dati o dose concordata. Non riutilizzare automaticamente una mappa precedente perché ha lo stesso nome del campo.

## Controlli prima dell’uso

Se una zona ha coordinate non valide, l’anteprima la segnala. Correggi la geometria prima dell’esportazione. Il responsabile verifica dose, fonti, qualità dei dati e compatibilità con il mezzo previsto.

## Prescription Maps · verifica dei dati

Prima di usare una mappa esportata riaprila e confronta confini, superficie e unità della dose con la revisione scelta. Verifica separatamente le quantità effettivamente distribuite.

## Verifica operativa · dicembre 2026

Prima di utilizzare un file confronta le superfici delle zone e la somma delle dosi moltiplicate per gli ettari. La verifica con una scena satellitare di riferimento è ancora aperta.

Apri **Anteprima** per confrontare area e quantità. Con unità omogenee per ettaro o metro quadrato il totale somma la dose di ciascuna zona moltiplicata per la sua superficie. Le nuove mappe e revisioni controllano i poligoni e segnalano sovrapposizioni. Geometrie adiacenti possono condividere il bordo. Dopo **Nuova revisione** verifica numero di versione e superfici. Il GeoJSON include quantità per zona e totale, se calcolabili. Le mappe storiche conservano i dati originali.

## Verifica dei risultati

Su schermi stretti i comandi della mappa possono proseguire sulla riga successiva. Se manca una misura di efficacia, la zona resta fuori dalla classifica. Senza zone valutate la media non genera avvisi di bassa efficacia.

Per acquisire nuove osservazioni Sentinel-2 segui la [procedura di attivazione NDVI](./05-ndvi-satellite.md). Le mappe già salvate restano consultabili senza aprire un account personale.
