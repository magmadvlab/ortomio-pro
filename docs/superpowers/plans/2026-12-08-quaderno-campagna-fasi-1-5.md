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

**Obiettivo:** il quaderno sa di chi è e su quali particelle opera.

**Modello dati** (`supabase/migrations/<ts>_farm_registry.sql`)
- `farm_profiles`: `id, user_id, garden_id null, cuaa text (16 char, validato), legal_name, vat_number, address, municipality, province, istat_code, created_at`. Unique `(user_id, cuaa)`.
- `farm_parcels`: `id, farm_id, garden_id, cadastral_municipality, sheet, parcel, subparcel, area_ha, eppo_crop_code null, source ('manual'|'import'), field_row_id null, zone_id null`.
- RLS owner-only.

**Task**
- [ ] T1.1 `utils/cuaa.ts`: validazione CUAA (codice fiscale 16 car. o P.IVA 11 cifre, checksum). Test: validi/ non validi/ minuscole/ spazi.
- [ ] T1.2 Migration + tipi `types/farmRegistry.ts`.
- [ ] T1.3 Storage: metodi `getFarmProfile/upsertFarmProfile/getFarmParcels/upsertFarmParcel` in `packages/core/storage/interface.ts` + Supabase provider; Local/Neon provider con `notImplemented` come gli altri.
- [ ] T1.4 `services/farmRegistryService.ts`: salva anagrafica, collega particella a zona/filare. Test con provider mock.
- [ ] T1.5 UI `components/quaderno/FarmProfileForm.tsx` + `ParcelList.tsx` (modulo CUAA, ragione sociale, particelle manuali). Import CSV particelle: formato colonne foglio/particella/superficie, errori riga per riga.
- [ ] T1.6 Registro trattamenti: copia `parcel_id` su `treatment_register` (colonna nullable) quando il filare è collegato a una particella.
- **Accettazione:** CUAA invalido rifiutato; particella visibile accanto a ogni trattamento nell'export (T4.x); test verdi.
- **Dipendenze esterne:** nessuna (import da fascicolo AGEA è Fase 5).

---

## Fase 2 — Registro fitosanitari UE

**Obiettivo:** ogni trattamento ha tutti i campi richiesti, dati strutturati.

**Task**
- [ ] T2.1 Colture EPPO: `data/eppoCrops.ts` (codice EPPO ↔ nome IT, almeno le colture già presenti in `data/`), `treatment_register.eppo_code`. Risoluzione automatica da cultivar del filare; se ambigua → chiede all'utente. Test: mapping noto, ignoto, ambiguo.
- [ ] T2.2 Avversità bersaglio nel modulo `TreatmentPlanner.tsx` (campo `targetPest`, già persistito in Fase 0) + suggerimenti da `targetPests/targetDiseases` del prodotto (solo suggerimento, mai auto-salvato).
- [ ] T2.3 Stadio BBCH: `treatment_register.bbch_stage smallint (0-99)`; precompilato dall'ultima osservazione fenologica del filare/pianta entro 14 giorni, modificabile. Test: con/senza osservazione.
- [ ] T2.4 Scarico magazzino: alla conferma trattamento, scalare `phyto_inventory` (unità convertite con `normalizeQuantityByArea` esistente in `services/agronomicOperationalEconomicsService.ts`); se scorta insufficiente → avviso, non blocco. **Prima verificare** se `treatmentRegistryService` già scarica (`updatePhytoInventoryItem`) per non duplicare. Test: scarico singolo, retry idempotente (`planner_execution_id`), scorta insufficiente.
- [ ] T2.5 Operatori: tabella `farm_operators (id, user_id, name, license_number, license_expiry)`; `operator_id` su registro punta qui; fallback al profilo utente (`profiles.pesticide_license_*`). Avviso se patentino scaduto alla data trattamento, prodotto con `requires_license`. Test: scaduto/valido/non richiesto.
- [ ] T2.6 Macchinari: `farm_equipment (id, user_id, name, type, plate_or_serial, last_calibration_date)`; `equipment_id` sul registro; `TreatmentPlanner` sostituisce testo libero `equipmentUsed` con selezione. Avviso se taratura > 12 mesi (soglia configurabile, da confermare con CAA).
- [ ] T2.7 Controlli di completezza: `services/treatmentCompletenessService.ts` → lista campi mancanti per record (coltura EPPO, n. autorizzazione, dose+unità, operatore, data/ora, superficie, avversità, BBCH facoltativo). Test per ogni campo.
- **Accettazione:** un trattamento completo non genera avvisi; uno incompleto elenca esattamente i campi mancanti; magazzino scalato una sola volta.
- **Domanda aperta (bloccante solo per T2.6 soglia):** periodicità taratura accettata dai CAA.

---

## Fase 3 — Quaderno unificato

**Obiettivo:** una vista campagna alimentata dalle operazioni esistenti (nessun doppio inserimento).

