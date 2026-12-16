# Manuale tecnico delle funzioni · 11 moduli

[Piano master](README.md) · [Masterdoc](../../MASTERDOC.md) · [Verbali](../COLLAUDO-MODULI.md)

Cerca il nome della voce o il sintomo. Apri la pagina per verificare la selezione del terreno, poi il componente e il servizio per seguire i dati. I riferimenti partono dalla PR #193 e includono gli aggiornamenti delle schede successive. Per sapere quali percorsi sono stati effettivamente provati consulta la scheda collegata. Le attività aperte descrivono requisiti ancora da verificare o implementare.

Per problemi di visibilità parti da [config/capabilities.ts](../../config/capabilities.ts). Controlla ruolo, piano, flag e provider. La maturità è interna. Per menu e pagine la regola comune è getCapabilityBadge. [CapabilityVisuals](../../components/capabilities/CapabilityVisuals.tsx) mostra solo Simulazione e omette anche il contenitore quando manca il badge. [Test di rendering](../../__tests__/manual/capabilityVisuals.test.tsx). Per problemi di persistenza confronta azienda, ruolo, ID, data e unità con una nuova sessione indipendente. Registra l’errore senza token o dati personali.

La suite `npm run test:release` copre le regole del registro, il rendering e i testi pubblici. Per ripetere la verifica in Chrome usare [checkModuleLabels](../../scripts/audit/module-labels.mjs) con una pagina Playwright autenticata in un nuovo contesto PRO locale, servizi esterni bloccati, timeout di almeno 18 secondi e origine su 127.0.0.1. La verifica apre il menu a 1440 e 375 px in tutte le undici sezioni e controlla anche la pagina iniziale, la privacy e le condizioni.

<a id="m01"></a>

## [01 Lavorazioni](01-mechanical.md)

**Registro e costi** · [Pagina /app/mechanical-work](../../app/app/mechanical-work/page.tsx)

- [components/mechanicalWork/MechanicalWorkLogForm.tsx](../../components/mechanicalWork/MechanicalWorkLogForm.tsx)
- [packages/storage-cloud/SupabaseStorageProvider.ts](../../packages/storage-cloud/SupabaseStorageProvider.ts) · `createMechanicalWork`, `updateMechanicalWork`, `deleteMechanicalWork`
- Dati da seguire — mechanical_work_register.

Se manca un lavoro nel Diario, cerca prima il suo ID nel registro del terreno e confronta data e durata con la scheda 02.

<a id="m02"></a>

## [02 Diario operativo](02-diary.md)

**Cronologia, note e annullamenti** · [Pagina /app/diary](../../app/app/diary/page.tsx)

- [components/diary/UnifiedTimelineDiary.tsx](../../components/diary/UnifiedTimelineDiary.tsx)
- [services/operationalDiaryService.ts](../../services/operationalDiaryService.ts) · `getEntries`, `addEntry`, `updateEntry`, `voidEntry`, `exportDiary`
- Dati da seguire — diary_events e mechanical_work_register.

Se la vista e il file differiscono, separa le note manuali dagli eventi derivati e controlla i limiti del periodo.

<a id="m03"></a>

## [03 Irrigazione](03-irrigation.md)

**Zone, piani ed esecuzioni** · [Pagina /app/irrigation](../../app/app/irrigation/page.tsx)

- [components/irrigation/ProfessionalIrrigationDashboard.tsx](../../components/irrigation/ProfessionalIrrigationDashboard.tsx)
- [services/advancedIrrigationService.ts](../../services/advancedIrrigationService.ts) · `createIrrigationZone`, `createIrrigationSchedule`, `executeScheduledIrrigation`
- Dati da seguire — irrigation_zones, irrigation_schedules, irrigation_logs, watering_logs.

Se i litri divergono, confronta zona e ID del piano con il consuntivo. Per le misure del sensore passa alla scheda 11.

<a id="m04"></a>

## [04 Nutrizione e trattamenti](04-nutrition.md)

