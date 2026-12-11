# Verbale di collaudo del Quaderno 2027

Base di intervento `1c084d58344a1429eed05ff0e89a8123dbbc2ebe`. Worktree dedicato su NETAC. La PR #184 è stata integrata il 9 dicembre. Le verifiche descritte nei documenti precedenti sono storico.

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

Sospendere scritture e trasferimenti prima di cambiare versione. Conservare snapshot originali, ledger e dati canonici con backup verificato. Il ritorno a un client che scrive solo nel browser richiede la sospensione delle scritture per evitare due registri divergenti. Lasciare lo schema e lo storico in sede. Rieseguire la riconciliazione in sola lettura prima della riapertura.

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
