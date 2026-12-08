# Piano dettagliato — Quaderno di Campagna 2027, Fasi 1-5

Spec: `docs/superpowers/specs/2026-12-08-quaderno-campagna-2027.md` · Fase 0: `2026-12-08-quaderno-campagna-2027.md`

## Regole comuni
- TDD: test rosso → codice → verde. Runner: `node:test` via `tsx` (pattern `__tests__/precision-hub/*.test.ts`).
- Migration: nuovo file `supabase/migrations/<timestamp>_*.sql`, idempotente (`if not exists`), RLS owner-only come `treatment_register`.
- Nessuna nuova dipendenza npm. Verifica a fine fase: `npx tsc --noEmit` pulito + `npm run test:app` verde (nota: `smartDeviceAutomationAnalyticsService` è già rosso su main).
- Ogni fase = una PR draft separata, dipendente dalla precedente.
- Nessuna dichiarazione di "conformità legale" in UI/copy prima di verifica specialistica + CAA.

## Stato di partenza (verificato nel repo)
| Elemento | Esiste | Dove |
|---|---|---|
| Patentino operatore | solo su profilo | `profiles.pesticide_license_number/expiry` (`database/migrations/add_pesticide_license.sql`), UI `components/settings/PesticideLicenseManager.tsx` |
| P.IVA organizzazione | sì | `organizations.vat_number` (multi-tenancy) |
| CUAA | no | — |
| Magazzino fitofarmaci | sì, parziale | `phyto_inventory`, `services/phytoInventoryService.ts`; nessuno scarico automatico dal registro (da verificare in T2.4) |
| BBCH | solo osservazioni fenologiche | `bbch_code` in `utils/phenologyObservationDb.ts` |
| Macchinari | no registro; solo `machinery_compatibility` (prescrizione) e `mechanical_work_register` | — |
| Storico/audit | export e admin | `export_audit_log` (dataset ristretto a 5 valori), `admin_audit_log` |
| Export | CSV/PDF 5 dataset | `services/regulatoryExportService.server.ts`, `app/api/export/{csv,pdf}` |

---

## Fase 1 — Anagrafica aziendale e appezzamenti

[Piano esecutivo e scelte di progetto](2026-12-08-quaderno-campagna-fase-1.md) · Implementazione sul ramo `codex/quaderno-fase-1`. Rilascio su main verificato nella PR #169.

- [x] T1.1 Validazione formale del CUAA con checksum per codice fiscale personale o numerico. La partita IVA rimane un dato distinto.
- [x] T1.2 Migrazione `20261208180000_farm_registry.sql` e tipi. Una stessa azienda può usare più orti. Le superfici appartengono a un orto e a un'azienda dello stesso proprietario.
- [x] T1.3 Lettura e salvataggio cloud in `IStorageProvider` e `SupabaseStorageProvider`. Local e Neon dichiarano indisponibile la funzione.
- [x] T1.4 Servizio di validazione e collegamento a filari o zone, con test e policy RLS.
- [x] T1.5 Impostazioni → Aziende e appezzamenti. Inserimento, modifica e importazione CSV con anteprima ed errori per riga.
- [x] T1.6 Il registro conserva `parcel_id` e `parcel_label` sui nuovi trattamenti collegati. CSV e PDF riportano il riferimento storico anche dopo una modifica.
- [x] Fase 1 rilasciata nella PR #169 con prova SQL nel ruolo authenticated e rollback dei dati sintetici. L'integrazione con il fascicolo AGEA resta in Fase 5.

---

## Fase 2 — Registro fitosanitari UE

**Obiettivo:** ogni trattamento ha tutti i campi richiesti, dati strutturati.

**Task**
- [x] T2.1 Colture EPPO: `data/eppoCrops.ts` (codice EPPO ↔ nome IT, almeno le colture già presenti in `data/`), `treatment_register.eppo_code`. Risoluzione automatica da cultivar del filare; se ambigua → chiede all'utente. Test: mapping noto, ignoto, ambiguo.
- [x] T2.2 Avversità bersaglio nel modulo `TreatmentPlanner.tsx` (campo `targetPest`, già persistito in Fase 0) + suggerimenti da `targetPests/targetDiseases` del prodotto (solo suggerimento, mai auto-salvato).
- [x] T2.3 Stadio BBCH: `treatment_register.bbch_stage smallint (0-99)`; precompilato dall'ultima osservazione fenologica del filare/pianta entro 14 giorni, modificabile. Test: con/senza osservazione.
- [x] T2.4 Scarico magazzino: alla conferma trattamento, scalare `phyto_inventory` (conversioni atomiche nel database con area effettiva o volume misurato); se scorta insufficiente → avviso, non blocco. **Prima verificare** se `treatmentRegistryService` già scarica (`updatePhytoInventoryItem`) per non duplicare. Test: scarico singolo, retry idempotente (`planner_execution_id`), scorta insufficiente.
- [x] T2.5 Operatori: tabella `farm_operators (id, user_id, name, license_number, license_expiry)`; `operator_id` su registro punta qui; fallback al profilo utente (`profiles.pesticide_license_*`). Avviso se patentino scaduto alla data trattamento, prodotto con `requires_license`. Test: scaduto/valido/non richiesto.
- [x] T2.6 Macchinari: `farm_equipment (id, user_id, name, type, plate_or_serial, last_calibration_date)`; `equipment_id` sul registro; `TreatmentPlanner` sostituisce testo libero `equipmentUsed` con selezione. Avviso se taratura > 12 mesi (soglia configurabile, da confermare con CAA).
- [x] T2.7 Controlli di completezza: `services/treatmentCompletenessService.ts` → lista campi mancanti per record (coltura EPPO, n. autorizzazione, dose+unità, operatore, data/ora, superficie, avversità, BBCH facoltativo). Test per ogni campo.
- **Accettazione:** un trattamento completo non genera avvisi; uno incompleto elenca esattamente i campi mancanti; magazzino scalato una sola volta.
- **Domanda aperta (bloccante solo per T2.6 soglia):** periodicità taratura accettata dai CAA.

