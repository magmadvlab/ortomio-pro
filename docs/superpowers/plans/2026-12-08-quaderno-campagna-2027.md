# Piano — Quaderno di Campagna 2027

Spec: `docs/superpowers/specs/2026-12-08-quaderno-campagna-2027.md`

## Fase 0 (questa consegna)
- [x] T1 Test rosso: unità dose accettate (unifiedOperationsService)
- [x] T2 `normalizeDosageUnit`: mappa 5 rate + alias + totali
- [x] T3 Tipi: `TreatmentRecordDB` (+unità rate, application_time, operator_id, target_pest); `TreatmentProduct.registrationNumber`
- [x] T4 Migration `20261208090000_treatment_register_eu_fields.sql`
- [x] T5 `UnifiedOperationRequest` + `createTreatmentOperation`: crop da filare, reason derivata, ora, operatore, n. autorizzazione, avversità
- [x] T6 Bridge: passa operatore/ora/prodotto reg./avversità; operatore fuori dalle note
- [x] T7 Provider Supabase: insert + mapper nuovi campi; prodotto: mapper registrationNumber
- [x] T8 Export: nuovi campi + riferimento filare
- [x] T9 UI: campo n. autorizzazione in ProductManager (avversità per trattamento: rinviata a F2, serve campo nel modulo)
- [x] T10 Verifica: `tsc --noEmit`, `npm run test:app`, revisione diff

## Fasi 1-5
Piano dettagliato: `2026-12-08-quaderno-campagna-fasi-1-5.md`.