**Carenza, passaggi e reflui** · Ripetere i casi R1–R4 del [collaudo](../reports/quaderno-audit-2026-12-16/RICOLLAUDO.md). Controllare harvestWarnings, treatmentWorkKey, technicalReview e notebookNitrateControl. In notebook_history verificare la revisione per movimento e l’appartenenza del campo della raccolta allo stesso orto.

[Intervalli e filtri](../../services/campaignNotebookService.ts) confronta prima tutti i campi registrati. Una fila comune con campi discordanti richiede riscontro in entrambe le viste. [Prove sui filtri](../../__tests__/precision-hub/campaignSafeguards.test.ts).

**Lotti, impieghi e storni** · [Pagina /app/nutrition](../../app/app/nutrition/page.tsx)

- [Ricerca in piano e registro](../../services/notebookTreatmentSearch.ts) usa anche le sostanze e il lotto salvati. [Lettura per pagine](../../services/nutritionPages.ts) verifica conteggio e ID. [Controlli](../../services/notebookReview.ts) distingue i codici di lavoro, le conversioni e le attività da collegare.
- [Invii pendenti](../../components/nutrition/PhytoDraftQueue.tsx) controlla la coda locale prima di aprire un nuovo trattamento dal collegamento diretto. [Prova di riavvio](../../scripts/test-notebook-pending-launch.mjs).
- Prima del rilascio eseguire il [controllo dello storico](../../supabase/snippets/notebook_preflight.sql) su una copia autorizzata per orto e periodo. Le differenze rispetto al piano attuale richiedono riscontro umano. Il controllo è in sola lettura.
- Applicare in ordine [contesto e operatore](../../supabase/migrations/20261216093000_notebook_integrity.sql) e [rettifiche e scarico](../../supabase/migrations/20261216094000_notebook_corrections.sql). Una rettifica non aggiorna il saldo. Solo la conferma esplicita di uno scarico sospeso per dose al litro può addebitare il lotto una volta.
- [PhytoProductionUnits](../../components/nutrition/PhytoProductionUnits.tsx) combina colture e varietà dei cicli del piano con i dati di filari, zone e lotti di semina. Se manca una voce controllare il collegamento tra `notebook_production_cycles.parcel_id` e `farm_parcels.id`. Il filtro precede la scelta della data di esecuzione.
- [TreatmentPlanner](../../components/nutrition/TreatmentPlanner.tsx) consulta le schede aziendali e [il catalogo ministeriale](../../components/quaderno/MinistryCatalog.tsx). Controllare edizione e numero di registrazione in `phyto_catalog`, poi la ricerca `search_phyto_catalog_page` e il riferimento `catalog_registration_number` sul piano. La selezione diretta non crea una scheda aziendale. [Prova di registrazione](../../supabase/tests/phyto_catalog_registration.sql).
- Il [controllo giornaliero](../../app/api/cron/phyto-catalog/route.ts) aggiorna anche una tabella già popolata. Provare la pubblicazione via [API locale](../../scripts/test-phyto-catalog-refresh.mjs) e controllare la data della fonte. Per i salvataggi consultare la [procedura di backup](../../scripts/backup/README.md).
- Il filtro confronta coppie coltura e varietà. [Controllo dei cicli](../../services/productionCycleRegister.ts) confronta la data e i codici riconoscibili per campo. I nomi liberi senza corrispondenza richiedono verifica manuale.
- Nel piano e nelle ricorrenze verificare anche la ricerca ministeriale. Nelle giacenze controllare il numero a sei cifre e la lettura delle sostanze mancanti. Un errore di accesso alle liste del piano richiede una nuova lettura.
- La [migrazione sulla precisione](../../supabase/migrations/20261215210000_notebook_precision.sql) conserva fino a sei decimali e confronta i m² trattati con la somma degli ettari selezionati. Le cifre già arrotondate non sono recuperabili automaticamente.
- Con magazzino disattivato [la registrazione](../../supabase/migrations/20261215211000_manual_fertilizer.sql) accetta anche righe con `manualName`. Il campo `stockDebited` distingue gli interventi senza movimenti anche dopo una riattivazione. Controllare [registro e storni](../../supabase/tests/phyto_catalog_workflow.sql).
- [components/nutrition/InventoryManager.tsx](../../components/nutrition/InventoryManager.tsx)
- [services/notebookFertilizationService.ts](../../services/notebookFertilizationService.ts) · `registerNotebookFertilization`, `recordedFertilizationArea`
- Dati da seguire — fertilizer_application_logs, notebook_fertilizer_movements, fertilizer_inventory e phyto_inventory.

