# Recap per Claude — Quaderno 2027: verifica del piano Q1–Q4 su database di prova

> **Aggiornamento dell’8 dicembre 2026.** Il proprietario ha scelto di archiviare l’orto intero con tutto il Quaderno consultabile, incluse semine, trapianti e raccolti. La procedura per la chiusura dell’account rimane separata. Il [piano aggiornato](./2026-12-08-quaderno-q1-q4.md) recepisce la decisione. La relazione sotto descrive la prova iniziale e le alternative considerate prima della scelta.

### Controprova indipendente di Codex

Su PostgreSQL 16 isolato, con dati sintetici, ruolo `authenticated` e schema minimo che riusa le funzioni e i trigger di `main` a `3dfdb390`, la cancellazione a cascata è stata respinta. Il client ha potuto impostare `created_at` al 1° gennaio 2027. Con il trigger P3 la modifica diretta senza motivo è fallita. Togliendo quel trigger nella sola prova, la data è cambiata senza incrementare la revisione.

Rettifica e annullamento hanno restituito l’errore di funzione non trovata. Nel test, qualificando la chiamata a `public.validate_treatment_certification_compatibility` e il riferimento interno a `public.organic_certifications`, con `search_path=''` per entrambe le funzioni di certificazione, le operazioni hanno prodotto le revisioni 1 e 2. Questa prova mirata non riproduce l’intero schema Supabase, le policy di produzione o la ricostruzione delle 148 migrazioni. Nessuna modifica al database di produzione.

### Relazione originale

Scritto l'8 dicembre 2026 alle 19:23 (ora italiana) da ZCode. Ogni affermazione era vera a quell'ora: controlla rami, PR e migrazioni applicate prima di agire.

## Perché esiste

La PR #178 contiene l'analisi degli scarti, la spec e il piano Q1–Q4, con Codex come esecutore previsto. L'utente ha chiesto una verifica indipendente del piano rispetto al codice di `main`, con la prova su un database di prova prima di toccare le chiavi esterne (Q1.7).

Questo documento riporta cosa è stato verificato e quali correzioni ne derivano per il piano. Le decisioni sono dell'utente: qui sono elencate come aperte.

Questo file non è tracciato. La cartella di lavoro è condivisa con Codex, che lavora alla PR #174 sul ramo `claude/ui-living-three`. Va committato sul ramo della PR #178, non su quello della Interfaccia viva.

## Stato al momento della scrittura

