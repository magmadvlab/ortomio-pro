# Riuso tra colture e campagne · verifica locale su 9d3f8582

> Diagnosi storica. Per gli esiti successivi alle correzioni consultare il [verbale di collaudo](2026-12-12-riuso-stagioni-collaudo.md). Lo script diagnostico ora verifica le protezioni introdotte.

Eseguire da root con node_modules/.bin/tsx scripts/audit-season-reuse.mjs. Funzioni applicative reali, archivio simulato, nessuna scrittura sul database. Il comando verifica le separazioni di base e stampa anche i comportamenti problematici. Un codice di uscita zero non certifica l’assenza di difetti.

## Campo e rotazione

Con inizio campagna 1 novembre, buildEntries e campaignView separano tre operazioni del 30 ottobre e due raccolte del 2 novembre. harvestWarnings in services/campaignNotebookService.ts usa anche i trattamenti della campagna precedente. Segnala 3 giorni su 7 per lo stesso filare A, nessun avviso su B. Il caso passa da pomodoro a lattuga. L’avviso è territoriale e non dimostra l’esposizione della nuova coltura. Il confronto richiede che entrambe le campagne siano state caricate.

fieldRowCropHistoryService registra la semina nel percorso di trapianto. Comprende metodo irriguo, tipo di fertilizzazione e conteggio trattamenti, ma non è emerso un richiamo operativo a updateCropPerformance che li aggiorni dai tre registri. gardenMemoryService prevede risultati ed efficacia dei trattamenti, senza un collegamento automatico verificato con i registri.

## Filare

RowWaterAdvice sottrae i litri del filare di ieri e oggi oppure quelli successivi al calcolo di zona. Non confronta campagne omologhe. RowFertilizerAdvice usa fase, terreno e catalogo senza calcolare il residuo della coltura uscente. Le quantità distribuite non equivalgono alle disponibilità residue.

In FieldRowPredictiveService il test isolato di analyzeHealthStatus su impianto di ieri, senza meteo o modello malattie, passa da 65 a 100 aggiungendo acqua di tre giorni fa e concime di dodici giorni fa. Entrambi gli avvisi spariscono benché gli interventi precedano il nuovo impianto. Aggiungere un trattamento lascia invariato il punteggio. Il test copre il sottocalcolo, non tutte le predizioni.

## Pianta

getPlantOperationStats restituisce 4 interventi complessivi, uno nella campagna nuova e zero per una nuova identità senza operazioni. PlantDetailModal, TreeManager e VineManager leggono lo storico per ID e terreno. Non è stato provato un confronto automatico per fase tra annate della stessa pianta.

Criticità prioritaria riprodotta con PlantRowSyncService. In prima ripartizione tardiva, senza destinatari espliciti, il servizio propone la pianta attiva del 2 novembre per acqua, concime e trattamento del 30 ottobre. La prova intercetta savePlantShares. Non prova corruzione persistita. La funzione SQL save_plant_shares protegge i destinatari già salvati quando cambiano, ma il controllo sui destinatari precedenti non copre la prima attribuzione.

## Ordine di correzione proposto

1. Verificare appartenenza storica a filare e ciclo alla data dell’intervento anche sul server. In caso ambiguo conservare l’originale e sospendere le quote. Testare sostituzione, espianto, spostamento e pianta perenne a cavallo di campagna.
2. Separare memoria del suolo e interventi ricevuti dalla coltura. Conservare gli avvisi territoriali specificandone il motivo. Verificare i consigli con e senza apporti antecedenti all’impianto.
3. Confrontare campagne per fase, superficie e identità stabile. Distinguere misure e stime. Evitare di sommare le quote all’operazione madre. Verificare con due aziende su database isolato e nell’interfaccia prima di considerare chiuse le correzioni.