---

## Fase 3 — Quaderno unificato

**Obiettivo:** una vista campagna alimentata dalle operazioni esistenti (nessun doppio inserimento).

**Task**
- [x] T3.1 `services/campaignNotebookService.ts`: aggrega per campagna (anno) trattamenti (`treatment_register`), concimazioni (`fertilizer_application_logs`), irrigazioni (`watering_logs`), lavorazioni (`mechanical_work_register`), semine/trapianti/raccolte (log esistenti). Uscita: `NotebookEntry[]` con `kind, date, parcel, crop, details, sourceTable, sourceId`. Test: dataset misto, ordine cronologico, filtro campagna/particella.
- [x] T3.2 Pagina `app/app/quaderno/page.tsx` (verificare la cartella del routing reale prima) con sezioni: Riepilogo, Appezzamenti e colture, Operazioni, Trattamenti, Fertilizzazioni, Irrigazioni, Raccolte, Magazzino, Operatori, Macchinari, Controlli.
- [x] T3.3 Riepilogo campagna: conteggi per tipo, trattamenti incompleti (da T2.7), prodotti con carenza (PHI) non rispettata verso raccolta registrata. Test sul calcolo PHI.
- [x] T3.4 Ingresso unico: dopo conferma di un trattamento mostra "registrato nel quaderno" con eventuali avvisi (Fase 2).
- **Accettazione:** registrare un trattamento dal planner lo fa comparire nel quaderno senza altri passi; test verdi su aggregazione.

---

## Fase 4 — Storico, rettifiche, esportazioni

**Obiettivo:** nessun dato perso/sovrascritto in silenzio; export strutturati per agronomo/CAA.

**Task**
- [x] T4.1 Storico immutabile: tabella `treatment_register_revisions (id, treatment_id, revision, changed_by, changed_at, reason, before jsonb, after jsonb)`; trigger `before update` su `treatment_register` che scrive la revisione; `reason` obbligatorio nel servizio. Cancellazione → soft delete (`voided_at`, `void_reason`), mai `delete`. RLS: insert/select owner, nessun update/delete.
- [x] T4.2 `treatmentRegistryService`: `amendTreatment(id, patch, reason)` e `voidTreatment(id, reason)`. Test: revisione scritta, motivo mancante rifiutato, record voided escluso dall'export di default ma incluso con flag.
- [x] T4.3 Export: nuovi dataset `campaign_notebook` e `phyto_register_eu` in `regulatoryExportService.server.ts`; estendere il check `export_audit_log.dataset` (nuova migration, drop/recreate constraint come in Fase 0). Formati: CSV, PDF, **JSON** (nuovo, `schemaVersion` esplicito) per lettura automatica. Includere particella, EPPO, BBCH, operatore+patentino, macchinario, n. autorizzazione.
- [x] T4.4 PDF leggibile per campagna (riuso `renderExportPdf`, tabelle per sezione, hash SHA-256 già presente).
- [x] T4.5 Conservazione: documentare e impostare nessuna cancellazione automatica; periodo (minimo 3 anni UE) da confermare → **domanda aperta legale**.
- **Accettazione:** modifica di un trattamento produce revisione consultabile; export JSON valida contro lo schema; test verdi.

---

## Fase 5 — Interoperabilità AGEA/SIAN (dipendenza esterna)

**Obiettivo:** importare particelle e predisporre la trasmissione. Non iniziare lo sviluppo di trasmissione senza specifiche ufficiali.

**Task**
- [x] T5.1 Richiesta inviata ad AssoSoftware l’8 dicembre 2026. In attesa delle risposte su accesso ai servizi di interoperabilità, specifiche tecniche e tracciati, procedura di accreditamento, ambiente di test, eventuale ruolo dei CAA. La risposta tecnica resta necessaria per T5.3 e T5.4. Vedi la spec per i criteri di ripresa.
- [x] T5.2 Interfaccia `SianGateway` (`services/sian/sianGateway.ts`): `importParcels(cuaa)`, `submitNotebook(campaign)`, `getReceipt(id)`; implementazione `NotImplementedSianGateway` + `MockSianGateway` per test.
- [ ] T5.3 Import particelle da file esportato dal fascicolo (se il formato ufficiale è disponibile) → `farm_parcels` (`source='import'`). Test con file di esempio fornito.
- [ ] T5.4 Tabella `sian_submissions (id, campaign, status, payload_sha256, receipt jsonb, submitted_at)`, gestione ricevute ed errori.
- **Accettazione (solo dopo T5.1):** invio su ambiente di test con ricevuta registrata. Fino alla disponibilità delle specifiche e degli accessi la parte software resta limitata a T5.2. Le prove simulate non soddisfano il collaudo ufficiale.

---

## Ordine e stima relativa
F1 → F2 → F3 → F4 (parallelizzabile con F3 dopo T2.7) → F5 (attesa esterna, avviare T5.1 subito).
Dimensione relativa: F1 piccola, F2 grande, F3 media, F4 media, F5 incerta.

## Domande aperte
1. Accesso API SIAN per software terzi e accreditamento (AGEA/AssoSoftware). 2. Tracciato accettato dai CAA. 3. Periodo di conservazione e periodicità taratura macchinari (consulente normativo). 4. Soglia utente "azienda professionale" vs orto familiare (esenzione): come la rileviamo? (proposta: flag esplicito nell'anagrafica F1).
