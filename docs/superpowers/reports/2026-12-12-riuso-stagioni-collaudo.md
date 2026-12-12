# Memoria agronomica · verbale locale del 12 dicembre 2026

[Diagnosi iniziale](2026-12-12-riuso-stagioni.md) · [Piano e criteri](../plans/2026-12-12-riuso-stagioni.md)

Ramo locale `codex/elaborazioni-irrigazioni`. Base `c10714ff`. Prove con utenti fittizi, Supabase locale, browser su loopback, nessuna pubblicazione. Le conclusioni riguardano il software provato in laboratorio. Non certificano lo stato dei dati reali, l’accuratezza agronomica in campo o l’applicazione delle migrazioni da remoto.

## Risultati per fase

| Fase | Verifica e risultato |
| --- | --- |
| P0 | Il test di caratterizzazione 2e721972 falliva per tutte e tre le ripartizioni. Copia e ripristino in tabelle temporanee di 304 operazioni individuali, 34 irrigazioni, 128 applicazioni di fertilizzanti e 63 trattamenti. Confronto finale con EXCEPT ALL su tutte le colonne, zero originali mancanti o modificati. |
| P1 | 5459cc8e controlla la data nell’app e la presenza sul server. L’impianto del 2 novembre non riceve acqua, concime o trattamento del 30 ottobre. Il punteggio isolato del filare rimane 65 con e senza apporti precedenti, prima saliva a 100. Rimosso il riuso della predizione basato solo sul codice filare. |
| P2 | Registro incrementale per piante, alberi, viti e filari. Conservate posizione e geometria nel tempo. Nei test lo spostamento da A a B mantiene A sugli interventi precedenti. Una lunghezza passata da 10 a 12 m lascia due geometrie. Le raccolte parziali restano eventi del registro, senza chiudere automaticamente la presenza. |
| P3 | Collegamento tramite viste, senza duplicare i movimenti. Al primo controllo su 296 quote con origine gestita, 160 con presenza documentata e 136 da verificare. Dopo altre prove, su una copia con 243 fonti, 192 senza quote, 37 con presenza da verificare e 14 riconciliate. Le due fotografie hanno denominatori e istanti diversi. Nessuna quota inventata. Rettifica di prova 20 → 15, scostamento rilevato, ripristino a 20 da versione conservata. |
| P4 | Il turno usa il fabbisogno netto della zona oppure il bilancio meteo. La portata corrente determina i minuti. 20 L proposti in 30 minuti, 24 minuti confermati, 16 L totali su 20 piante e 4 L residui. In presenza di un’irrigazione territoriale non attribuibile il timer automatico rimane sospeso fino alla verifica manuale. |
| P5 | Con 10 kg N registrati, disponibilità iniziale 3 kg, quota disponibile 50%, asportazioni 2 kg, perdite 1 kg, saldo 5 kg. Su richiesta del ciclo seguente di 8 kg restano 3 kg teorici. Doppio invio, un solo movimento. Prova separata sui nitrati con più passaggi e miscela, 20 kg N/ha e risultato non determinabile con analisi incompleta. |
| P6 | L’intervallo di prova scavalca l’annata sulla stessa area, esclude un’altra fila, il giorno limite e le operazioni annullate. Controllate anche le raccolte multiparcella. Schede, piano, esecuzione, costi, export e PDF dopo rettifica, quote aggiornate senza secondo scarico. Osservazioni esplicite distinte dalle esecuzioni. |
| P7 | Confronto in browser a 1240 e 390 px su terreni di tipo orto, frutteto, oliveto e vigneto. Due campagne con 16 e 8 L, export JSON, osservazione riletta, accesso estraneo respinto. Due cicli di pomodoro da 1 ha, fase BBCH 61, 30 e 20 m³, differenza 1 mm. Per la singola pianta confronto per campagna e intervallo di date. |
| P8 | Stesso riepilogo in Oggi, Centro operativo e Planner. Indicazioni deterministiche associate alle fonti. Una nota richiede conferma esplicita, non crea attività o scarichi. Disconnessione simulata al salvataggio, nessuna scrittura, nuovo tentativo riuscito. Nessuna chiamata a modelli esterni. |
| P9 | Build Next.js completata, 187 pagine generate. TypeScript senza errori. Suite di rilascio 810 superati, 0 falliti, 0 saltati. Manuale sincronizzato, 47 capitoli. Quattro migrazioni rieseguite su copia con storico e copia senza dati aziendali. Ripristino selettivo e rollback transazionale superati. |

## Percorsi e limiti