- `main` è a `3dfdb390` (PR #177): Fasi 0–5 del Quaderno e PR #175–#177 integrate.
- PR #178: bozza, soltanto documenti, head `12be8b80`, nessun codice Q1–Q4 scritto.
- PR #174: bozza, in lavorazione.
- Nessuna issue aperta.

## Esito

Per i punti 1 e da 3 a 6 il piano è impostato bene. Per il punto 2 parte da un presupposto sbagliato: oggi l'eliminazione di un orto o di un account con trattamenti è già bloccata, e cambiare le chiavi esterne in `RESTRICT` cambia solo il messaggio d'errore chiudendo ogni uscita. Q1.7 va riscritta dopo una decisione dell'utente.

## Metodo

- Copia in sola lettura di `main` (`git archive`), senza toccare la cartella di lavoro.
- Stack Supabase locale isolato in `/tmp`, progetto `ortomio-prova-q17`, database sulla porta 56422. Spento e rimosso a fine prova.
- Database ricostruito applicando le 148 migrazioni una a una, ciascuna in una transazione. 117 applicate, 31 fallite. Sei passaggi di riparazione hanno reso operativo il tracciato del Quaderno (vedi «Riproduzione»).
- Dati interamente sintetici: un utente, tre orti, due trattamenti con appezzamento, una rettifica, una concimazione, un'irrigazione, una lavorazione, un raccolto.
- L'app è simulata con il ruolo `authenticated` e il JWT del proprietario; l'amministrazione con il ruolo `postgres`.

## Risultati della prova

Tutto ciò che segue vale sul database di prova. In produzione vale da quando è applicata la migrazione della Fase 4.

| Azione | Esito |
|---|---|
| L'app elimina un orto con trattamenti | Errore `Annullare il trattamento con una motivazione`. Orto e righe restano. |
| L'app elimina un orto senza registro | Eliminato. |
| L'app elimina un orto con concimazione, irrigazione, lavorazione e raccolto | Orto eliminato. Concimazione, irrigazione e lavorazione sono cancellate. Il raccolto resta nel database senza orto, ma il proprietario non lo vede più. |
| L'amministrazione elimina l'utente con trattamenti | Stesso errore. Utente e righe restano. |
| Chiavi esterne in `RESTRICT`: l'app elimina l'orto | Errore di chiave esterna. Orto e righe restano. |
| Chiavi esterne in `RESTRICT`: l'amministrazione elimina l'utente | Errore di chiave esterna. |
| Chiavi esterne in `RESTRICT`: staccare le righe (`garden_id = null`) | Rifiutato dal trigger dell'appezzamento. |
| Chiavi esterne in `RESTRICT`: cancellare le righe | Rifiutato dal trigger di protezione. |
| `created_at` scelto dal client all'inserimento | Accettato: salvata una data del 2027. |
| Modifica di `created_at` senza motivo | Rifiutata: `Motivazione obbligatoria`. |
| Rettifica con `revise_notebook_treatment` | Errore `function validate_treatment_certification_compatibility(uuid, text, boolean) does not exist`. |
| Stessa rettifica dopo `ALTER FUNCTION ... SET search_path = public` | Riesce, revisione 1. |
| `garden_id` in `SET NULL` con i trigger attivi | Rifiutato dal trigger dell'appezzamento. |
| Con il trigger dell'appezzamento disattivato | Rifiutato dal trigger di protezione. |
| Con entrambi disattivati | Errore di chiave esterna su `parcel_id`. |
| Con anche `parcel_id` in `SET NULL` | Riesce. Orto eliminato, 3 righe conservate senza orto, etichetta dell'appezzamento conservata su 2, revisione conservata. Il proprietario riesce ancora a leggerle. |

## Cosa ne deriva

### 1. Q1.7 non fa quello che il piano si aspetta

Il blocco di oggi non viene dalle chiavi esterne ma dal trigger `guard_treatment_history` (`supabase/migrations/20261208183000_notebook_revisions.sql:35`), che solleva un'eccezione su ogni `DELETE`. La cancellazione a cascata dell'orto arriva a quel trigger e si ferma: l'istruzione è atomica, quindi non si perde nulla.

Con `RESTRICT` non si possono né cancellare le righe né staccarle. «Esporta e archivia il registro prima di eliminare» non arriva mai a un'eliminazione. L'utente, in entrambi i casi, vede solo «Errore durante l'eliminazione dell'orto»: `deleteGarden` è un singolo delete (`packages/storage-cloud/SupabaseStorageProvider.ts:983`), chiamato da `components/settings/GardenManager.tsx:51` e `app/app/settings/page.tsx:239`.

Lo stacco funziona solo con tre modifiche insieme: la chiave `garden_id` e la chiave `parcel_id` in `SET NULL`, il trigger `capture_treatment_parcel` (`20261208180000_farm_registry.sql:100`) e il trigger di protezione devono accettare l'aggiornamento guidato dalla chiave esterna. Serve poi una vista d'archivio nel Quaderno, perché `loadNotebookData` carica per orto (`services/campaignNotebookService.ts:27`).

Il repo ha già un precedente di stacco per semi e raccolti: `20260102130000_preserve_seeds_harvests_on_garden_delete.sql`.

### 2. Le altre fonti del Quaderno non sono protette

`fertilizer_application_logs`, `watering_logs` e `mechanical_work_register` hanno `ON DELETE CASCADE` da `gardens` e nessun trigger. Vengono cancellate in silenzio. L'R1.5 copre solo i trattamenti.

Il precedente dei raccolti è solo nominale: la riga resta, ma la sua regola di accesso è per orto, quindi il proprietario non la vede più.

### 3. Le rettifiche dal Quaderno falliscono (da verificare in produzione)

`revise_notebook_treatment` è dichiarata con `set search_path=''` (`20261208183000_notebook_revisions.sql:62`). L'aggiornamento che esegue fa scattare `check_treatment_certification_compliance` (`20260112000000_add_treatment_type_bio_traditional.sql:96`), che è `SECURITY DEFINER` senza `search_path` e chiama `validate_treatment_certification_compatibility` senza schema. Con `search_path` vuoto la funzione non viene trovata. `treatment_type` ha il predefinito `'conventional'`, quindi la validazione parte sempre: falliscono rettifiche e annullamenti.

In produzione non è verificato. Nessuna migrazione modifica quelle funzioni, ma lì c'è anche SQL applicato a mano, e la prova SQL della Fase 4 (`__tests__/precision-hub/notebookRevisions.sql`) esegue la stessa chiamata: se in produzione è stata eseguita con esito positivo, la funzione è diversa. All'utente è chiesto di provare una rettifica dal Quaderno.

Correzione possibile, in una nuova migrazione: `alter function public.check_treatment_certification_compliance() set search_path = public;`.

### 4. La protezione delle modifiche non dipende dalla migrazione della Fase 4

Il trigger `BEFORE UPDATE` che impone motivo e revisione lo crea solo `20260717010000_p3_core_persistence.sql:87`. La Fase 4 sostituisce la funzione (`:29`) e crea `guard_treatment_history` per `INSERT OR DELETE` (`:57`), ma non ricrea né verifica il trigger di `UPDATE`. Dove manca, ogni modifica al registro passa senza motivo né revisione. Sul database di prova la `created_at` di una riga è stata cambiata senza traccia finché quel trigger non è stato ricreato.

Da verificare in produzione:

```sql
select tgname, pg_get_triggerdef(oid) from pg_trigger
where tgrelid = 'public.treatment_register'::regclass and not tgisinternal;
```

Deve esserci un trigger `BEFORE UPDATE` che esegue `protect_treatment_regulatory_fields`.

### 5. Le migrazioni non ricostruiscono il database

31 su 148 fallono da zero. Quelle che riguardano il Quaderno:

- `20260717050000_p7_regulatory_exports_admin`, `20260717060000_p8_rollout_observability` e `20260717070000_p1_admin_role_columns` dipendono in circolo: ognuna usa oggetti creati da un'altra.
- `20260717010000_p3_core_persistence`: aggiunge le colonne del registro e il trigger di `UPDATE`.
- `20261119113000_row_operation_registers`: aggiunge `planner_execution_id`, usato dal trigger della Fase 2.
- `20261208183000_notebook_revisions`: non si applica perché `export_audit_log` manca.

Lo schema di produzione è quindi fatto di migrazioni più SQL manuale. Un database ricostruito dalle migrazioni non è una copia fedele.

### 6. `created_at` non soddisfa l'R1.4

All'inserimento è il client a poterlo fissare: nessun trigger lo sovrascrive. La modifica è invece protetta.

### 7. Punti 1 e da 3 a 6

- **Punto 1.** Non esiste alcuna logica di ritardo nel Quaderno. «Da registrare entro…» non si ricava dal registro: una riga che esiste è già registrata. La fonte è `nutrition_treatments` (`status`, `scheduled_date`).
- **Punto 3.** `farm_profiles` ha solo CUAA, ragione sociale, partita IVA e indirizzo. «Autoconsumo» è chiesto nell'onboarding (`components/onboarding/OnboardingStep2UserType.tsx`) ma non salvato sull'azienda.
- **Punto 4.** Il Quaderno legge le concimazioni senza tipo, N-P-K e operatore (`services/campaignNotebookService.ts:14`), che nel database ci sono. Non esiste nessuna fonte idrica. `watering_logs` e `harvest_logs` non hanno `user_id`: la loro regola di accesso è per orto.
- **Punto 5.** I controlli scattano solo dal planner (`20261208181000_notebook_treatments.sql:62`). Gli inserimenti a mano non hanno operatore né macchina strutturati: `registerTreatment` scrive un nome libero e nessuna macchina. Sono tre percorsi: `services/unifiedOperationsService.ts:554`, `services/treatmentRegistryService.ts:33` e `app/api/treatments/route.ts:112`.
- **Punto 6.** Oggi esiste solo `method = 'seed'`. Non c'è alcun «oggetto trattato».

## Correzioni proposte al piano

| Voce | Correzione |
|---|---|
| Prima di Q1 | Migrazione piccola: `search_path` della funzione trigger e trigger `BEFORE UPDATE` ricreato in modo autonomo. |
| Q1.1 | Far fissare `created_at` dal trigger nel ramo `INSERT`. |
| R1.2 | «In scadenza» calcolato dai piani non registrati, non dal registro. |
| Q1.6 | Fatta. Estendere l'elenco alle altre fonti del Quaderno. |
| Q1.7 | Non eseguire così com'è. Dipende dalla decisione dell'utente (vedi sotto). |
| Q1.8 | Definire cosa rende possibile l'eliminazione dopo l'archiviazione. Con `RESTRICT`, niente. |
| R1.5 | Estenderla alle concimazioni, irrigazioni e lavorazioni se devono essere conservate. |
| Q3.7 | Prima selettori e campi snapshot nei tre percorsi di inserimento a mano, poi la funzione unica. |
| Database di prova | Per la modifica alle chiavi esterne usare una copia schema-only di produzione, non una ricostruzione dalle migrazioni. |

## Decisioni aperte (dell'utente)

1. **Orto con registro: bloccare oppure conservare e staccare.**
   - Staccare: è ciò che il repo fa per semi e raccolti e corrisponde a chi cambia stagione. Richiede le tre modifiche e la vista d'archivio.
   - Bloccare: nessuna migrazione, solo un messaggio chiaro nei due pulsanti. L'utente resta con orti che non può eliminare.
2. **Account.** Restare sul blocco attuale e non mettere `RESTRICT` su `user_id`, finché non esiste una procedura di chiusura che gestisca la conservazione.
3. **Concimazioni, irrigazioni e lavorazioni** vanno conservate come i trattamenti?
4. **PR #178:** correggere il piano prima che Codex parta. Se deve leggerlo dal suo ramo nuovo, i documenti devono prima arrivare su `main`.

## Cosa non è verificato

- La produzione: le due verifiche qui sopra spettano all'utente. Nessuna credenziale di produzione era disponibile in questa sessione.
- Lo schema di produzione: può avere altri trigger o vincoli che il database di prova non ha.
- I termini di 30 giorni e la proroga al 31 gennaio: EUR-Lex non ha restituito il testo. La proroga dell'obbligo all'1/1/2027 è confermata da fonti di categoria. Tenerli configurabili, come fa il piano, è corretto.

## Riproduzione

Gli script sono in `/tmp` e spariscono al riavvio della macchina: `build_slice.sh`, `prove_q17.sql`, `apply.log` (migrazioni fallite), `prova.log` (esito finale).

1. Copiare `supabase/` di `main` in una cartella a parte. Nel `config.toml`: project id `ortomio-prova-q17`, api 56421, database 56422, shadow 56420, e `enabled = false` per studio, inbucket, analytics, edge_runtime e `[db.migrations]`.
2. `supabase start`, poi `./build_slice.sh`. Le sei riparazioni applicano, nell'ordine: le colonne `role` e `is_superadmin` di `profiles` (righe 8–10 di `p1_admin_role_columns`), `p7_regulatory_exports_admin`, `p8_rollout_observability`, le righe 79–82 di `row_operation_registers`, le righe 66–87 di `p3_core_persistence`, `notebook_revisions`.
3. `psql postgresql://postgres:postgres@127.0.0.1:56422/postgres -X -f prove_q17.sql`.
4. `supabase stop --no-backup`.

Le porte predefinite del repo sono occupate da altri stack Supabase sulla macchina: non usarle.

## Da non fare

- Non applicare migrazioni a produzione: le applica l'utente.
- Non cambiare ramo nella cartella condivisa.
- Non toccare `services/sian/`.
- Non dichiarare conformità.

## Skill

- `adversarial-review` (in `.claude/skills/` del progetto): per la migrazione rivista di Q1.7 e per il diff della PR.
