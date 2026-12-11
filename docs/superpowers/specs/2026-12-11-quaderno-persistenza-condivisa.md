# Quaderno 2027 — Specifica persistenza condivisa
Data: 2026-12-11. Stato: proposta da implementare. Base: PR #184, merge 3cbeb36b7b9d6841e17193d6eb2a525ca188ba96.
## Evidenze
NotebookCadastre.tsx e CycleReferences.tsx scrivono localStorage; HomogeneousPlanAreas.tsx mantiene fertilizzazione locale e irrigazione ibrida. productionCycleStorage.ts e ProductionUnitCycles.tsx usano notebook_production_cycles e notebook_delivery_sites; useNotebookMonitoring.ts importa record legacy. useNotebookMaterials/useSeedStock/useSeedlingStock richiedono flag supabase; useFertilizerStock usa cloud salvo browser. Verificare configurazione effettiva senza accedere a produzione. Le policy delle migrazioni 20261209232000/233000/234000 sono owner-based.
## Requisiti
R1 Supabase fonte autorevole per registrazioni; browser solo cache, bozze, coda e backup legacy. Errori remoti non devono produrre falsi successi locali.
R2 Riutilizzare farm registry, gardens, farm_parcels, cicli e programmi. Prima di introdurre farm_id o membership verificare schema e autorizzazioni esistenti; non ampliare accesso implicitamente. RLS e RPC verificano identità, ruolo, orto attivo e appartenenza di tutti i riferimenti; negare cross-tenant anche con UUID noti. Lettura archiviati secondo policy esistente.
R3 Catasto: identità normalizzata comune/Belfiore, foglio, particella, sezione, subalterno; assegnazioni a cicli senza duplicare cicli. Vincoli transazionali su superfici positive e sovrapposizioni; serializzare modifiche concorrenti. Conservare riferimenti storici.
R4 Rotazioni: prospetti per campagna e criterio, riferimenti ai cicli e alle assegnazioni condivise; aggiornamento idempotente o revisione esplicita.
R5 Fertilizzazione: aree e collegamenti ai cicli, piano comune, coltura, campagna, dati dichiarati suolo/impianto. Nessun movimento di magazzino generato dal piano.
R6 Importazione: inventario chiavi per account/orto/campagna, snapshot originale con checksum, dry run, mappatura UUID legacy -> canonico, conflitti espliciti, record invalidi in quarantena. Mai sovrascrivere divergenze automaticamente. Idempotenza server per tenant e sorgente; transazione per aggregato; verifica rilettura prima di marcare completato. Conservare backup protetto; non cancellare dati browser automaticamente. Importazione da ogni postazione di origine; nessuna promessa di recupero da browser non disponibili.
R7 Magazzini: distinguere movimenti già contabilizzati da quelli pendenti; mantenere riferimenti operazioni e lotti; verificare saldo per prodotto/unità, evitare doppio scarico. Attivare cloud solo dopo riconciliazione. Riutilizzare RPC esistenti.
R8 Stampe, export, controlli e navigazione devono leggere la fonte condivisa. Documenti multi-orto richiedono verifica del modello aziendale.
R9 Concorrenza: vincoli DB, idempotency key stabile, revisioni o confronto versione, rollback atomico; nessun last-write-wins implicito.
## Accettazione
Due browser e due utenti autorizzati; due aziende isolate; ruolo sola lettura; orto archiviato; replay 3 volte; rete interrotta; conflitto UUID e identità naturale; FK cross-tenant; superfici concorrenti; saldi invariati; PDF coerenti; campagne storiche preservate. Test SQL su PostgreSQL/Supabase isolato, unitari e build. Nessun accesso o modifica DB produzione, nessun merge/deploy automatico. Eventuale staging solo se esplicitamente isolato.
## Fonti
docs/superpowers/plans/2026-12-09-quaderno-macrovoci.md; PR #184; componenti e migrazioni citati sopra.

Il verbale P0 identifica ruoli, assegnazioni e titolarità già presenti. L’accesso condiviso richiede una delega verificata per ciascun orto.