- Quaderno, timer e pianificatore scrivono nelle rispettive fonti operative. Le statistiche comparative leggono le operazioni confermate e le registrazioni del Quaderno, deduplicate per tabella, identificativo e tipo. L’importazione del piano modifica i cicli. Non genera consumi. I totali del campo non sommano le quote alle fonti.
- La presenza iniziale attesta la situazione osservata alla migrazione. Non prova date precedenti. Le date ambigue e i destinatari diversi richiedono riscontri. Le viste di riconciliazione sono di sola lettura. Una quota priva di prova non è automaticamente falsa. Gli interventi senza censimento possono restare esclusivamente sul terreno.
- I confronti automatici per fase richiedono registrazioni BBCH, due cicli compatibili conclusi e unità identificata. La scheda individuale permette il confronto per campagne e date. Non ricostruisce un BBCH individuale assente. I valori per ettaro di ciclo sono medie su tutta l’area coltivata. Il simulatore è temporaneo e richiede dati dell’operatore. Non trasforma una stima in una prescrizione.
- Le indicazioni in Planner sono regole locali consultabili. Cambiando unicamente l’irrigazione da non eseguita a eseguita nel ciclo scompare solo l’avviso idrico. Bozze, date future e annullamenti non sopprimono gli avvisi. Nessun addestramento o verifica di un modello remoto. L’esito è una nota dell’operatore riferita a un intervento già registrato. Il collegamento a foto o consulto richiede rispettivamente un ID di operazione individuale oppure un ID di attività comune e lo stesso terreno. Il test SQL verifica consulto sintetico, collegamento e scollegamento di una foto e conservazione della riga. Il campo storico linked_operation_id punta a plant_operations. Per le nuove quote di individual_plant_operations è stata aggiunta una relazione esplicita, senza riciclare il vecchio identificativo. Browser desktop e mobile hanno verificato l’associazione esplicita, il rifiuto per un altro account e la rimozione del solo collegamento senza alterare la riga della foto di prova. Nessuna foto reale o consultazione esterna. Il collegamento è disponibile per plant_photos. Gli archivi specialistici di alberi e viti restano separati.
- Il confronto offre JSON e stampa della pagina. I tracciati ufficiali rimangono separati. Test di regressione su registro, costi, statistiche, JSON, CSV e PDF per campagna 2024/25, DDT con numerazione civile, 21 prospetti PDF per l’acqua e tre PDF di schede. Nessuna modifica delle etichette Beta.

## Riproduzione

Usare unicamente una copia isolata con i prerequisiti del Quaderno e di campo–pianta, due account di test e variabili di ambiente locali. Gli script creano dati sintetici. Eseguire i quattro SQL di migrazione in ordine crescente, con prefissi 20261212140000, 20261212143000, 20261212150000 e 20261212153000. L’installazione vuota è una copia con schema preesistente e senza dati aziendali. Resta distinto il blocco della ricostruzione storica dell’intera piattaforma a 20260111000000.

- Eseguire `npm run test:release`, `npm run docs:check`, `./node_modules/.bin/tsc --noEmit --incremental false` e `npm run build`.
- Eseguire con tsx `scripts/audit-season-reuse.mjs` e `scripts/test-field-to-plant-local.mjs`. Su PostgreSQL isolato eseguire con arresto al primo errore `__tests__/precision-hub/seasonPresence.sql` e `__tests__/precision-hub/fieldToPlant.sql`. Entrambi chiudono con rollback.
- Con applicazione su 127.0.0.1 porta 54830 e Supabase locale porta 54541, eseguire con Node gli script test-season-local, test-row-advice, test-plant-balance-browser, test-farm-overview, test-notebook-campaign, test-notebook-nitrates, test-notebook-print-water e test-notebook-treatment-sheets nella cartella scripts, estensione mjs. Eseguire test-farm-access.mjs con tsx. I test retrodatati preparano esplicitamente le presenze dei soli soggetti fittizi.
- Errori emersi e risolti durante le prove includono dati di test senza presenza documentata, campi obbligatori dell’irrigazione mancanti, origine browser senza accesso a sessionStorage, selettori ambigui e dato di zona potenzialmente nullo. Le verifiche interessate sono state ripetute dopo le correzioni.

## Ripristino

1. Sospendere la produzione di nuove quote sul sistema isolato. Conservare fonti, note, registro delle presenze e versioni. Identificare il lotto per azienda, sorgente, ID, revisione e ora.
2. Tornare al client precedente nella copia di laboratorio mantenendo le protezioni SQL. Le viste non hanno scritto nuove associazioni negli originali. Se si deve ripristinare una quota, confrontare con la versione precedente in season_share_versions e intervenire solo sull’ID verificato, in transazione. Non riassegnare destinatari.
3. Controllare integrità con season_coverage, confrontare quantità e unità, conteggi e righe originali. In caso di discordanza annullare la transazione. Per la prova completa ripristinare il dump in un database separato e rieseguire i controlli, senza sovrascrivere l’originale. Le prove sono state eseguite su season_sandbox e nelle transazioni dei test.


## Traccia delle modifiche

- 2e721972 e 5459cc8e per la riproduzione e i controlli temporali.
- 28267f48 e 60f4522b per Confronto, disponibilità, osservazioni e geometrie.
- 59a0edce e d9550121 per gli avvisi multiparcella, la verifica dei turni condivisi e il ripristino selettivo.
- a30f05f4 per le foto collegate alla quota e le prove dei consulti.