Se il saldo cambia due volte confronta operationId, movementId e lotto. Per una superficie errata controlla area_applied e la richiesta originale prima della scheda 05.

<a id="m05"></a>

## [05 Export](05-export.md)

**Riscontro del Quaderno** · In notebookExport.server.ts confrontare warnings e nitrateReview nei tre formati. Verificare partialAreaDetails sulla singola riga del trattamento e il riferimento a ogni campo nel confronto tecnico.

**File e registri regionali** · [Pagina /app/export](../../app/app/export/page.tsx)

- [Archivio di più orti](../../services/notebookBundle.ts) verifica identità, periodo, dataset e SHA-256 di ciascun JSON v2 prima di creare lo ZIP. La selezione degli orti è manuale. Gli originali dei documenti restano separati.
- [app/api/export/handler.ts](../../app/api/export/handler.ts)
- [services/basilicataMeasure10.server.ts](../../services/basilicataMeasure10.server.ts) · `loadBasilicataPrintSections`
- Dati da seguire — Intervallo, garden_id, profilo, movimenti e superficie effettiva.

Se il PDF e la vista divergono, confronta profilo, date e voided_at. Se mancano righe in tutti i formati verifica la lettura del Quaderno.

<a id="m06"></a>

## [06 Certificazioni](06-certifications.md)

**Schede biologico e stato degli altri percorsi** · [Pagina /app/certifications](../../app/app/certifications/page.tsx)

- [components/certifications/CertificationsDashboard.tsx](../../components/certifications/CertificationsDashboard.tsx)
- [services/bioCertificationService.ts](../../services/bioCertificationService.ts) · `getLatestByGarden`, `upsertForGarden`
- Dati da seguire — bio_certifications e bio_certifications_with_readiness.

Se la scheda è incompleta, confronta record e vista di riepilogo. Per GlobalG.A.P. consulta il servizio dedicato.

<a id="m07"></a>

## [07 Planner AI](07-planner.md)

**Piano e attività** · [Pagina /app/planner](../../app/app/planner/page.tsx)

- [components/planner/SmartPlanner.tsx](../../components/planner/SmartPlanner.tsx)
- [services/smartOperationsService.ts](../../services/smartOperationsService.ts) · `getWeatherForecast`
- Dati da seguire — Attività del terreno tramite createTask, updateTask e getTasks nella pagina.

Se il piano esiste ma manca in calendario verifica il salvataggio nella pagina e confronta gli ID delle attività rilette.

<a id="m08"></a>

## [08 Configurazione satellite](08-satellite-config.md)

**Stato e prova di connessione** · [Pagina /app/satellite-config](../../app/app/satellite-config/page.tsx)

- [components/settings/SatelliteCredentialsManager.tsx](../../components/settings/SatelliteCredentialsManager.tsx)
- [app/api/ndvi/config-status/route.ts](../../app/api/ndvi/config-status/route.ts) · `GET`
- Dati da seguire — Configurazione server e risposta del provider Sentinel.

Controlla ruolo e risposta del servizio di stato prima di provare la connessione. Non riportare credenziali nei verbali.

<a id="m09"></a>

## [09 NDVI satellitare](09-ndvi.md)

**Acquisizione e storico Sentinel** · [Pagina /app/ndvi](../../app/app/ndvi/page.tsx)

