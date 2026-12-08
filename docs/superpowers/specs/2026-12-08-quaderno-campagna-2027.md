# Spec — Quaderno di Campagna Digitale 2027

Data: 2026-12-08 · Stato: bozza, in attesa di approvazione utente · Piani: `docs/superpowers/plans/`

## Problema
Dal 1/1/2027 gli utilizzatori professionali devono tenere il registro dei trattamenti fitosanitari in forma elettronica strutturata (Reg. UE 2023/564, DM 30/12/2025). Il QDCA italiano collega registro, fascicolo aziendale e Piano Colturale Grafico (SIAN). Orto Mio Pro ha operazioni agricole ma il registro trattamenti perde dati e rifiuta le unità di dose del modulo.

Esenzione: orti familiari solo autoconsumo. Conformità legale richiede verifica specialistica + validazione CAA (fuori da questa spec).

## Obiettivi
1. Ogni trattamento confermato produce un record completo e leggibile da macchina.
2. L'agricoltore registra una volta sola: quaderno alimentato dalle operazioni esistenti.
3. Export CSV/PDF/JSON strutturato per agronomi e CAA.
4. Storico non cancellabile: rettifiche tracciate.
5. Predisposizione ad AGEA/SIAN (dipendenza esterna).

## Non-obiettivi
- Dichiarare conformità legale/ certificazione.
- Trasmissione diretta SIAN (richiede accesso AGEA, da verificare).
- Sostituire il CAA.

## Fase 0 — P0: correggere registrazione trattamenti
Requisiti (accettazione = test automatici):
- R0.1 Le 5 unità del modulo (`ml_per_liter`, `g_per_liter`, `g_per_sqm`, `kg_per_ha`, `l_per_ha`) e gli alias (`ml/L`, `g/L`, `g/m²`, `kg/ha`, `L/ha`) + totali (`g,kg,ml,L`) sono accettati e salvati senza perdita (DB incluso).
- R0.2 `crop_name` = coltura del filare (cultivar) o del contesto; "Coltura generica" solo se ignota.
- R0.3 `reason` derivata dal tipo trattamento (pest→`pest_control`, disease→`disease_control`, fertilization→`nutrient`, altro→`preventive`), sovrascrivibile.
- R0.4 Ora applicazione salvata (`application_time`).
- R0.5 Operatore in campo dedicato (`operator_name`, `operator_id`), non nelle note.
- R0.6 N. autorizzazione ministeriale: `registration_number` su prodotto, copiato nel registro.
- R0.7 Il registro salva l'avversità bersaglio (`target_pest`) quando il chiamante la fornisce. Il campo nel modulo di trattamento è previsto nella Fase 2.
- R0.8 Export trattamenti include riferimento filare/aiuola (`field_row_id`, `bed_row_id`) e ora.
- R0.9 Nessuna regressione: `npm run test:app` verde, `tsc` pulito.

## Fasi successive (bozza)
- F1 Anagrafica aziendale (CUAA, ragione sociale) + appezzamenti ufficiali.
- F2 Registro fitosanitari UE con avversità bersaglio nel modulo, EPPO colture, BBCH, macchinario, patentino e scarico automatico del magazzino.
- F3 Quaderno unificato (vista campagna: trattamenti, concimazioni, irrigazioni, raccolte, lavorazioni) + controlli di completezza.
- F4 Storico immutabile (versioni/rettifiche), conservazione, export strutturati.
- F5 Interoperabilità AGEA/SIAN (accesso, tracciati, accreditamento) — dipendenza esterna.

## Domande aperte
- Accesso API SIAN per software terzi (AGEA/AssoSoftware).
- Tracciato export accettato dai CAA.
- Periodo di conservazione richiesto.
