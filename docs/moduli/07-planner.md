# 07 Planner AI

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m07) · [Manuale utente](../manual/09-planner-ai-chat.md)

**Obiettivo** — Piano e attività. Percorso `/app/planner`.

**Dati da confrontare** — Attività del terreno tramite createTask, updateTask e getTasks nella pagina.

## Prove completate in locale

- [x] 07.1 Verificata apertura della pagina con intestazione Centrale Operativa. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 07.2 Generare una proposta per un ciclo noto, controllare rotazione, date e terreno, correggere una data prima della conferma.
- [x] 07.3 Confermare due volte e confrontare elenco e calendario in altra sessione, una sola attività per elemento.
- [ ] 07.4 Provare servizio AI indisponibile e salvataggio parziale, mostrare gli elementi da riprovare senza duplicare gli altri.
- [ ] 07.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 07.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se il piano esiste ma manca in calendario verifica il salvataggio nella pagina e confronta gli ID delle attività rilette.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 07.3 | 12 dicembre 2026 · locale · PR #193 | Smart Planner manuale. Doppio clic su Programma, una riga QA-P193. Per QA-P193-R risposta 201 interrotta e ritentata, conflitto 23505 riconciliato. Nuovo login Chrome, entrambe una sola volta in elenco e calendario del 14 dicembre. Aggiungi Task propone il 14. | Prova superata |
| 07.4 | 12 dicembre 2026 · locale · PR #193 | Recupero dopo risposta persa verificato per singola attività. Da provare generazione AI assente e lotto parziale. | Parziale |