- [components/ndvi/NDVIDashboard.tsx](../../components/ndvi/NDVIDashboard.tsx)
- [services/ndviSatelliteService.ts](../../services/ndviSatelliteService.ts) · `fetchSentinelHubData`, `getLatestNDVI`, `getNDVITrend`
- Dati da seguire — ndvi_data_cache e API Sentinel.

Se l’immagine è vecchia confronta data di acquisizione, geometria e cache. Verifica prima la connessione della scheda 08.

<a id="m10"></a>

## [10 Prescription Maps](10-prescription-maps.md)

**Revisioni, zone ed esportazioni** · [Pagina /app/prescription-maps](../../app/app/prescription-maps/page.tsx)

- [components/prescription/PrescriptionMapsDashboard.tsx](../../components/prescription/PrescriptionMapsDashboard.tsx)
- [services/prescriptionMapsService.ts](../../services/prescriptionMapsService.ts) · `getPrescriptionMaps`, `createPrescriptionMapRevision`, `getPrescriptionMapExportRecords`
- Dati da seguire — Revisione della mappa, zone e registro esportazioni.

Se le aree non coincidono confronta revisione, coordinate e unità nel file riaperto. Per il consuntivo verifica il servizio di esecuzione.

<a id="m11"></a>

## [11 Smart Hub](11-smart.md)

**Telemetria e automazioni** · [Pagina /app/smart](../../app/app/smart/page.tsx)

- [components/smart/IntegratedSmartHub.tsx](../../components/smart/IntegratedSmartHub.tsx)
- [services/sensorDataService.ts](../../services/sensorDataService.ts) · `saveSensorReading`, `getLatestSensorReading`
- Dati da seguire — sensor_readings, garden_zones e dispositivo associato.

Se manca la misura verifica dispositivo, zona, orario e ultima lettura. Distingui conferma del comando da risposta del sensore.

## Percorsi trasversali

| Sintomo | Percorso da controllare |
|---|---|
| Storno assente o saldo duplicato | [Conferma](../../components/quaderno/VoidFertilization.tsx) → [RPC e controllo delle righe](../../supabase/migrations/20261212170000_void_fertilization.sql) → [prova SQL](../../supabase/tests/void_fertilization.sql) |
| Riga stornata nel PDF o superficie errata | [Lettura del registro](../../services/campaignNotebookService.ts) → [prospetto](../../services/basilicataMeasure10.server.ts) → [test dei profili](../../__tests__/regulatory-exports-admin/notebookPrintProfiles.test.ts) |
| Mancano dati nel file | [Preparazione export](../../services/regulatoryExportService.server.ts) → [documento Quaderno](../../services/notebookExport.server.ts) |
| GlobalG.A.P. incompleto | [Servizio CB/FV](../../services/globalGapCbFvService.ts) e scheda 06 |
| Sentinel non risponde | [Test connessione](../../app/api/ndvi/test-connection/route.ts) → [richiesta scena](../../app/api/ndvi/sentinel/route.ts) |
| Mappa diversa dal consuntivo | [Esecuzioni](../../services/prescriptionExecutionService.ts) → [test](../../__tests__/precision-hub/prescriptionExecutionService.test.ts) |
| Automazione senza esito | [Automazione irrigua](../../services/scopeIrrigationAutomationService.ts) → [diagnostica](../../services/irrigationScopeDiagnosticsService.ts) |

### Lavorazioni in sola lettura o costo incoerente

Controllare il calendario in [notebookCampaign](../../services/notebookCampaign.ts) e le date del terreno in [mechanical_campaign_locks](../../supabase/migrations/20261212173000_mechanical_campaign_locks.sql). La funzione set_mechanical_campaign_lock salva gli estremi. Il trigger guard_mechanical_campaign controlla sia la data precedente sia la nuova. Per un archivio controllare invece [guard_notebook_archive](../../supabase/migrations/20261209001000_notebook_archive.sql).

