# Irrigazione: impianti, zone e registrazioni

Usa questa sezione per descrivere l’impianto e registrare l’acqua erogata. Un fabbisogno calcolato, una programmazione e un volume misurato rappresentano informazioni diverse.

## Dove andare e cosa preparare

Apri **Irrigazione** e controlla **Seleziona Giardino**. Le schede principali sono **Dashboard**, **Zone** e **Sistemi**. Prepara nomi delle zone, area servita e caratteristiche reali dell’impianto.

Il modulo è beta. Per scritture e dati condivisi serve una connessione all’archivio; per comandare dispositivi servono anche integrazione e conferme reali.

## Configurare zone e sistemi

1. Apri **Zone** e verifica quali settori irrigui sono già presenti.
2. Crea o modifica una zona usando i comandi mostrati. Associa il terreno e le porzioni effettivamente servite.
3. Apri **Sistemi**, scegli la **Zona Irrigua** e premi **Nuovo Sistema** o **Crea Primo Sistema**.
4. Segui la procedura con metodo, portate e componenti reali. Non copiare valori di esempio se non corrispondono all’impianto.
5. Salva e riapri il sistema. Verifica che compaia sotto la zona giusta.

Una zona terreno non diventa automaticamente una zona irrigua. Se mancano filari o letti nel modulo di registrazione, controlla i collegamenti della zona prima di inserire dati.

## Registrare un’irrigazione

1. Apri **Registra Irrigazione** dal percorso operativo o dal task da eseguire.
2. Leggi il riepilogo del task e le evidenze richieste, quando presenti.
3. Seleziona **Zona Irrigua**. Se la zona usa letti e filari, seleziona anche **Letto servito** e i **Filari** effettivi.
4. Inserisci **Data** e **Ora** del lavoro.
5. Compila **Litri per filare** e controlla il totale mostrato. Non inserire il totale dell’intero terreno in un campo per singolo filare.
6. Leggi la **Durata stimata**: è un calcolo legato alla configurazione, non una misura automatica della durata reale.
7. Compila volume misurato, umidità prima/dopo, meteo, esito e note solo quando possiedi quelle informazioni.
8. Salva una volta e verifica il registro e il task di origine.

## Come leggere le quantità

Esempio di compilazione: con due filari selezionati e 10 litri per filare, il totale rappresentato è 20 litri. È un esempio aritmetico, non una raccomandazione irrigua. Un volume pianificato non va presentato come misurato senza una rilevazione.

## Quando intervenire

Prima del lavoro controlla umidità, situazione sul posto, previsione meteo e attendibilità dei dati disponibili. Dopo il lavoro registra ciò che è avvenuto. Dopo una modifica dell’impianto aggiorna portate e collegamenti prima di usare nuove stime.

Se un dato manca, non dedurre automaticamente che non serva acqua o che serva irrigare. La decisione dipende dalla coltura e dalla verifica del responsabile.

## Se usi valvole o automazioni

Il comando segue il percorso dello [Smart Hub](./14-smart-hub.md). “Inviato” o “in attesa” non significa acqua erogata. Controlla conferma, telemetria e stato sul posto; non ripetere comandi senza avere chiarito l’esito del precedente.

## Errori e limiti

Se compare **Config mancante**, completa la configurazione del filare. Se il salvataggio fallisce, cerca la registrazione prima di riprovare. Le automazioni non presidiate e le analisi avanzate non devono essere considerate validate dal solo fatto che la pagina sia visibile.

## Quanto irrigare per filare

Seleziona il terreno e il filare. Anche senza sensori puoi usare il fabbisogno odierno della zona o il bilancio di ieri. Per quest’ultimo il sistema moltiplica ET₀ per il coefficiente colturale Kc e sottrae la pioggia. Considera tutta la pioggia efficace. Verifica Kc, superficie ed efficienza prima di partire. Se il meteo manca o il terreno ha già riserve, indica i millimetri residui. Questo valore sostituisce il bilancio e deve già considerare l’acqua distribuita.

Un millimetro su un metro quadrato equivale a un litro. La stima tiene conto delle perdite e delle irrigazioni completate sul filare dopo il calcolo di zona oppure ieri e oggi per il bilancio meteo. Controlla a parte eventuali interventi registrati solo a livello del terreno.

Per ottenere i minuti servono la portata del filare, i dati dei gocciolatori, una zona dedicata con portata nota oppure diametro interno e velocità media. Verifica la stima con una misura sul campo. La media per pianta usa il numero di piante o la distanza sulla fila e non misura l’assorbimento delle radici.

Premi **Avvia timer** quando apri l’acqua. Il timer non aziona l’impianto. Alla scadenza, oppure riaprendo l’app, conferma i minuti effettivi o rispondi **No, non ho irrigato**. Solo la conferma positiva registra l’acqua. A 40 L/h, 24 minuti equivalgono a 16 L. Per 20 piante la media è 0,8 L. Le quote individuali richiedono un censimento coerente.

## Riutilizzare i dati fra due colture

Per il bilancio da meteo puoi correggere la percentuale di pioggia efficace e inserire una riserva in millimetri disponibile prima del periodo. Lascia vuota la riserva se è ignota. Una lettura successiva alle irrigazioni considerate richiede un calcolo residuo manuale per evitare una doppia sottrazione.

L’acqua distribuita prima dell’impianto può avere effetto sul terreno. Non è attribuita alle nuove piante. I litri di una zona esclusiva possono contribuire al turno del filare. Se nel periodo risultano irrigazioni territoriali senza ripartizione verificabile, controlla il perimetro e indica i millimetri residui prima di avviare il timer.

## Irrigazione · verifica dei dati

Verifica separatamente i litri pianificati e quelli confermati. Per esempio, con 120 L previsti e 108 L confermati il consuntivo è 108 L. Per stabilire se il volume sia stato misurato controlla anche la fonte del dato.

## Verifica operativa · dicembre 2026

Dopo la conferma manuale confronta i litri effettivi con quelli previsti. Se una seconda scheda segnala un duplicato, riapri il piano e verifica la singola esecuzione. La registrazione manuale non misura il flusso della valvola.

## Verifica dei risultati

Sugli schermi stretti cerca Aggiorna sotto il titolo della dashboard. Confronta i litri confermati con quelli previsti e verifica la lettura del sensore separatamente.