**Task**
- [ ] T3.1 `services/campaignNotebookService.ts`: aggrega per campagna (anno) trattamenti (`treatment_register`), concimazioni (`fertilizer_application_logs`), irrigazioni (`watering_logs`), lavorazioni (`mechanical_work_register`), semine/trapianti/raccolte (log esistenti). Uscita: `NotebookEntry[]` con `kind, date, parcel, crop, details, sourceTable, sourceId`. Test: dataset misto, ordine cronologico, filtro campagna/particella.
- [ ] T3.2 Pagina `app/(dashboard)/quaderno/page.tsx` (verificare la cartella del routing reale prima) con sezioni: Riepilogo, Appezzamenti e colture, Operazioni, Trattamenti, Fertilizzazioni, Irrigazioni, Raccolte, Magazzino, Operatori, Macchinari, Controlli.
- [ ] T3.3 Riepilogo campagna: conteggi per tipo, trattamenti incompleti (da T2.7), prodotti con carenza (PHI) non rispettata verso raccolta registrata. Test sul calcolo PHI.
- [ ] T3.4 Ingresso unico: dopo conferma di un trattamento mostra "registrato nel quaderno" con eventuali avvisi (Fase 2).
- **Accettazione:** registrare un trattamento dal planner lo fa comparire nel quaderno senza altri passi; test verdi su aggregazione.

---

## Fase 4 — Storico, rettifiche, esportazioni

**Obiettivo:** nessun dato perso/sovrascritto in silenzio; export strutturati per agronomo/CAA.

**Task**
- [ ] T4.1 Storico immutabile: tabella `treatment_register_revisions (id, treatment_id, revision, changed_by, changed_at, reason, before jsonb, after jsonb)`; trigger `before update` su `treatment_register` che scrive la revisione; `reason` obbligatorio nel servizio. Cancellazione → soft delete (`voided_at`, `void_reason`), mai `delete`. RLS: insert/select owner, nessun update/delete.
- [ ] T4.2 `treatmentRegistryService`: `amendTreatment(id, patch, reason)` e `voidTreatment(id, reason)`. Test: revisione scritta, motivo mancante rifiutato, record voided escluso dall'export di default ma incluso con flag.
- [ ] T4.3 Export: nuovi dataset `campaign_notebook` e `phyto_register_eu` in `regulatoryExportService.server.ts`; estendere il check `export_audit_log.dataset` (nuova migration, drop/recreate constraint come in Fase 0). Formati: CSV, PDF, **JSON** (nuovo, `schemaVersion` esplicito) per lettura automatica. Includere particella, EPPO, BBCH, operatore+patentino, macchinario, n. autorizzazione.
- [ ] T4.4 PDF leggibile per campagna (riuso `renderExportPdf`, tabelle per sezione, hash SHA-256 già presente).
- [ ] T4.5 Conservazione: documentare e impostare nessuna cancellazione automatica; periodo (minimo 3 anni UE) da confermare → **domanda aperta legale**.
- **Accettazione:** modifica di un trattamento produce revisione consultabile; export JSON valida contro lo schema; test verdi.

---

## Fase 5 — Interoperabilità AGEA/SIAN (dipendenza esterna)

**Obiettivo:** importare particelle e predisporre la trasmissione. Non iniziare lo sviluppo di trasmissione senza specifiche ufficiali.

**Task**
- [ ] T5.1 (non codice, bloccante) Richiesta ad AGEA/AssoSoftware: accesso ai servizi di interoperabilità, specifiche tecniche e tracciati, procedura di accreditamento, ambiente di test, eventuale ruolo dei CAA. Esito → aggiornare spec.
- [ ] T5.2 Interfaccia `SianGateway` (`services/sian/sianGateway.ts`): `importParcels(cuaa)`, `submitNotebook(campaign)`, `getReceipt(id)`; implementazione `NotImplementedSianGateway` + `MockSianGateway` per test.
- [ ] T5.3 Import particelle da file esportato dal fascicolo (se il formato ufficiale è disponibile) → `farm_parcels` (`source='import'`). Test con file di esempio fornito.
- [ ] T5.4 Tabella `sian_submissions (id, campaign, status, payload_sha256, receipt jsonb, submitted_at)`, gestione ricevute ed errori.
- **Accettazione (solo dopo T5.1):** invio su ambiente di test con ricevuta registrata. Senza T5.1 la fase resta limitata a T5.2 (interfaccia + mock).

---

## Ordine e stima relativa
F1 → F2 → F3 → F4 (parallelizzabile con F3 dopo T2.7) → F5 (attesa esterna, avviare T5.1 subito).
Dimensione relativa: F1 piccola, F2 grande, F3 media, F4 media, F5 incerta.

## Domande aperte
1. Accesso API SIAN per software terzi e accreditamento (AGEA/AssoSoftware). 2. Tracciato accettato dai CAA. 3. Periodo di conservazione e periodicità taratura macchinari (consulente normativo). 4. Soglia utente "azienda professionale" vs orto familiare (esenzione): come la rileviamo? (proposta: flag esplicito nell'anagrafica F1).