Per il costo confrontare work_metadata.standardCost con [mergeWorkDiary](../../lib/mechanical-work/diary.ts) e [le prove di coerenza](../../__tests__/capabilities/mechanicalWorkTruthfulness.test.ts). Per ripetere il controllo SQL usare un lavoro sintetico su terreno attivo e annata aperta nel database isolato.

```sh
psql -v work="$WORK_ID" -f supabase/tests/mechanical_campaign_locks.sql
```

## Diagnosi delle integrazioni · PR #193

- Timeline e JSON — [pagina](../../app/app/diary/page.tsx), [filtri e storico](../../components/diary/UnifiedTimelineDiary.tsx), [lettura](../../services/operationalDiaryService.ts). Confrontare gli ID visibili. Per CSV e PDF [Export → Diario](../../services/regulatoryExportService.server.ts) filtra diary_events per garden_id, event_date, status attivo e voided_at nullo. La lettura procede per ID e ordina il risultato per data e ora. Verificare che diary_event_revisions resti invariata con il [test isolato](../../scripts/test-diary-export-local.test.ts).
- Evidenze — [gestore PDF](../../components/certifications/CertificationDocuments.tsx), [API](../../app/api/quaderno/documents/route.ts), notebook_documents e bucket privato notebook-private. Controllare terreno, riferimento certification/, campagna e supersedes. [Scheda BIO](../../services/bioCertificationService.ts) usa bio_certifications.
- Export — per un errore 503 controllare le migrazioni 20261211123000 e 20261211124000. Per gli storni eseguire il [test multiprodotto](../../supabase/tests/multiproduct_fertilization.sql) sul database isolato.
- Satellite — [stato](../../components/ndvi/SentinelHubStatus.tsx). Distinguere coordinate mancanti, permesso negato e risposta del provider.
- [Smart Planner](../../components/planner/SmartPlanner.tsx) — una chiave UUID per finestra, garden_tasks.title e metadata.plannerOperation. In caso di conflitto si confrontano id, terreno, giorno e dati della proposta. [Lettura Supabase](../../packages/storage-cloud/SupabaseStorageProvider.ts) e [calendario](../../components/CalendarAlmanac.tsx) usano la stessa riga.

Il [pannello suggerimenti](../../components/planner/tabs/PlannerAISuggestions.tsx) richiede errori espliciti da collaborativeAIService. La [revisione](../../components/planner/PlannerSuggestionTaskDialog.tsx) richiama [accept_planner_suggestion](../../supabase/migrations/20261118211000_atomic_planner_suggestion_tasks.sql). Verifica con [rollback e ritentativo](../../supabase/tests/planner_batch_retry.sql) su terreno isolato.

[Unità produttive](../../components/quaderno/ProductionUnitCycles.tsx) salva declarativeParcel nei campi del ciclo. [Stampe Basilicata](../../services/basilicataMeasure10.server.ts) associa il ciclo valido alla data della fertilizzazione e controlla notebook_documents.reference per SQNPI. [Confronto regionale](../COLLAUDO-MODULI.md).

- [Metriche geografiche](../../lib/prescription/zoneMetrics.ts) — controllo degli anelli, superficie sferica con fori e verifica di sovrapposizione prima di generare o revisionare. [Anteprima](../../components/prescription/MapPreviewModal.tsx) e [GeoJSON](../../services/geoExportService.ts) condividono il calcolo della quantità. Controlli applicativi, non vincoli sulle scritture SQL dirette.
- [Statistiche Sentinel](../../app/api/ndvi/sentinel/route.ts) — errori sintetici senza testo grezzo del provider. [Parser](../../services/ndviProvenanceService.ts) e [storico](../../services/ndviSatelliteService.ts) distinguono assenza e zero. Verificare anche la data di acquisizione.

Per il menu usa [TopBar](../../components/shared/TopBar.tsx) e [controllo Playwright](../../scripts/audit/module-layout.mjs). Le schede di Lavorazioni, Diario, Nutrizione e Planner si dispongono su più righe alle larghezze ridotte. Per i pulsanti dei pannelli controllare anche DiaryPlannerIntegration, ProfessionalNutritionDashboard, CertificationsDashboard e SmartPlanner.

