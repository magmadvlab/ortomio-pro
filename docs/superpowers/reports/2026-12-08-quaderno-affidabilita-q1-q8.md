# Quaderno di campagna · Esito tecnico intermedio Q1–Q8

8 dicembre 2026 · [PR #180](https://github.com/magmadvlab/ortomio-pro/pull/180) · Base di lavoro `9ca34ce5` · [Piano](../plans/2026-12-08-quaderno-affidabilita-q1-q8.md) · [Specifica e fonti](../specs/2026-12-08-quaderno-affidabilita-q1-q8.md)

**Decisione di rilascio** — Mantenere la PR in bozza. Sono disponibili prove locali e una prima implementazione. Restano aperte le verifiche di staging, di campo e di applicabilità delle regole. Nessuna attestazione di conformità o trasmissione ufficiale.

## Copertura verificabile nel ramo

| Parte | Cosa provare | Limiti e prossima prova |
|---|---|---|
| S0–S1 | Storico delle sette fonti, vincolo di proprietà, controllo della versione e della ripetizione delle integrazioni. La prima integrazione di un evento preesistente ne salva il contenuto disponibile. | Verificare su schema reale le colonne dei concimi, i ruoli e i percorsi locali e cloud. Mancano recupero massivo del pregresso e verifica transazionale con il magazzino su tutti i percorsi. |
| Q1 | In Controlli importare due volte lo stesso modello e poi cambiare la dose mantenendo l’ID. Attesi un inserimento, un duplicato e un conflitto. Annotazione e conversione sono distinte dalla scrittura sul server. | Solo trattamenti su superfici agricole, CSV o primo foglio XLSX, date testuali, massimo 500 righe e 2 MiB. Conferma per riga e nessuno scarico di magazzino. La raccolta nella stessa area suggerisce una verifica. Confermare coltura e termini applicabili. |
| Q2 | Aprire Dati integrativi e storico. Confrontare quantità di prodotto, area, porzione, riferimenti PAC, catastali o GPS ed export v2. | Le informazioni mancanti o incerte richiedono controllo. Verificare etichette, orari e BBCH per singolo impiego. Nessuna attribuzione certa del contesto storico mancante. |
| Q3 | Integrare concime e irrigazione con titoli, base del fosforo, fonte idrica e ID della concimazione collegata. | I dati integrativi si inseriscono dal Quaderno. Completare l’inserimento nei moduli di origine e verificare la corrispondenza tra i dati dei due archivi. |
| Q4 | Allegare un documento privato, sostituirlo con motivazione, rileggere entrambe le versioni. Selezionare i trattamenti visibili al committente. | PDF, PNG e JPEG fino a 4 MiB. Riferimenti testuali, accesso del titolare e link limitati a 1.000 trattamenti. Restano da provare Storage, revoca concorrente e incarichi multiutente. Nessuna sottoscrizione elettronica. |
| Q5 | In Export confrontare v1 e v2, scaricare la copia privata ZIP di tutte le campagne. Controllare le impronte SHA-256 in `indice.json` e quelle dei documenti in `documents.json`. | Lo ZIP comprende PDF, CSV, JSON, storico, rettifiche, importazioni, pratiche e metadati. Scaricare e salvare a parte gli originali dal fascicolo. Oltre 4 MiB lo ZIP viene rifiutato. Concordare tempi di recupero e perdita tollerabile. |
| Q6–Q7 | In Controlli aprire una pratica, inserire profilo, territorio, comunicazione e parcelle. Confrontare prato e BCAA 6 per AGEA 2026, quindi cambiare campagna. | `rules/notebook-coverage.json` contiene due riferimenti, nessuna decisione regionale. Esito da verificare. Acquisire gli allegati 4 e 5, risolvere la finestra BCAA 6 e validare le regole territoriali prima di automatizzare gli esiti. |
| Q8 | Consultare l’inventario delle dieci sezioni storiche. Verificare che il registro funzioni con canale SIAN disattivato. | Servono tracciato vigente, deleghe, accreditamento, ambiente di prova, gestione degli scarti e ricevute. Nessun invio al SIAN. |

## Prove locali

- Build Next.js completata con 186 pagine, TypeScript ed ESLint sui file modificati senza segnalazioni. Il lint complessivo riporta 631 avvisi e zero errori. Superati 13 test documentali e il controllo di sincronizzazione dei 47 capitoli.

- `npm run test:app` ha eseguito 607 test con esito positivo. La suite comprende controlli sul modello di importazione, sui calcoli, sull’inventario e sulla copia ZIP.
- PostgreSQL 18 isolato, schema di base parziale, dati sintetici e tabelle Storage simulate. Eseguite le quattro migrazioni successive a `20261209002000` e gli script `notebookArchive.sql`, `notebookRevisions.sql`, `p7_sql_assertions.sql` e `notebookReliability.sql` nelle cartelle `__tests__/precision-hub` e `__tests__/regulatory-exports-admin`.
- Ripristino del dump in un secondo database. Per l’orto di prova con 502 trattamenti e 504 voci di storico, confronto identico della copia privata prima e dopo. Prova separata della prima integrazione di una voce preesistente. I file binari di Storage restano da ripristinare.
- Browser a 390 e 1.400 pixel con sessione e risposte Supabase simulate. Verificati anteprima XLSX, fascicolo, integrazioni, controlli e selezione dello schema v2.

## Passaggio a staging

1. Identificare un progetto di prova distinto dalla produzione. Al controllo era visibile solo `main` con stato `MIGRATIONS_FAILED`. Acquisire i log e confrontare lo schema con il registro delle migrazioni prima di attribuire una causa o riprovare.
2. Salvare database e oggetti Storage separatamente. Annotare revisione del codice, versioni, conteggi iniziali e percorso di recupero. Verificare i prerequisiti da `20261208090000` a `20261208190000` e le sette versioni elencate in S0.2.
3. Applicare solo le versioni mancanti, nell’ordine [storico e documenti](../../../supabase/migrations/20261209003000_notebook_history.sql), [importazioni](../../../supabase/migrations/20261209004000_notebook_import.sql), [pratiche](../../../supabase/migrations/20261209005000_notebook_cases.sql), [copia privata](../../../supabase/migrations/20261209006000_notebook_copy.sql). In caso di errore fermarsi alla versione interessata e conservare dati e log.
4. Ripetere i quattro script su copia isolata, poi usare due account reali di prova e un browser anonimo. Verificare isolamento anche chiamando direttamente API e Storage, orto archiviato, tentativi simultanei, revoca, allegati sostituiti, date e conteggi per fonte. Ripristinare anche i file e confrontare le impronte.
5. Compilare la [checklist con agronomi e CAA](../../quaderno/QDCA_VALIDAZIONE_CAMPO.md). Annotare prove, scarti e ripetizioni per ciascun punto V1–V4 del piano. In caso di regressione mantenere leggibili le copie esistenti ed evitare la cancellazione delle tabelle di storico.
