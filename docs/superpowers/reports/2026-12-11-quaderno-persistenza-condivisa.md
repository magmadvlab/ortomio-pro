# Verbale di collaudo del Quaderno 2027

## Quaderno 2027 · collaudo locale del 12 dicembre 2026

[PR #191](https://github.com/magmadvlab/ortomio-pro/pull/191) in bozza. Base e225bb31, 28 commit funzionali fino a cdf66be0. Nessun accesso al database di produzione, merge o deploy in produzione.

- Applicate 21/21 migrazioni da 20261211140000 a 20261212003500. Ripristinato un dump sintetico precedente alle modifiche in un nuovo database Supabase locale, poi eseguito ogni file in ordine con psql -1 -v ON_ERROR_STOP=1 -f. Il primo tentativo senza transazione si era fermato su LOCK TABLE. La prova valida è ripartita da un nuovo ripristino.
- Superati 10 test SQL notebook sullo schema completo e notebookProductionReceipts.sql a parte su database vuoto. Il runner scripts/test-notebook-registers.py usa prerequisiti minimi fino alla migrazione 20261211230000. Superati farmRegistry, 8 test SQL dei registri, concorrenza sulle superfici e confronto dei registri dopo ripristino.
- Build riuscita. npm run test:release ha superato 785 test, zero falliti e zero saltati. Lint con 0 errori e 635 avvisi. Manuale sincronizzato, 47 capitoli.
- Superati 19 script funzionali locali. Verificati 22 valori dopo modifiche da due schede, stampe SQNPI, isolamento aziendale, recupero, documenti e landing. Ripetuto il test documentale con Storage locale attivo dopo il primo errore di archiviazione.
- Irrigazione di 6 m³ presente una sola volta nei due PDF regionali. Doppio import con 2 cicli e 1 importazione, ID invariati. Raccolta di 12 kg, DDT da 5 kg, residuo di 7 kg al nuovo accesso anche dopo una seconda richiesta identica.

Il collaudo riguarda la PR. Non comprende la ricostruzione storica da zero della piattaforma, bloccata dal prerequisito individual_plants, né i due script storici Q1–Q8 su istanze separate alle porte 58261 e 58361.

### Ripristino

Prima del merge basta mantenere la PR fuori da main. In caso di futura regressione sospendere le scritture, conservare copia di database e oggetti Storage, provare il client precedente in isolamento e controllare compatibilità, saldi, identificativi dei cicli, DDT e permessi. Conservare colonne, registrazioni e storico. Se serve correggere lo schema, provare una migrazione correttiva sulla copia e riconciliare le scritture successive al backup prima di riaprire il servizio.

## Storico delle verifiche precedenti

Base di intervento `1c084d58344a1429eed05ff0e89a8123dbbc2ebe`. Worktree dedicato su NETAC. La PR #184 è stata integrata il 9 dicembre. Le verifiche descritte nei documenti precedenti sono storico.

## Verifica per la rimozione del badge Beta · 11 dicembre 2026

Base verificata `26999eb5` (merge #188). Le 66 versioni SQL di dicembre presenti nel repository risultano nel registro migrazioni di produzione, fino a `20261211130000`. Il confronto in sola lettura tra il catalogo remoto e PostgreSQL 17 isolato ha restituito zero differenze su 66 relazioni, 7 definizioni di vista, 832 colonne, 418 vincoli, 185 indici, 49 trigger, 82 policy, 83 funzioni e 198 combinazioni di relazione e ruolo per i permessi di tabella. Sono state confrontate anche le opzioni RLS e i privilegi di esecuzione delle funzioni. La riconciliazione generale del registro storico resta tracciata nella PR #187.

| Prova ripetuta con dati sintetici | Esito |
| --- | --- |
| Build Next.js e suite di rilascio | Build completata, 758 test superati. Dopo l’aggiunta della regressione sul badge, suite delle funzionalità rieseguita con 103 test superati. |
| PostgreSQL 17 | 16 script SQL completati con rollback. |
| PostgreSQL 18 | Migrazioni sui prerequisiti del Quaderno, permessi, recupero storico, assegnazioni concorrenti, backup e ripristino superati. |
| Browser, due aziende | Catasto, conflitti, rotazioni, aree, recupero locale, accesso ai documenti e isolamento verificati. Irrigazione presente una sola volta in PDF, CSV, JSON, ZIP e SRA01. Raccolti 12 kg, spediti 5 kg, residuo di 7 kg al nuovo accesso e un solo DDT dopo il reinvio. |
| Interfaccia e manuale | Verificata l’assenza del badge nella pagina autenticata e della dicitura Beta nelle due landing. Le copie del capitolo 47 coincidono. |

Il rilascio delle diciture richiede solo il frontend. Per ripristinarle, ripristinare il commit precedente del frontend oppure annullare il commit della modifica e ripubblicare. Il rollback non richiede operazioni sul database.

## Operazioni esportate e raccolte per il DDT

La correzione parte dal merge della #186 su main. La prova in Chromium registra un’irrigazione e una raccolta con dati sintetici. Verifica una sola riga per l’irrigazione nel PDF standard, in CSV, in JSON, nei tre documenti interni allo ZIP e in SRA01. Controlla appezzamento, quantità e unità e ripete le richieste da un account di un’altra azienda. Per la raccolta registra 12 kg, spedisce 5 kg, ripete la richiesta di emissione e verifica una sola riga sul DDT e 7 kg residui dopo un nuovo accesso.

La prova passa in sviluppo e su una build Next.js di staging eseguita sul Mac con una seconda istanza Supabase indipendente. Entrambi gli ambienti usano dati sintetici e traffico limitato al loopback. Il test SQL verifica anche il completamento esplicito di una raccolta storica conservando i dettagli originali e il rifiuto di una spedizione superiore alla disponibilità. Il test precedente delle uscite da harvest_logs continua a passare.

Per ripetere il collaudo eseguire `scripts/test-notebook-operation-flows.mjs` con le fixture browser isolate e l’origine d’app appropriata. Il test storico fa parte di `scripts/test-notebook-registers.py`. Al rilascio, applicare prima la migrazione 20261211130000 e poi il client compatibile. Per un rollback dopo la prima spedizione da una raccolta del Quaderno, sospendere le nuove emissioni, conservare le righe DDT e i riferimenti operation_id e ripristinare insieme client e schema su un clone verificato. Il vecchio client non presenta tutte le nuove origini.

## P0 · Inventario alla base

Le chiavi iniziano con `ortomio:qdc:`, versione `v1`, seguita dalla coppia JSON [utente, orto]. Le sottochiavi di campagna dipendono dalla chiave dei cicli. La preferenza di navigazione `ortoLastUsedGardenId` non contiene registrazioni.

| Registro e chiave | Letture, scritture e dipendenze alla base |
| --- | --- |
| cycles, :delivery-sites | `services/productionCycleRegister.ts:7`, `components/quaderno/ProductionUnitCycles.tsx:78`, `services/productionCycleStorage.ts:12`. Upsert dei cicli, sedi per nome, trigger da destinazione. Rischio di divergenza ignorata sullo stesso UUID. |
| cycles → :cadastre | `components/quaderno/NotebookCadastre.tsx:32`. CRUD locale, unione in lettura con farm_parcels, superfici da production cycles. SQL 20261211100000. |
| cycles → :cadastral-rotations | `components/quaderno/CycleReferences.tsx:29`. Lettura e sostituzione di un prospetto per campagna, appezzamento e criterio. Alla base il raggruppamento usa farm_parcels. SQL 20261211101000. |
| cycles → :fertilization-areas:anno, :irrigation-areas:anno | `components/quaderno/HomogeneousPlanAreas.tsx:30`. Aree fertilizzazione locali, irrigazione mista. Cicli e programmi collegati. SQL 20261209233000 e 20261211102000. |
| monitoraggi | `components/quaderno/useNotebookMonitoring.ts:51`. Import automatico per ID, append con sequenza, dipendenza dai lotti trappole. SQL 20261209235000. |
| materiali | `components/quaderno/useNotebookMaterials.ts:20`. Lotti e uscite, RPC di carico/scarico. Flag NEXT_PUBLIC_NOTEBOOK_MATERIAL_STORAGE. SQL 20261209130000. |
| sementi, piantine | `components/quaderno/useSeedStock.ts:17`, `useSeedlingStock.ts:17`. Saldi seed_inventory e seedling_batches, movimenti collegati a semina o trapianto. Flag NEXT_PUBLIC_NOTEBOOK_SEED_STORAGE e SEEDLING_STORAGE. SQL 20261209150000/160000. |
| fertilizzanti | `components/quaderno/useFertilizerStock.ts:18`, `services/localFertilizationLedger.ts:29`. Operazioni, movimenti e inventario, collegamento allo scarico per applicazione. Flag NEXT_PUBLIC_NOTEBOOK_FERTILIZER_STORAGE, cloud predefinito. SQL 20261209140000/220000. |
| Controlli, stampe, storico | `app/app/quaderno/page.tsx:137`, `services/campaignNotebookService.ts:63`, `services/basilicataMeasure10.server.ts`, `components/quaderno/StockStatement.tsx`. Aggregati del Quaderno, endpoint export, filtro per orto/campagna. |
| Documenti | `components/quaderno/NotebookDossier.tsx`, SQL 20261209231000. Fascicolo con file per orto, anagrafiche azienda collegate tramite farm_parcels. |

`farm_profiles.user_id` identifica il proprietario dell’anagrafica. Il legame azienda-orto passa per `farm_parcels(farm_id,garden_id)`. La membership è in `organization_members`, i permessi in `roles.permissions`, le assegnazioni in `garden_assignments`. La policy delle assegnazioni autorizza il proprietario dell’organizzazione. Per delegare accesso al Quaderno occorre verificare anche la titolarità dell’orto, l’organizzazione del ruolo e del membro, lo stato attivo e i permessi. Vedi migrazioni 20260116040000, 20260717000000, 20261208180000 e `services/organizationService.ts:796`.

## Ambiente

PostgreSQL 18 dedicato, socket Unix in directory privata, ascolto TCP disabilitato. Dipendenze installate dal lockfile. Nessuna credenziale di esercizio richiesta. Sul commit di partenza GitHub riporta Vercel success con deploy eseguito e Supabase Preview skipped con creazione possibile all’apertura di PR.

## Rollback

1. Sospendere scritture e importazioni sul solo ambiente interessato. Annotare la revisione applicativa, l’orto, l’ultima campagna e le categorie attivate. Conservare gli archivi browser di ogni postazione.
2. Acquisire un backup consistente del database e degli oggetti privati. Conservare anche la copia ZIP aziendale, che contiene i dati strutturati e le impronte dei documenti. Gli originali PDF risiedono nel bucket privato. Verificare le impronte dei file tramite l’indice.
3. Ripristinare il backup in una nuova istanza isolata. Confrontare `notebook_register_report`, il numero di assegnazioni, le fasi delle rotazioni, i saldi per prodotto/unità e gli SHA-256 degli snapshot. Verificare le autorizzazioni di un titolare e di un lettore. Il runner SQL esercita dump e restore e confronta i prospetti sui dati sintetici.
4. Per ritirare il client, riportarlo alla versione approvata mantenendo sospese le scritture. Le tabelle, le copie originali, i ledger e le revisioni restano disponibili. Il client precedente alla condivisione scriveva in locale e richiede consultazione controllata durante il rollback.
5. Correggere con una migrazione additiva. Ripetere anteprima, rilettura e confronto dei saldi prima di riaprire le scritture. Il rollback provato in questo intervento ha interessato solo database di test.


## P1 · Primo collaudo delle deleghe

Su PostgreSQL 18, eseguiti fixture notebook_shared.sql, migrazione notebook_access.sql e test notebook_access.sql con ON_ERROR_STOP. Esito DO/ROLLBACK. Verificati titolare, delegato abilitato, sola lettura, estraneo, secondo orto, archiviazione e privilegi diretti. La navigazione ai dati delegati richiede anche il collegamento al selettore del Quaderno.

## P2–P4 · Catasto, rotazioni e fertilizzazione

Migrazioni correttive successive alle tre predisposte. Le viste con privilegi dell’invocante leggono ciascun aggregato nella stessa query. La revisione del modulo viene mantenuta fino al salvataggio. La rotazione conserva una copia delle fasi al momento della conferma. La RPC di fertilizzazione verifica cicli e piano, senza accessi al magazzino. Eseguito notebook_registers.sql con ON_ERROR_STOP su schema sintetico. Replay triplo, conflitti, FK, dati storici e cancellazione dell’orto con vincoli differiti verificati. La prima prova di cancellazione ha rilevato una FK della fixture difforme dallo schema reale. Corretta la fixture. Superati 14 test TypeScript mirati su catasto, raggruppamento, aree e classificatore.

## P5 · Recupero per postazione

Controlli → Recupera i registri di questo browser salva il contenuto originale e ne verifica SHA-256 anche sul server. L’anteprima esegue il tentativo in una sottotransazione annullata. Il trasferimento usa la copia salvata, registra l’ID canonico e confronta i dati riletti. SQL notebook_recovery.sql superato su PostgreSQL 18 con ID locale non UUID, anteprima senza scritture di dominio, tre replay, divergenza, JSON illeggibile e seconda azienda. Le aperture dei pannelli cicli e monitoraggi non avviano più importazioni implicite.

## P6 · Magazzini

La scrittura ordinaria richiede l’attivazione per orto e categoria. L’import usa le RPC transazionali esistenti, con lo storico della postazione e rilettura. Il prospetto delle giacenze usa i saldi del database. Con notebook_stock_recovery.sql su PostgreSQL 18 verificati tre replay per ciascuna categoria, rifiuto prima dell’attivazione, semina già contabilizzata con saldo 90, lotto piantine con saldo 5, carico fertilizzante di 7 kg e saldo trappole di 2 pezzi. Il collaudo usa dati sintetici.

## P7 · Consultazioni e upgrade

Il selettore del Quaderno elenca le deleghe verificate. I registri, i controlli e le stampe interrogano le viste e le RPC per orto. I PDF aziendali collegati esplicitamente al profilo sono visibili negli orti dello stesso profilo autorizzati al download. Il test notebook_company_report.sql, eseguito sullo stack Supabase locale dedicato, verifica il documento con e senza collegamento, la seconda azienda, le assegnazioni di campagna, le aree e il periodo storico.

La copia del solo schema dell’istanza locale di audit aveva una versione diversa del catasto, con colonna parcel_data. L’upgrade ne conserva la tabella e revoca la vecchia RPC di scrittura. Il recupero confronta i dati originali prima del trasferimento. Sullo stack isolato sono state applicate le due dipendenze precedenti del magazzino sementi/piantine assenti nella copia e le migrazioni del branch. I dati dei test sono sintetici. Nessuna riga aziendale è stata copiata.

## P8 · Regressione iniziale

La suite completa ha individuato un collegamento rotto del manuale Quaderno. Corretto il frammento di destinazione e sincronizzata la copia pubblica. La suite commerciale test:landing ha 13 insuccessi su 30 anche su un archivio pulito del commit di partenza. Tra le attese compare BenefitsList.tsx, assente in quel commit. Il risultato della suite commerciale resta registrato a parte.

## P8 · Correzioni emerse dal collaudo

- La suite del commit iniziale falliva 13 test della landing. Dopo il riallineamento autorizzato in `8edb2845`, tutti i 30 test commerciali passano. Le verifiche coprono CTA, percorso pubblico, contenuto, contrasto, focus e sitemap. La pagina Come funziona dichiara `noindex`.
- Verificati in Chromium titolare, delegato abilitato, ruolo in sola lettura e seconda azienda con sessioni indipendenti. Il retry dopo interruzione, il conflitto di revisione, le rotazioni condivise, le aree omogenee e tre riletture della stessa sede sono stati collaudati con un server Next e Supabase locali. I byte dei PDF sono stati estratti con `pdftotext` e confrontati con le registrazioni.
- Il collaudo ha fatto emergere una condizione di doppio scarico, un archivio fertilizzanti che poteva contenere operazioni senza movimenti e il rischio di perdere lo storico cancellando un orto ancora popolato. Il database ora verifica i collegamenti, invalida l’attivazione quando arriva un nuovo snapshot e richiede l’archiviazione degli orti con registrazioni. La chiusura account conserva la semantica preesistente.
- La prima copia di schema per i test aveva permessi di default dell’istanza locale sovrapposti agli ACL del dump. Una seconda installazione isolata ha ripristinato lo schema con i privilegi corretti prima dell’upgrade. Su questa seconda installazione passano i cinque file SQL del Quaderno e i dieci file di regressione SQL notebook di precision-hub.
- Il comando Supabase su un’ulteriore istanza vuota con tutta la cronologia si arresta a `20260111000000_integrate_plant_row_tracking.sql` con SQLSTATE 42P01. La migrazione precedente crea `garden_plants`; manca la definizione iniziale di `individual_plants`. Su indicazione del committente la ricostruzione di gennaio esula dal collaudo del Quaderno.

### Esecuzione riproducibile

| Verifica | Comando o punto di ingresso | Esito |
| --- | --- | --- |
| Test applicativi e landing | `npm ci`, `npm run test:release` | 715 applicativi e 31 commerciali superati, zero falliti e zero saltati |
| Migrazioni su prerequisiti minimi | `python3 scripts/test-notebook-registers.py` con i tool PostgreSQL 18 nel PATH e TMPDIR privato | Registro azienda, cinque suite del Quaderno, due sessioni concorrenti, dump e ripristino su database distinto superati |
| Upgrade del solo schema Supabase locale | PostgreSQL 17.6, installazione dedicata. Prima ripristinare ACL, schema e dipendenze di dicembre, poi applicare in ordine le migrazioni `20261211*` | Completato anche in presenza del vecchio catasto `parcel_data` |
| Regressioni SQL su Supabase | `supabase/tests/notebook_*.sql` e `__tests__/precision-hub/notebook*.sql`, con `psql -X -v ON_ERROR_STOP=1` | 5 + 10 file conclusi con ROLLBACK |
| Verifica statica | `npm run lint` | 0 errori. ESLint segnala 635 avvisi |
| Interfaccia e servizi | `node scripts/test-notebook-browser.mjs`, Chromium tramite Playwright, Next, Auth, REST e Storage su loopback | Esiti finali riportati nella sezione di consegna |

Il runner PostgreSQL crea un cluster temporaneo privato e chiude il processo anche in caso di errore. Per ripetere il browser, preparare uno stack Supabase locale dedicato con i prerequisiti del Quaderno e il bucket privato `notebook-private`. Caricare solo le chiavi del simulatore, impostare `NEXT_PUBLIC_SUPABASE_URL` sul relativo indirizzo 127.0.0.1 e `NEXT_PUBLIC_STORAGE_PROVIDER=supabase`. Su uno stack vuoto eseguire `node scripts/seed-notebook-browser.mjs` e applicare `supabase/tests/fixtures/notebook_browser.sql` alla stessa istanza. Costruire e avviare Next su 127.0.0.1:54830 con lo stesso ambiente. Il test richiede Chrome e `pdftotext`. `CHROME_PATH` permette di indicare l’eseguibile su Linux. Durante il collaudo le connessioni applicative in uscita erano limitate al loopback.

I registri dei browser reali restano sulle postazioni di origine. Per il recupero operativo occorrerà aprire Controlli da ciascuna postazione, verificare gli snapshot e confermare i saldi dopo la riconciliazione.

## Consegna tecnica P0–P8

Base `1c084d58`, main di riferimento `3cbeb36b`, revisione tecnica `12fa1821`. I commit di P1–P7 sono `6012569d`, `4fb49355`, `73185866`, `e75e5a64`, `65a39c07`, `53ea1362` e `2f3b9495`. Le correzioni successive comprendono irrigazione con revisione, archivio ZIP, controllo dei consumi già collegati e conservazione dello storico. Il test SSR della CTA, prima escluso dallo script della landing, è entrato nella suite con `f22a13e1`.

La release ha superato 746 test. La build Next.js 16.4.6 ha generato 186 pagine statiche. TypeScript e il controllo del diff Git sono passati. La prova in browser ha interrotto una richiesta prima della scrittura e una seconda risposta dopo il commit. Il retry ha confermato la stessa particella. Si è verificato l’accesso tramite quattro sessioni autenticate e una anonima, compreso il caricamento di un PDF, il collegamento al profilo aziendale, lo scaricamento identico dal secondo orto e il rifiuto all’altra azienda. Sono stati letti i file del ZIP e verificate le impronte del suo indice. Per le due pagine commerciali è stata esercitata la navigazione dei passaggi del Quaderno fino al modulo di richiesta prova.

Gli estratti delle esecuzioni sono in [Risultati di collaudo](2026-12-11-quaderno-persistenza-collaudo.txt).

## P9 · Stato della PR

La [PR draft #186](https://github.com/magmadvlab/ortomio-pro/pull/186) è aperta verso main con verbale, risultati e rollback. La configurazione mostrata dal responsabile del progetto conferma il piano Free e il requisito Pro per le preview automatiche. Dopo l’apertura GitHub riporta Supabase Preview saltato e auto-merge disattivato. La configurazione Vercel esclude il branch dal deploy Git.

Push verificato su GitHub al commit `89348617`. GitHub ha riportato zero deployment per questo SHA, zero esecuzioni Actions e il check [Supabase Preview saltato](https://github.com/magmadvlab/ortomio-pro/runs/149817229706). Il check indica che la creazione di una PR può avviare un branch Supabase. Il confronto con il remoto conferma main a `3cbeb36b`. Gli stack dedicati e il server Next locale sono stati fermati.

## Consolidamento con le produzioni in ingresso e le elaborazioni

Il commit di integrazione conserva il ramo della #185 come secondo genitore. Il registro catastale condiviso gestisce le scritture e il recupero dal browser. La stampa legge le assegnazioni canoniche e le rotazioni salvate. La copia privata include partite in ingresso, importazioni CSV e impostazioni. Il database protegge anche gli orti con uno storico di partite o importazioni dalla cancellazione accidentale.

Sul codice consolidato sono passati 758 test di release (727 applicativi e 31 commerciali), TypeScript, build e il collaudo Chromium. ESLint ha riportato 0 errori e 635 avvisi. Su PostgreSQL 17 sono passati 16 script transazionali, più la prova separata delle produzioni in ingresso con due sessioni. Verificati su un database nuovo entrambi i file dello schema pilota e la loro applicazione su un database già normalizzato. Su PostgreSQL 18 sono passati anche concorrenza e ripristino del backup. Chromium ha verificato il PDF catastale con assegnazioni e rotazioni salvate, il modulo contoterzisti e i due prospetti regionali.

Per annullare il consolidamento prima del rilascio, ripristinare il client del primo genitore del merge su un branch di lavoro. Conservare tabelle, storico, snapshot e ledger. Per un ambiente che ha già eseguito le migrazioni, applicare la procedura di backup e ripristino isolato descritta sopra e verificare anche partite, importazioni e impostazioni prima di riaprire le scritture. Lombardia e Piemonte producono prospetti di supporto. L’accettazione da parte dei portali regionali resta fuori dal collaudo.

## Verifica in produzione dopo il merge della #186

L’11 dicembre il database di produzione aveva 107 versioni registrate e mancava il registro catastale canonico. È stato creato un archivio cifrato degli schemi public e supabase_migrations con i relativi dati. Dopo la decifratura, pg_restore ha letto l’intero archivio. Una prova in rollback ha preceduto l’applicazione atomica delle 23 migrazioni necessarie, comprese le due dipendenze dei magazzini. I conteggi e le impronte delle righe, calcolati sulle colonne preesistenti di 35 tabelle nello stesso snapshot, coincidevano prima e dopo. Il ledger contiene ora 130 versioni.

Con Chromium sul dominio di produzione e un account dedicato, tre richieste identiche hanno prodotto una sola particella, visibile dopo il ricaricamento e nel PDF catastale. Verificata la rimozione dell’account, dell’orto e della particella sintetici. Una transazione con rollback ha verificato anche la rilettura e l’isolamento per un secondo identificativo utente.

La cronologia del repository recupera nove versioni presenti nel ledger remoto. Otto hanno lo stesso SQL funzionale di file già presenti con altri timestamp. Il dry-run generale segnala ulteriori 79 file storici locali precedenti all’ultima versione remota. L’analisi di quelle migrazioni della piattaforma resta separata dal rilascio del Quaderno. Non applicarle in blocco né marcarle come eseguite senza verificarne gli effetti.

## Collaudo locale delle elaborazioni dell’11 dicembre 2026

Base `e225bb31`. App Next.js compilata, Chromium e Supabase locale con dati fittizi. Il comando `node scripts/test-notebook-operation-flows.mjs` ha registrato una nuova irrigazione con nota univoca e ha riaperto il Quaderno dopo un nuovo accesso.

| Prova | Risultato osservato |
| --- | --- |
| Costi colturali | Una riga per 6 m³ a goccia. Stima della sola acqua 12,00 €. Il costo completo rimane non stimato e il parziale è escluso dal totale. |
| Piemonte SRA24 e Lombardia | Selezionati gli stessi due cicli sovrapposti nell’interfaccia. In ciascun PDF il testo estratto contiene entrambi i cicli, il volume corretto e una sola occorrenza della nota. Spostando l’inizio del periodo al giorno successivo, la nota scompare. Entrambi gli endpoint rifiutano l’accesso dall’altra azienda. |
| Importazione dello stesso CSV due volte | Cicli del piano 0 → 2 → 2, importazioni 0 → 1 → 1. La seconda conferma segnala il ciclo già registrato. Identificativi dei cicli e dell’importazione verificati in Supabase. |
| Regressioni | Build Next.js con TypeScript riuscita. Suite release 760 superati, 0 falliti, 0 saltati. Il test di stampa verifica anche i volumi disattivati su irrigazioni storiche e del Quaderno. Prove browser superate anche su PDF/CSV/JSON/ZIP, SRA01, raccolta e DDT con residuo di 7 kg dopo una spedizione di 5 kg su 12 kg. |

Le correzioni usano i dati e le migrazioni già disponibili. Per il rollback ripristinare il codice applicativo della base indicata, conservando le registrazioni, i cicli e lo storico delle importazioni. Il collaudo ha usato esclusivamente servizi su loopback.

## Superfici e nota aziendale DDT · 11 dicembre 2026

Collaudo su Supabase locale con dati sintetici e app Next.js compilata. La migrazione additiva `20261211140000` introduce il modello di nota sul profilo aziendale, la preferenza di stampa e la registrazione delle superfici. I documenti emessi mantengono le proprie note.

- Nel PDF standard finale, sei interventi misurati sullo stesso appezzamento da 2 ha riportano 12 ha lavorati e 2 ha di terreno interessato. Nei PDF Piemonte e Lombardia selezionare due cicli sovrapposti conserva i totali. La preferenza disattivata rimuove il riepilogo dai tre PDF. Gli interventi senza misura sono esclusi dal calcolo.
- Le prove automatiche verificano anche registrazioni ripetute, annullamenti, appezzamenti distinti e sovrapposizioni non ricostruibili. Una superficie aggregata su più appezzamenti resta a livello di intervento. Nei prospetti regionali un intervento che ricade solo in parte nella selezione segnala la mancata ripartizione.
- La prova SQL di fertilizzazione registra 1.250 m² su due prodotti, ripete la richiesta e verifica che la somma persistita sia 1.250 m². Una superficie oltre l’estensione delle unità selezionate viene respinta.
- Nel browser, la nota del profilo viene proposta sul nuovo DDT, personalizzata e mostrata nell’anteprima di condivisione. Dopo l’emissione è stato cambiato il testo aziendale. Il nuovo modulo propone il nuovo testo. Il confronto integrale di tutte e quattro le testate e delle quattro righe già emesse è identico prima e dopo il cambio.
- La prova SQL su due orti della stessa azienda verifica il modello comune e l’isolamento rispetto a un altro proprietario. Entrambe le prove SQL sono transazionali e terminano con rollback.
- Build con TypeScript riuscita. Suite release con 762 test superati e zero saltati. Prova browser completa superata (`scripts/test-notebook-operation-flows.mjs`). SQL eseguito con `ON_ERROR_STOP=1` sui file `__tests__/precision-hub/notebookFertilization.sql` e `supabase/tests/notebook_farm_note.sql`.

Rollback applicativo: ripristinare il client al commit base `6ff24ca6` e mantenere le colonne e i dati additivi. Conservare le superfici registrate, le note dei profili e le testate e righe DDT. L’intervento è rimasto nel checkout e nel database di collaudo locali.

## Annata agraria · collaudo locale dell’11 dicembre 2026

Base `9a1d7022`. La migrazione additiva `20261211150000` salva la decorrenza per orto con le autorizzazioni già applicate a `notebook_settings`. Gli orti esistenti partono dall’anno solare. Le date delle operazioni e le serie DDT conservano i valori registrati.

- Prova in Chromium con app compilata e Supabase locale. In un orto sintetico, campagna 2024/25 dal 1 novembre 2024 al 31 ottobre 2025. La semina del 30 dicembre e la raccolta del 2 gennaio sono state registrate dal modulo e ritrovate insieme nel registro, nei costi, nella tabella delle statistiche e nell’Excel scaricato.
- Verificati i file CSV, JSON, PDF standard e i prospetti PDF Piemonte SRA24 e Lombardia. Ciascuno include entrambe le operazioni una sola volta. Le righe di controllo del 31 ottobre 2024 e del 1 novembre 2025 risultano nelle rispettive campagne adiacenti.
- La RPC di emissione ha assegnato 1/2024 e 2/2024 a dicembre, poi 1/2025 a gennaio. Ripetendo le tre richieste sono rimaste tre testate. Ripristinando l’anno solare dal pannello si separano nuovamente semina e raccolta. Le testate DDT sono risultate identiche prima e dopo il cambio.
- Build Next.js con TypeScript riuscita. Suite release con 766 test superati e zero saltati, inclusi i limiti delle quattro decorrenze e il 29 febbraio. Superate le prove `scripts/test-notebook-campaign.mjs` e `scripts/test-notebook-operation-flows.mjs`.

Rollback funzionale dal pannello scegliendo **Anno solare**. Per ripristinare il codice precedente mantenere la colonna additiva e le registrazioni. L’intervento e i test sono rimasti locali.

## Collaudo locale degli apporti NPK per ettaro

Con app Next e Supabase isolati su loopback, applicata la migrazione additiva `20261211160000_notebook_nutrient_print.sql`. Build completata e 770 test di rilascio superati. Eseguito anche `scripts/test-notebook-nutrients.mjs` con azienda di prova e lettura dei PDF tramite pdftotext.

Su un appezzamento da 1 ha, distribuiti 40 kg al 10/5/20 e 10 kg al 20/10/0 su 5.000 m². Riscontrati 12 kg N/ha, 6 kg P/ha e 16 kg K/ha per intervento e periodo nel PDF standard, nei PDF Piemonte e Lombardia con due cicli sovrapposti e nel PDF dello ZIP privato. Ripetendo il salvataggio si ottengono due movimenti prodotto per una sola concimazione. Modificare il titolo del prodotto in magazzino conserva il risultato storico. Disattivando la preferenza scompare la sezione in tutti e quattro i documenti.

Con una seconda applicazione parziale sullo stesso appezzamento il PDF conserva i risultati dei singoli interventi e rende indeterminato il totale per ettaro quando la sovrapposizione è sconosciuta. Test di regressione anche per titoli mancanti, zero, conversione di P₂O₅, massa dichiarata, grammi, kg/ha e passaggi su un appezzamento concimato per intero.

Rollback funzionale tramite **Impostazioni → Stampe**, disattivando gli apporti. Per ripristinare il codice precedente, applicare il revert del commit della funzionalità e conservare la colonna additiva. La migrazione riguarda solo la preferenza di stampa.

## Reflui liquidi con analisi sul secco

Build completata, 772 test di rilascio superati e collaudo con app e Supabase locali. La migrazione 20261211170000 è stata applicata al database isolato. Con lo script `scripts/test-notebook-nutrients.mjs` sono stati registrati 2.000 L a 1,05 kg/L, con titoli sul secco N 4%, P 2%, K 1% e superficie effettiva 5.000 m² su un appezzamento da 1 ha.

- Con sostanza secca all’8% la massa secca è 168 kg. PDF Quaderno, Piemonte, Lombardia e PDF dello ZIP riportano 13,44 kg N/ha, 6,72 kg P/ha e 3,36 kg K/ha.
- Ripetendo l’intervento in un’altra data con la percentuale assente, i tre PDF riportano «Sostanza secca mancante» e «n.d.» per intervento e periodo selezionato. Verificata la segnalazione anche nel PDF dello ZIP.
- Ripetere l’invio di ciascuna registrazione conserva la ricevuta e la giacenza. Una percentuale del 101% viene rifiutata. I test unitari coprono anche un refluo pesato insieme a un prodotto ordinario, la densità assente, un titolo mancante e la distinzione tra zero e dato assente.

Rollback funzionale tramite disattivazione degli apporti per ettaro nelle impostazioni di stampa. Per il ritorno al codice precedente, disattivare prima il riepilogo negli orti con analisi sul secco e conservare migrazione, dati e storico. Le versioni precedenti del calcolo non interpretano queste analisi.

## Azoto da reflui per appezzamento

Il piano di coltivazione già registrava la classificazione ZO/ZVN dei cicli. La stampa NPK già calcolava gli apporti da analisi. Aggiunto il consuntivo dedicato in Controlli sui dati esistenti, senza migrazioni.

Nel browser locale due interventi su un campo da 0,5 ha (primo passaggio intero, secondo da 0,25 ha) hanno fornito 5 kg N da reflui ciascuno, per 20 kg N/ha. Il test copre un prodotto minerale in miscela, invii ripetuti, il confine dell’annata e il filtro per appezzamento. Un terzo intervento privo di sostanza secca rende il totale n.d. e lascia visibili 10 kg N documentati. Il secondo campo conserva 2 kg N/ha. Verificati anche passaggi parziali a sovrapposizione incerta, analisi con zero, titolo mancante e ripartizione multiparcellare assente.

Build e 775 test di rilascio superati. Collaudo aggiuntivo con scripts/test-notebook-nitrates.mjs su app e Supabase locali. Rollback tramite revert del commit applicativo. Il controllo legge i dati del Quaderno senza scrivere nuove registrazioni.

## Controlli documentali PAC per appezzamento e campagna

Il Quaderno disponeva delle dichiarazioni SRA19 per azione, del fascicolo PAC e dei prospetti SRA01 e SRA24. Aggiunti la dichiarazione degli ecoschemi e degli altri interventi SRA nel ciclo e il confronto tra impegni, documenti collegati e operazioni selezionate. Per SRA01 si verifica la presenza del metodo di difesa, per ECO 4 della coltura precedente e per ECO 5 del periodo di fioritura. L’esito descrive i dati disponibili per l’istruttoria. La valutazione del contenuto dei documenti e dei criteri del bando resta manuale.

Build completata e 778 test di rilascio superati. Con scripts/test-notebook-pac.mjs su app e Supabase locali, verificato nel browser un ciclo con SRA19 Azione 1 e relativo documento di prova. Due semine, a dicembre e gennaio, compaiono nel periodo corretto. La registrazione di novembre prima dell’inizio del ciclo e quella della campagna precedente sono escluse. Registrato ECO 5 dalla maschera delle unità produttive e verificati dopo la riapertura l’impegno salvato e gli avvisi per fioritura e documento mancanti. Il passaggio all’altro appezzamento e alla campagna precedente segnala l’assenza del ciclo. I test unitari coprono anche azioni diverse, prove sostituite o scadute e dichiarazioni mancanti, esplicitamente negative o contraddittorie.

Rollback tramite revert del commit applicativo. Le dichiarazioni utilizzano i campi condivisi esistenti dei cicli; il controllo legge le associazioni del fascicolo. Per conservare gli impegni aggiuntivi dopo il rollback, evitare di risalvare i cicli interessati con la versione precedente del modulo.

## Collaudo BBCH per intervento

Il Quaderno già registrava lo stadio BBCH nei trattamenti e proponeva osservazioni fenologiche recenti. Estesi inserimento, persistenza e consultazione alle operazioni su unità produttive e alle concimazioni. Per il multiprodotto il codice appartiene alla testata.

Applicata la migrazione 20261211180000 al database isolato. Build completata e 778 test di rilascio superati. Eseguito scripts/test-notebook-bbch.mjs nel browser locale. Una semina con BBCH 00, una concimazione multiprodotto con BBCH 07 e un trattamento con BBCH 61 sono stati riletti nel registro e nei file scaricati. Verificati PDF standard, Piemonte, Lombardia, Basilicata SRA01 e tracciatura operazioni, JSON v1 e v2, CSV, XLSX delle statistiche e PDF/CSV/JSON nello ZIP privato. Verificata anche la registrazione di BBCH 99 dalla maschera delle concimazioni, con rilettura nel registro e nel JSON.

Il JSON conserva il tipo numerico previsto dallo schema. Una registrazione storica senza fase contiene null e la relativa cella CSV è vuota. Il database respinge 100, -1, 1,5 e un testo non numerico nelle operazioni su campo. Ripetendo il salvataggio della concimazione si ottiene la stessa ricevuta e un’unica riga di registro.

Rollback applicativo tramite revert del commit, conservando i dati e la migrazione additiva. La versione precedente può leggere gli interventi, ma non espone i codici aggiunti alle concimazioni e alle altre operazioni su campo.

## Schede di prescrizione e preparazione dei trattamenti

Il planner, il registro e il PDF generale già riportavano prodotto, dose e dati acqua. Aggiunte le due schede per singolo trattamento e la relativa stampa in PDF. Nel planner la fonte è il piano salvato. Dopo l’esecuzione la fonte è la riga del registro con data e revisione. Le istruzioni di preparazione sono acquisite dal piano nelle nuove esecuzioni. Gli storici precedenti conservano i dati originari.

Applicata la migrazione 20261211190000 in Supabase locale. Build e 780 test di rilascio superati. Eseguito anche scripts/test-notebook-treatment-sheets.mjs con app e browser isolati. Il test esegue un piano dal pulsante di registrazione del planner e confronta i campi del database, le schede e il testo estratto dai PDF.

- Prodotto prova A a 1,25 kg/ha su 4.000 m², quantità calcolata 0,5 kg, lotto LOTTO-A. Acqua 10,25 hL/ha e 4,1 hL totali, miscela 420 L. I valori e le istruzioni registrate corrispondono nelle schede a video e nelle due pagine scaricate.
- Dopo la modifica del nome di catalogo e l’inserimento di un altro prodotto nella stessa data, la scheda continua a mostrare il trattamento selezionato. Dopo la rettifica a 1,5 kg/ha e 0 hL di acqua totale, rilette le schede della revisione 1 e il PDF generale. Quantità calcolata 0,6 kg. Test separato per dose in g/L e miscela mancante.
- Verificata la preferenza di visualizzazione per orto. Le consultazioni e le stampe mantengono una sola registrazione collegata al piano e un solo scarico per l’esecuzione.

Per nascondere le schede nel registro disattivare la preferenza in Impostazioni → Stampe. Il rollback applicativo si effettua tramite revert del commit, conservando colonne e dati acquisiti dalla migrazione additiva.

### Dose proposta per ettaro degli agrofarmaci

La scheda di catalogo espone dose e unità. La migrazione locale 20261211200000 rende facoltativa la dose di catalogo e introduce la preferenza per orto, attiva inizialmente. I prodotti storici con dose zero vengono trattati come privi di proposta. La migrazione conserva tutte le registrazioni.

Collaudo con dati fittizi, Chrome e Supabase su loopback, eseguito con scripts/test-notebook-phyto-dose.mjs.

- **Dati del prodotto.** Modificata la scheda di catalogo da 1,25 a 1,26 kg/ha e ritrovata la nuova dose nel trattamento. Selezionato un secondo prodotto a 2,45 L/ha e verificate entrambe le unità.
- **Modifica manuale.** Riaperto un piano salvato a 0,88 kg/ha, cambiato prodotto e confermata una dose manuale di 1,37 L/ha. Riletti dal database prodotto, dose e unità del piano.
- **Campo vuoto.** Verificati dose nulla, zero storico, dose esclusivamente per litro e preferenza disattivata. In ogni caso il cambio prodotto lascia vuote dose e unità. Verificata anche la cancellazione manuale del valore.
- **Regressioni.** Ripetuta la prova delle schede di prescrizione e preparazione, comprese esecuzione, rettifica, stampa PDF e singolo scarico di magazzino.

Per sospendere la proposta, disattivarla nelle impostazioni dell’orto. Per il rollback applicativo ripristinare il codice precedente conservando schema e dati. La reintroduzione del vincolo NOT NULL richiederebbe prima di verificare le dosi mancanti con l’azienda.

Build finale completata. Suite di rilascio rieseguita con 780 test superati, zero fallimenti e zero test saltati.

### Numerazione delle unità produttive

Applicata in Supabase isolato la migrazione 20261211210000. La numerazione usa il campo identificativo già presente nel piano e una riserva transazionale per orto. Il codice assegnato è in sola lettura. La richiesta di creazione mantiene lo stesso UUID anche in caso di nuovo invio del modulo.

- **Automatica.** Con UP-001 occupato, otto salvataggi simultanei hanno ricevuto da UP-002 a UP-009. Lo stesso import presentato due volte ha creato un ciclo con UP-010. La creazione da browser ha ottenuto UP-011.
- **Personalizzata.** Salvata l’unità Serra-A da browser. Respinti il codice vuoto e una variante con spazi e maiuscole. Due salvataggi simultanei dello stesso codice hanno prodotto un solo successo.
- **Codici già assegnati.** Respinto il tentativo di sostituire un codice tramite RPC. Dopo il ritorno alla modalità automatica il progressivo è ripartito da UP-012. Confrontati i codici con quelli precedenti al cambio. In una seconda prova di migrazione, eseguita in transazione e annullata, due codici storici equivalenti e un codice con zeri iniziali hanno mantenuto esattamente il valore originale. L’unico codice mancante ha ricevuto UP-002.
- **Rollback.** Ripristinare il codice applicativo precedente conservando i codici assegnati e le riserve nel database. Per consentire di nuovo la modifica libera dei codici occorre una migrazione dedicata.

Sull’app compilata sono passati il collaudo scripts/test-notebook-unit-numbering.mjs e la regressione PAC. Verificati anche la numerazione indipendente del secondo orto, il rifiuto del duplicato in un’altra campagna e l’annullamento integrale dell’import quando la seconda riga ha un codice occupato. Ripetuto due volte il recupero di un ciclo storico senza codice, ottenendo una sola unità. Build finale completata e 780 test di rilascio superati, zero fallimenti e zero saltati.

### Tolleranza delle superfici grafiche

La migrazione 20261211220000 aggiunge la soglia alle impostazioni per orto. Il Visual Planner disponeva dei vertici in centimetri, ma il servizio di disegno scriveva la superficie in una colonna assente nello schema locale. Allineati creazione e aggiornamento alla tabella garden_zones. Il Quaderno confronta gli ettari dell’appezzamento con l’area calcolata dai vertici. Consulta soltanto la zona direttamente collegata all’appezzamento dello stesso orto.

Prova in Chrome con app compilata e Supabase locale, tramite scripts/test-notebook-graphic-area.mts. Registrati tre appezzamenti di 1 ha, disegnate le zone tramite il servizio del planner e impostata una soglia del 10%.

| Superficie grafica | Scostamento assoluto | Esito |
| --- | --- | --- |
| 0,95 ha | 5% | Entro tolleranza |
| 1,10 ha | 10% | Entro tolleranza |
| 1,1001 ha | 10,01% | Sopra soglia |

Dopo ogni verifica sono stati riletti e confrontati gli ettari, i collegamenti alle zone, i vertici e le superfici memorizzate delle zone. Tutti identici ai valori prima del controllo. Un appezzamento senza zona è risultato non verificabile. Salvata la soglia del 5%, il campo da 1,10 ha è passato a sopra soglia ed è rimasto l’unico risultato selezionando il relativo appezzamento.

Build completata. Suite di rilascio con 783 test superati e zero saltati, inclusi contorno concavo, vertici in ordine inverso, poligono intrecciato e confronti prima dell’arrotondamento. Per il rollback applicativo ripristinare il codice precedente conservando la colonna della preferenza. La migrazione non riscrive appezzamenti o zone.

### Soglia delle giacenze residue

Applicata in Supabase locale la migrazione 20261211230000. Il valore predefinito è 0. La preferenza opera sui saldi correnti di ogni lotto nell’unità registrata e sul prospetto per settore. Gli importi dei movimenti, le disponibilità fisiche per la movimentazione e i saldi a fine giornata mantengono la precisione originaria.

Prova eseguita con scripts/test-notebook-stock-residue.mjs sull’app compilata e dati fittizi. Creati tre lotti di agrofarmaci da 1 kg e registrati tre resi rispettivamente da 0,91, 0,90 e 0,89 kg. Con soglia 0,10 i residui 0,09 e 0,10 kg sono risultati a zero e il residuo 0,11 kg a 0,11. Verificati esclusione e inclusione dei lotti azzerati, quantità estratte dal PDF e ripristino dei tre saldi esatti tornando a soglia zero.

Dopo ogni confronto e al termine sono state rilette le righe complete dei sei movimenti e dell’inventario, oltre ai saldi ricostruiti alla data degli scarichi. Tutte le letture coincidono con la situazione iniziale. Build completata e 784 test di rilascio superati, zero fallimenti e zero saltati.

Per disattivare la preferenza impostare 0. Per il rollback applicativo ripristinare il codice precedente conservando la colonna della preferenza. La migrazione non modifica i registri dei movimenti.

### Sospensione e riattivazione del magazzino

Applicata in Supabase locale la migrazione 20261211233000. La riconciliazione esistente per categoria resta distinta dalla preferenza generale. La prova ripetibile è in `scripts/test-notebook-stock-toggle.mjs`.

**Giacenze.** Su dati fittizi, 9 kg di agrofarmaco e 48 kg di fertilizzante prima della sospensione, durante la sospensione e dopo la riattivazione. Verificati da browser il salvataggio e la persistenza dopo ricarica. Confrontati anche inventari e saldi storici degli agrofarmaci.

**Storico dei movimenti.** Rilette e confrontate le righe complete dei due movimenti di agrofarmaco e del movimento di fertilizzante. Durante la sospensione uno scarico esplicito è stato respinto e sono stati registrati trattamento e concimazione senza scarichi. Ripetere la concimazione dopo la riattivazione ha restituito la ricevuta originale. Un nuovo scarico da 1 kg, inviato due volte, ha portato il saldo a 8 kg con un solo movimento aggiuntivo.

Build e 784 test di rilascio superati. Rieseguite con esito positivo le prove locali su soglia residui, schede di trattamento e apporti NPK.

**Rollback.** Riattivare la gestione negli orti sospesi prima di ripristinare il frontend precedente. Conservare colonna e migrazione additive per mantenere la compatibilità e i dati storici. Non ricostruire gli scarichi del periodo di sospensione.

### Evidenziazione dei filtri di ricerca

Applicata la migrazione 20261211234500 a Supabase locale. La preferenza usa la riga delle impostazioni dell’orto. Il frontend la applica tramite CSS ai soli controlli contrassegnati come filtri, su schermo.

**Verifica evidenziazione.** Con l’app compilata e tre lotti fittizi, lo script `scripts/test-notebook-filter-highlight.mjs` ha verificato il contorno calcolato sul campo di ricerca del magazzino e sul selettore dell’orto. Disattivazione e riattivazione da Impostazioni hanno avuto effetto anche dopo ricarica. Il controllo della preferenza stessa ha mantenuto il suo stile.

**Confronto dei risultati.** In tutti e tre gli stati, ricerca vuota, ricerca parziale, codice lotto e ricerca senza corrispondenze hanno restituito rispettivamente 3, 2, 1 e 0 righe. Testo completo e ordine coincidevano. Build completata e 784 test di rilascio superati.

Per togliere il contorno deselezionare la preferenza. Per il rollback applicativo si può ripristinare il frontend precedente conservando la colonna aggiuntiva nel database.

### Numerazione dei DDT nelle partite di produzione

Applicata la migrazione 20261211235500 su Supabase locale. La modalità predefinita continua ad assegnare il progressivo sotto il blocco dell’orto. La modalità manuale verifica il numero prima della scrittura di testata e righe. Resta attivo il vincolo univoco su orto, anno solare e numero.

**Modalità e duplicati.** Lo script `scripts/test-notebook-ddt-numbering.mjs` ha emesso 1/2025 da browser e ha salvato la modalità manuale, verificata anche dopo il ricaricamento. Rifiutati numero assente, zero, frazione, valore fuori intervallo e numero già emesso. Dal modulo è stato possibile correggere un duplicato ed emettere 17/2025 mantenendo la quantità inserita. Due richieste simultanee per 18/2025 hanno prodotto un solo DDT. Accettato 17/2024. Alla riattivazione sono stati assegnati 19/2025 e, in concorrenza, 20/2025 e 21/2025.

**Documenti precedenti.** Confrontate in PostgreSQL attraverso l’API locale tutte le colonne delle testate e delle righe, prima e dopo cambi di modalità, errori, ripetizioni e nuove emissioni. Le copie storiche coincidevano. Ripetendo una richiesta già conclusa dopo il cambio di modalità si è ottenuto il numero originario. Verificati sette DDT distinti e sette righe da 1 kg.

Build e 784 test di rilascio superati. Rieseguito anche il collaudo della campagna 2024/25, con progressivi separati a Capodanno.

**Rollback.** Riattivare la numerazione automatica per gli orti impostati in manuale prima di ripristinare il frontend precedente. Conservare la migrazione e i numeri già assegnati; il frontend precedente usa la richiesta automatica compatibile.

### Nota aziendale nella stampa dei DDT

Applicata in Supabase locale la migrazione 20261211235800. La nuova preferenza dell’orto è inizialmente disattivata. Il singolo DDT conserva il testo e la scelta finale nei campi già esistenti. La ristampa legge i dati emessi.

**Nota in stampa.** Eseguito `scripts/test-notebook-ddt-note-print.mjs` con un’azienda di prova e quattro DDT. In Chromium è stata intercettata l’apertura del dialogo di stampa ed è stato generato il PDF con lo stesso foglio di stile. Verificati numero, prodotto, quantità, assenza della nota interna, presenza unica della nota condivisa e scelta esplicita sul singolo documento.

**DDT già emessi.** Cambiati sia la preferenza sia il testo aziendale. Testate e righe dei due documenti precedenti coincidevano in tutte le colonne. Il testo completo estratto dalle due ristampe coincideva con quello dei PDF prodotti all’emissione.

Build completata, 784 test di rilascio superati e regressione della numerazione DDT superata. Per il rollback applicativo si può ripristinare il frontend precedente conservando la colonna della preferenza. I DDT non richiedono conversione.

### Volumi d’acqua nelle stampe

Riutilizzata la preferenza per orto `print_water`. Corrette le sezioni personalizzate Basilicata e tracciatura, il titolo delle irrigazioni storiche, i dettagli regionali dei trattamenti e delle concimazioni e le schede di trattamento. Le quantità dei prodotti e le istruzioni libere restano consultabili.

**Attivazione e disattivazione.** Su app compilata e Supabase locale, `scripts/test-notebook-print-water.mjs` ha verificato la preferenza iniziale attiva, la disattivazione e la riattivazione da browser, con ricarica. Per ciascuno dei tre stati sono stati letti i PDF standard, Basilicata SRA01, Basilicata Misura 10, tracciatura operazioni, Piemonte, Lombardia, il PDF dalla copia ZIP e il PDF delle schede di trattamento.

**Confronto con i dati registrati.** Controllati valore e unità: irrigazione 13,75 m³/ha e 26,25 m³ totali, storico 1567 L, trattamento 8,25 hL/ha e 1,65 hL totali con 171 L di miscela, concimazione 317 L/ha e 157 L totali. Le informazioni strutturate sui volumi erano assenti a preferenza spenta e tornavano corrette alla riattivazione. Verificata la permanenza delle operazioni nei PDF e confrontate tutte le colonne delle righe nei quattro registri sorgente.

Build e 784 test di rilascio superati. Rieseguito anche il collaudo delle schede prima e dopo rettifica, inclusa la distinzione tra volume zero e dato assente. Per il rollback è sufficiente ripristinare il codice precedente. Nessuna migrazione o conversione dei dati.

### Somma delle superfici visualizzate in stampa

Riutilizzata la preferenza per orto `print_areas`. Il riepilogo delle operazioni considera anche le registrazioni stampate in sezioni dedicate. Nei prospetti regionali la ricerca restringe i cicli inclusi nel PDF. Nel prospetto catastale il totale somma ciascuna particella registrata una volta.

**Attivazione e disattivazione.** Eseguito `scripts/test-notebook-print-areas.mjs` nell’app compilata con Supabase locale. Verificati stato iniziale attivo, disattivazione e riattivazione da browser, persistenza dopo ricarica, presenza delle operazioni con riepilogo spento e identità delle righe di origine.

**Filtri e conteggi.** In aprile, due passaggi su Nord (2 ha) e uno su Sud (0,5 ha) hanno restituito 4,5 ha lavorati e 2,5 ha di terreno. Ricercando Nord dopo aver selezionato tutti e tre i cicli, i due cicli sovrapposti di Nord hanno restituito 4 ha lavorati e 2 ha di terreno. Una ricerca senza corrispondenze ha disabilitato la generazione. Limitando il periodo a maggio, due interventi parziali da 0,4 ha hanno restituito 0,8 ha lavorati e terreno non determinabile.

Verificati Quaderno, tracciatura, Basilicata SRA01, SQNPI, Piemonte, Lombardia, registro fitosanitario (0,3 ha) e Catasto (2 ha con due assegnazioni da 1 ha). Build e 784 test di rilascio superati. Rieseguita anche la regressione degli apporti NPK con più prodotti e cicli sovrapposti. Il rollback richiede solo il ripristino del codice precedente.

### Dettaglio delle superfici parziali e delle buffer zone

Collaudo su Next.js e Supabase locali con due appezzamenti fittizi. Una lavorazione registrata dal modulo su 8.000 m² riporta «Settore argine» e una fascia esclusa di 125 m². Un trattamento su 4.000 m², integrato con revisione, riporta «Filari centrali» e 325 m² esclusi.

La preferenza aziendale, provata spenta, accesa e nuovamente spenta dopo il salvataggio, ha governato entrambe le descrizioni e le fasce. Il testo estratto da 21 prospetti PDF (standard, due Basilicata, tracciatura, Piemonte, Lombardia e PDF nello ZIP) ha restituito in ogni caso due interventi, 1,2 ha lavorati e 1,2 ha di terreno interessato. I tre PDF delle schede di trattamento hanno mantenuto prodotto e dose. Confrontati anche i dati sorgente prima e dopo.

Build locale e 784 test di rilascio superati. Rieseguite le prove su somma delle superfici con filtri, volumi d’acqua e schede fitosanitarie. Per il rollback della visualizzazione disattivare la preferenza. Il frontend precedente può essere ripristinato conservando la migrazione additiva e le annotazioni registrate.

### Intestazione della stampa SQNPI

La preferenza aziendale era già persistente con valore iniziale disattivato. Uniformata la dicitura mostrata nelle impostazioni e nell’intestazione del PDF. Con Next.js e Supabase locali, salvata e ricaricata la preferenza in sequenza disattiva, attiva e disattiva. Confrontato il testo di ogni pagina dei tre PDF SQNPI, tenendo conto del titolo e dell’ora di generazione. Il corpo è identico, con tre interventi su due appezzamenti, 4,5 ha lavorati e 2,5 ha di terreno interessato. Verificati anche i tre PDF standard e i record sorgente. Build, 784 test di rilascio e regressione dei filtri e delle somme in stampa superati. Per ripristinare il titolo ordinario è sufficiente disattivare la preferenza.

### Confronto finale con le impostazioni del Quaderno di riferimento

Lo screenshot ha 20 righe, contando SRA ed ecoschemi nella stessa riga PAC. Al primo collaudo OrtoMio persisteva 15 preferenze per orto. Il criterio della dose è stato aggiunto successivamente. Le cinque funzioni inizialmente contestuali hanno ora preferenze dedicate. Il collaudo combinato verifica 22 valori. Il confronto riguarda le funzioni provate in locale.

| Voce dello screenshot | Comportamento in OrtoMio |
| --- | --- |
| Gestione annualità | Quattro calendari selezionabili. Campagna trasversale a Capodanno, numerazione DDT per anno civile. |
| Evidenzia filtri ricerca | Preferenza di evidenziazione. Ricerca e ordinamento indipendenti dallo stile. |
| Numerazione unità produttive | Automatica o personalizzata. Conservazione dei codici già assegnati. |
| Tolleranza delle superfici grafiche | Percentuale aziendale. Il controllo segnala lo scostamento oltre soglia. |
| Gestione magazzino | Sospensione e ripresa degli scarichi con consultazione dello storico. |
| Azzera giacenze residue | Soglia inclusiva per lotto nella sua unità. Il saldo esatto resta nello storico. |
| Proponi dose/ha | Attivabile, usa la dose per ettaro del prodotto, modificabile. Il selettore consente anche la minima esplicita per ettaro, con unità propria. |
| Direttiva nitrati | Controllo attivabile per orto, consultabile per appezzamento e campagna. Segnala le informazioni mancanti. |
| Controlli PAC | Adesioni SRA ed ecoschemi distinte per ciclo e verifiche documentali per campo/campagna. SRA ed ecoschemi possono essere disattivati e riattivati separatamente per orto. |
| NPK sul secco, reflui liquidi | Preferenza iniziale per orto, modificabile per singolo refluo nell’intervento secondo la base dell’analisi. |
| Fasi fenologiche BBCH | Registrazione facoltativa con interruttore per orto. I codici storici restano nel registro, nei PDF e negli export. |
| Indicazione manuale superficie | Preferenza per orto. Inserimento manuale oppure conferma dell’intera superficie censita delle unità selezionate. |
| Schede prescrizione e preparazione | Preferenza per mostrare le schede del trattamento salvato. |
| Genera il numero DDT | Numerazione automatica o manuale per anno di emissione. |
| Visualizza nota DDT | Preferenza applicata ai nuovi DDT con possibilità di modifica sul documento. |
| Stampa volumi d’acqua | Include/esclude dai PDF i volumi registrati. |
| Stampa somma superfici | Riepilogo filtrato di superficie lavorata e terreno interessato. |
| Stampa dettaglio superfici parziali | Porzione e buffer zone documentate, indipendenti dal totale. |
| Stampa totali NPK/ha | Apporti calcolati sulla superficie effettiva anche con più prodotti. |
| Intestazione SRA01 nella stampa SQNPI | Titolo opzionale su ogni pagina, a parità di registrazioni e totali. |

**Collaudo locale conclusivo.** Rieseguiti con esito positivo 17 script funzionali e i 784 test della suite di rilascio. Il primo avvio completo dello stack locale si è interrotto per il timeout di Studio e Storage. Le prove interessate sono state ripetute con i servizi richiesti disponibili. Il test della dose ora attende il caricamento del prodotto e del piano prima di leggere i valori.

Su un unico orto fittizio sono stati confrontati tutti i 15 valori salvati dopo modifiche da due schede aperte contemporaneamente. Il PDF SQNPI ha incluso il titolo SRA01, il riepilogo, la fascia e i 125 m² registrati, omettendo i volumi e il riepilogo NPK secondo le scelte salvate. I quattro registri sorgente erano identici. Le prove dedicate hanno verificato anche la ristampa dei DDT emessi, il cambio di anno e la numerazione manuale e automatica.

**Chiusura.** Le funzioni concordate superano il collaudo locale. Le sezioni successive documentano le preferenze generali aggiunte dopo il primo collaudo. Inoltre le preferenze di OrtoMio sono salvate per orto; le schede di prescrizione sono attive di default, mentre lo screenshot le mostra disattivate. Il collaudo non attesta un rilascio.

### Criterio della dose minima per ettaro

Migrazione applicata esclusivamente al database isolato. In Chrome locale, un prodotto con dose ordinaria 1,26 kg/ha e minima 0,45 kg/ha ha proposto 0,45 kg/ha. Il trattamento ha salvato la modifica manuale a 0,62 kg/ha. Un secondo prodotto con dose ordinaria per litro e minima esplicita di 0,27 L/ha ha proposto 0,27 L/ha. Un prodotto con sola dose ordinaria di 2,45 L/ha ha lasciato vuote dose e unità con il criterio minimo. La riapertura di un piano ha conservato il valore già salvato di 1,37 L/ha. Verificate anche la proposta ordinaria e la disattivazione. Build locale e 784 test di rilascio superati. Per ripristinare il comportamento precedente selezionare «Dose di catalogo», mantenendo le minime archiviate.

### Attivazione del controllo nitrati

Applicata la migrazione additiva nel database isolato. Con Next.js e Chrome locali sono stati eseguiti due cicli di disattivazione e riattivazione, ricaricando ogni volta la preferenza salvata. A controllo spento il pannello numerico era assente e il controllo degli intervalli di carenza restava consultabile.

Con due interventi il risultato prima e dopo era 20 kg N/ha su 0,5 ha. Ripetendo la prova dopo l’aggiunta di un terzo intervento privo di percentuale di sostanza secca, il risultato era «n.d.» con 10 kg N documentati e la stessa segnalazione sul passaggio incompleto. Confrontati l’intero testo del pannello con i dettagli aperti e tutte le righe del registro fertilizzazioni. Un secondo appezzamento ha restituito 2 kg N/ha. Build locale e 784 test di rilascio superati. Per ripristinare il comportamento precedente riattivare la preferenza.

### Attivazione indipendente dei controlli PAC

Verificate nel browser locale tutte e quattro le combinazioni degli interruttori, ricaricando le preferenze dopo ogni salvataggio. SRA19 / ACA19 – Azione 1 ha mantenuto la relazione associata e l’esito di disponibilità documentale. ECO 5 ha mantenuto le segnalazioni per fioritura e documento mancanti. Con entrambi i controlli sospesi il controllo nitrati è rimasto accessibile. Dopo la riattivazione il testo dell’intero prospetto coincideva con quello iniziale, compresi i due interventi del ciclo. A ogni passaggio il confronto delle righe di cicli, documenti e operazioni ha confermato la conservazione dei dati. Build locale e 785 test di rilascio superati. Per ripristinare il comportamento precedente riattivare entrambi i controlli nelle impostazioni dell’orto.

### Base predefinita per i reflui liquidi

Calcolo e analisi sul secco erano già disponibili per singolo prodotto. Aggiunta la preferenza iniziale per orto, disattivata per compatibilità. In Chrome locale sono state salvate e ricaricate entrambe le configurazioni e registrati due nuovi interventi. Verificate la proposta sul solo prodotto indicato come refluo liquido e la modifica manuale della base.

Per gli interventi precedenti sono stati confrontati tutti i campi delle registrazioni e il testo del PDF sullo stesso periodo, normalizzando l’ora di esportazione. Sul refluo con analisi completa distribuito su 0,5 ha sono rimasti 13,44 kg N/ha, 6,72 kg P/ha e 3,36 kg K/ha. Sul refluo con sostanza secca mancante sono rimasti i tre valori n.d. Build, 785 test di rilascio e regressione locale del controllo nitrati superati. Per ripristinare la proposta iniziale disattivare la preferenza.

### Attivazione delle fasi BBCH

In ambiente locale, salvata e ricaricata la preferenza disattiva e poi attiva. Provate le maschere di semina, fertilizzazione e trattamento, inclusa la disponibilità del campo nella rettifica. A gestione spenta una nuova semina è stata registrata senza codice. A gestione riattivata una nuova fertilizzazione ha salvato 99.

Durante entrambe le configurazioni, la semina storica 00, la fertilizzazione multiprodotto 07 e il trattamento 61 hanno conservato i codici nel registro, nei PDF standard, Piemonte, Lombardia, Basilicata SRA01 e tracciatura, nel CSV, nei JSON v1/v2, nel foglio XLSX e nella copia ZIP. Verificata anche la distinzione tra codice 00 e dato assente. Build e 785 test di rilascio superati. Per ripristinare il comportamento precedente riattivare la preferenza.

### Inserimento manuale della superficie degli interventi

Nel browser locale sono stati provati i moduli per lavorazioni, concimazioni e trattamenti. Con la preferenza disattivata è stata salvata una lavorazione su 25.000 m² confermando le superfici intere di due unità. Il cambio di selezione ha richiesto una nuova conferma. Dopo la riattivazione sono stati inseriti manualmente 3.500 m². Entrambe le preferenze sono state rilette dopo il salvataggio.

Confrontati i record storici di lavorazioni e trattamenti e il testo di tre PDF prima e dopo, normalizzando l’ora di esportazione. In aprile risultavano 4,5 ha lavorati e 2,5 ha di terreno interessato. In maggio risultavano 0,8 ha lavorati e terreno non determinabile per sovrapposizione incerta. In giugno il registro fitosanitario riportava 0,3 ha. Build, 785 test di rilascio, prove sulle buffer zone e regressione NPK superate. Per ripristinare il comportamento precedente riattivare la preferenza.