### Diagnosi locale dei cinque moduli

- [Irrigazione](../../components/irrigation/ProfessionalIrrigationDashboard.tsx) e [mappe](../../components/prescription/PrescriptionMapsDashboard.tsx) usano comandi su più righe. Verifica le larghezze con integrationPages in module-layout.mjs.
- [Autenticazione satellite](../../services/copernicusAuth.server.ts) invalida il token alla verifica forzata. [Verifica](../../services/satelliteConnectionTest.server.ts) distingue credentials_rejected dagli errori di rete.
- [NDVI](../../app/api/ndvi/sentinel/route.ts) usa la maschera v3. Controlla dataMask prima di interpretare lo zero. [Efficacia](../../services/prescriptionAgronomicIntelligenceService.ts) esclude unknown dalla classifica.
- [Comandi Smart Hub](../../app/api/iot/devices/command/commandHandler.ts) restituisce 409 per chiave incompatibile o comando già fallito. Controllare commandId e stato prima di un nuovo invio.

### Attivazione account e collegamento IoT

[Guida satellite](../../components/ndvi/SatelliteActivation.tsx) usata da ricerca, NDVI, introduzione mappe e configurazione. Il [menu](../../app/api/auth/capabilities/route.ts) verifica la presenza della stessa coppia SH_CLIENT_ID e SH_CLIENT_SECRET usata dalla lettura. Il test di connessione verifica il client separatamente.

1. In [Smart Hub](../../components/smart/IntegratedSmartHub.tsx) associare identificativo univoco e zona. Configurare IOT_DEVICE_TOKENS_JSON sul server come dizionario tra identificativo inviato e token dedicato.
2. Il gateway invia POST HTTPS a /api/iot/devices/telemetry con x-device-token, externalDeviceId e telemetry. In telemetry fornire source sensor_gateway, recordedAt UTC ISO, sessionLiters e units.sessionLiters uguale a L per il volume. [Handler](../../app/api/iot/devices/telemetry/handlers.ts). Non usare /api/iot/telemetry per la ricezione.
3. Per il verso opposto [ThingsboardService](../../services/thingsboardService.ts) usa THINGSBOARD_URL e THINGSBOARD_ACCESS_TOKEN del servizio per pubblicare attributi. Configurare sul lato ThingsBoard un inoltro verso il dispositivo identificato da targetDeviceId. Il dispositivo o gateway deve restituire commandId e lastConfirmedValveState osservato con orario coerente. Non copiare lo stato richiesto come conferma.
4. Senza hardware eseguire `NODE_OPTIONS=--conditions=react-server ./node_modules/.bin/tsx --test __tests__/precision-hub/{telemetryRoute,commandRoute}.test.ts`. Archivio in memoria e trasporto simulato. Il test non verifica l’inoltro ThingsBoard, il cablaggio o il flusso fisico.

## Quaderno · verifica locale del 14 dicembre 2026

[Esiti per funzione](../superpowers/reports/2026-12-14-quaderno-35.md). Seguire NotebookTechnicalReview, NotebookRain, StockMovements, NotebookCropCosts e LotOrigin. Per PRO Avanzato seguire NotebookModuleAdmin, PATCH billing e notebook_advanced_dossier. Il diritto è per orto e fattura. La fonte tecnica è fornita dall’operatore.

## Quaderno · seconda verifica del 14 dicembre 2026

