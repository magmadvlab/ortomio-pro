# 07 Planner AI

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m07) · [Manuale utente](../manual/09-planner-ai-chat.md)

**Obiettivo** — Piano e attività. Percorso `/app/planner`.

**Dati da confrontare** — Attività del terreno tramite createTask, updateTask e getTasks nella pagina.

## Prove completate in locale

- [x] 07.1 Verificata apertura della pagina con intestazione Centrale Operativa. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 07.2 Generare una proposta per un ciclo noto, controllare rotazione, date e terreno, correggere una data prima della conferma.
- [x] 07.3 Confermare due volte e confrontare elenco e calendario in altra sessione, una sola attività per elemento.
- [x] 07.4 Provare servizio AI indisponibile e salvataggio parziale, mostrare gli elementi da riprovare senza duplicare gli altri.
- [ ] 07.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 07.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se il piano esiste ma manca in calendario verifica il salvataggio nella pagina e confronta gli ID delle attività rilette.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 07.3 | 12 dicembre 2026 · locale · PR #193 | Smart Planner manuale. Doppio clic su Programma, una riga QA-P193. Per QA-P193-R risposta 201 interrotta e ritentata, conflitto 23505 riconciliato. Nuovo login Chrome, entrambe una sola volta in elenco e calendario del 14 dicembre. Aggiungi Task propone il 14. | Prova superata |
| 07.4 | 12 dicembre 2026 · locale · PR #193 | Recupero dopo risposta persa verificato per singola attività. Da provare generazione AI assente e lotto parziale. | Parziale |
| 07.2 | 12 dicembre 2026 · locale · PR #193 | Ciclo sintetico ROTATION_PLAN generato in Supabase locale per QA limiti 193, pisello dopo pomodoro. In Chrome corretta la semina dal 15 al 16 dicembre, mantenuto il 18. Seconda sessione con entrambe in elenco e calendario. Non prova la qualità del generatore esterno. | Prova superata |
| 07.4 | 12 dicembre 2026 · locale · PR #193 | Richiesta suggerimenti interrotta, mostrato Riprova. Errore SQL nella seconda attività, rollback totale. Ritentativo dopo perdita della risposta, due ID invariati e nessun duplicato. Test supabase/tests/planner_batch_retry.sql. | Prova superata |
| 07.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Planner, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