Da bbbe76db. NotebookRain e save_plot_rain per le serie per particella, notebook_stock_detail e reconcileStock per la quadratura, check_lot_evidence per le nuove dichiarazioni, notebookTechnicalReview per NPK e allegati, notebookProfileChecks per i profili. Vedere il [verbale delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

NotebookAdvanced carica i modelli aziendali mediante company_notebook_models e le fonti regionali da notebookRegions.json. reusableTemplate prepara la versione per il salvataggio separando le prove della singola verifica.

NotebookTechnicalReview legge i piani grafici dell’orto selezionato. identifyZone e zoneRelation verificano il perimetro rispetto all’estratto fornito. Il risultato confluisce nelle note del bilancio reflui e nel CSV.

LotOrigin usa check_notebook_certificate per le verifiche versionate delle attestazioni. verify_certificate_scope impedisce nuove dichiarazioni prive di un riscontro attivo per la partita. Lo storico dei DDT resta separato.

registerFields usa le stesse conversioni di qdcaCompliance dell’export per i tre usi. La prova qdcaExport confronta riga, revisione, quantità e unità con CSV e JSON e controlla i campi stampati nel PDF.

Nel Quaderno Avanzato seleziona la campagna 2026 e un appezzamento. Rileggi il fascicolo, scegli territorio e coltura, poi GLOBALG.A.P. per IFA Smart ortofrutta oppure SQNPI per l’Umbria. Imposta la data di verifica nel 2026. Nel modello iniziale compila i riferimenti dei documenti disponibili e premi Confronta e stampa. Il PDF mostra le righe attive fino alla data scelta nel periodo solare del modello, segnala quante operazioni della campagna restano fuori periodo e distingue allegati assenti e voci rimosse. Le righe prive di coltura richiedono attribuzione e le quantità condivise fra più unità vanno ripartite prima di sommarle. Verifica responsabili, intervalli, meteo e contenuto degli allegati con il tecnico. La stampa riguarda il registro e non attesta la certificazione. Per altre edizioni resta disponibile il confronto documentale CSV.

Nel Quaderno Avanzato scegli la campagna 2026 e nel menu dei modelli aziendali seleziona la scheda del melo per Emilia-Romagna o Piemonte. Il programma compila fonte, coltura, territorio, edizione e periodo. Inserisci nel JSON i riferimenti dei documenti, la resa in t/ha e l’azoto del piano in kg/ha. Indica se l’impianto è in produzione e se vi sono deroghe (1 sì, 0 no). Scarica il CSV per confrontare il piano con la dose standard della scheda. Fuori dalla fascia di resa, con deroga o dati mancanti occorre un riscontro tecnico. Il confronto non costituisce una prescrizione. Le altre schede inserite manualmente restano documentali.

Per il confronto 2026 in Avanzato conserva fonte e versione del modello iniziale e scegli una data dal 30 giugno al 31 dicembre. Per ogni voce indica il riferimento di una prova sulla particella. Nel JSON usa 1 per sì, 0 per no, null per mancante o non pertinente. Il CSV separa dichiarazioni, soglie e documenti. Le percentuali vanno da 0 a 100. ECO 2 richiede la quota inerbita sulla SAU ammissibile e la continuità fino a maggio 2027. Per ECO 3 inserisci densità in piante/ha e quota di piante distinte potate nel biennio. Per ECO 4 indica anni sulla stessa superficie, colture, difesa, gestione dei residui ed eventuali casi particolari. ECO 5 livello 1 richiede la quota ammissibile senza sovrapposizioni. Al livello 2 indica ettari contigui, larghezza e fascia in metri, seme e gestione della fioritura. Verifica le deroghe con i provvedimenti pertinenti. Il riscontro non assegna il premio.

In Avanzato scegli Condizionalità e una data dal 31 agosto al 31 dicembre 2026 per le istruzioni AGEA 78. Usa gli ettari della domanda geospaziale aziendale, indicando separatamente superficie ammissibile e agricola. Per ogni BCAA e CGO inserisci applicabilità dichiarata (1 sì, 0 esclusione da motivare, null da definire) e riferimento del documento sulla particella. Stampa il prospetto per individuare prove mancanti, ambigue, fuori periodo o rimosse. Gli avvisi di esenzione richiedono riscontro. Restano da verificare impegni pertinenti, disciplina di settore, disposizioni regionali e condizioni delle singole unità BIO e SQNPI.

In Avanzato scegli la particella e l’edizione. Per l’Emilia-Romagna sono disponibili Misura 214 azione 1 nel 2021 e Misura 10 operazione 10.1.01 nel 2022. Per il biologico 2026 seleziona BIO e attiva esplicitamente le schede CCPB se pertinenti. Inserisci il riferimento della domanda e dell’impegno o del certificato collegato alla particella, valido alla data della verifica. Riscontra il periodo effettivo di adesione sull’originale. Apri Confronta registri e inserisci le righe in JSON, senza caricare file Excel. Usa l’ID della particella e date AAAA-MM-GG. Il CSV elenca i campi delle schede e confronta i valori disponibili per data. Mantieni distinte vendite, acquisti e operazioni. Una data comune non garantisce identità di prodotto o operazione. Controlla eventuali quantità condivise e unità diverse. Le righe di confronto restano temporanee e non alimentano il magazzino.

Apri Confronto con etichette e piani aziendali. Nel file tecnico, per il concime indica registroMasaf (numero del fertilizzante) e fabbricanteMasaf (numero del fabbricante), mantenendo gli zeri iniziali. Indica borlandaAmmoniacale solo se la composizione è documentata. Per i trattamenti occorrono numero, denominazione e sostanza coerenti, coltura, avversità, fonte valida ed etichetta univoca collegata. Il riscontro usa il catalogo ministeriale sincronizzato quando la sua data coincide con quella dell’intervento. Il programma controlla numero, denominazione e sostanze e segnala le condizioni da approfondire. Sono disponibili verifiche specifiche per zolfo e ossicloruro di rame e un estratto locale dello zolfo al 14/12/2026. Per i fertilizzanti il programma legge 1.778 iscrizioni dei decreti del 19/02, 27/05 e 10/09/2026 alla data del rispettivo aggiornamento. La voce S richiede la verifica delle condizioni UE specifiche. La voce N segnala l’esclusione indicata dalla fonte italiana. Per gli altri casi controlla direttamente il registro e l’etichetta alla data dell’intervento. Il campo bio del tecnico da solo non conferma l’uso.

Per l’ossicloruro di rame controlla il cumulato sulla stessa superficie e la completezza dei sette anni. Un titolo di rame nullo o pari a zero su un prodotto identificato come rame non dimostra l’assenza di apporto. Se l’app segnala uno storico incompleto verifica i registri precedenti. Il riscontro dell’elenco e il confronto con l’etichetta sono distinti dalla decisione agronomica.

Nel CSV dei registri storici o CCPB controlla il periodo di copertura riportato. L’app esclude dal confronto le operazioni precedenti alla prova di adesione e ne indica il numero. Rifiuta date inserite fuori copertura. Più interventi nella stessa sezione nello stesso giorno o più unità nello stesso intervento richiedono riscontro manuale.

## Quaderno · terzo collaudo del 16 dicembre 2026

Il piano usa PhytoDraftQueue e IndexedDB per i nuovi trattamenti diretti cloud. Verificare insieme ID del piano, ricevuta del registro e chiave phyto_job. Il database conserva le quote in notebook_phyto_lines e le verifiche in notebook_phyto_reviews. Un saldo sospeso richiede un controllo esplicito. Le concimazioni leggono recordedContext e le operazioni recorded_context. La delega esplicita usa notebook_export_grants e l’API quaderno/delegated. Verificare anche la revoca prima di consegnare l’archivio. [Verbale e criteri](../reports/QUADERNO_V3_2026-12-16.md).

Il registro condiviso aggiorna il modulo al cambio di frammento nella stessa scheda e scarta il valore precedente se il nuovo link è incompleto. La coda locale distingue il limite di spazio dall’indisponibilità dell’archivio. Per verificare quota, consegna con revoca, allegati e chiusura account seguire le [Prove residue](../reports/QUADERNO_RESIDUI_2026-12-16.md).
