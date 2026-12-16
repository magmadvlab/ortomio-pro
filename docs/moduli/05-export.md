# 05 Export

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m05) · [Manuale utente](../manual/23-export-system.md)

**Obiettivo** — File e registri regionali. Percorso `/app/export`.

**Dati da confrontare** — Intervallo, garden_id, profilo, movimenti e superficie effettiva.

## Prove completate in locale

- [x] 05.1 Verificata risposta CSV del Quaderno con 10 righe nel registro di audit. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`
- [x] 05.2 Riaperto PDF SRA01 e verificati 1 ha e 4 kg prima dello storno e solo 3, 5 e 7 kg attivi dopo. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`

## Criteri di accettazione

- [x] 05.3 Riaprire CSV, JSON, PDF e archivio ZIP sullo stesso periodo e confrontare ID e totali dove previsti, senza perdere le date limite.
- [x] 05.4 Controllare checksum, periodo vuoto e richiesta da altro account senza esposizione di dati.
- [x] 05.5 Confrontare Misura 10 e SRA01 con i modelli regionali applicabili e registrare versione e differenze.
- [ ] 05.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 05.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se il PDF e la vista divergono, confronta profilo, date e voided_at. Se mancano righe in tutti i formati verifica la lettura del Quaderno.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 05.3 · 05.R | 16 dicembre 2026 · R1–R4 su 2603bbf3 · Chrome e Supabase locali | Quote presenti una volta nel PDF con dettaglio attivo, CSV e JSON. Verificati avvisi sui reflui e schemi v1 e v2. | [Ricollaudo](../reports/quaderno-audit-2026-12-16/RICOLLAUDO.md) |
| 05.3 · 05.R | 16 dicembre 2026 · 2603bbf3 · Chrome e Supabase locali | Sei confronti JSON, CSV, PDF e diniego a un secondo account. Le quote esportate non sono riconosciute dal confronto tecnico R3. | [Audit di sei aziende](../reports/quaderno-audit-2026-12-16/README.md) |
| 05.3–05.4 | 16 dicembre 2026 · Chrome e Supabase locali · revisione su 07dd3dd9 | T12b e T14d parziali. Due link successivi, revoca, ZIP e originali integri, riesame obbligatorio per chiusura account. | [Prove residue](../reports/QUADERNO_RESIDUI_2026-12-16.md) · Conferma esterna e politica di conservazione da verificare. |
| 05.3–05.4 | 16 dicembre 2026 · Chrome e Supabase locali · v3 su de804b24 | Verifica su due orti, delega revocata, identità aziendale, indice delle analisi e ripristino. | [Esiti e limiti](../reports/QUADERNO_V3_2026-12-16.md) |
| 05.3 | 16 dicembre 2026 · due build locali · 5e9d3c94 | JSON v2 prima e dopo ripristino con 8 righe nel Quaderno e 2 nel registro dell’orto di prova, 4 nel registro scorte separato. PDF e CSV riaperti, verificati 0,006 L, operatori e riferimenti ai campi. | Aperto il controllo della concimazione senza azienda e CUAA. La dicitura Firma presenta un riferimento dichiarato. |
| 05.4 | 16 dicembre 2026 · due Supabase locali · 5e9d3c94 | Impronte dei dati uguali su 286 tabelle e dei 6 documenti originali. Matrice di cinque account identica prima e dopo il ripristino. Confermati isolamento e revoca delle condivisioni. | [Verbale](../reports/QUADERNO_REGRESSIONE_2026-12-16.md) e [prova archivio](../../supabase/tests/notebook_archive_ages.sql). Restano aperti i legami documentali di ispezioni e operazioni generiche. |
| 05.3 | 16 dicembre 2026 · Chrome e Supabase locali · base 5b3df4ba | Periodo 2025–2026. JSON con 9 registrazioni valide e 10 includendo l’annullata. Generati PDF e CSV. Verificati ora della revisione e collegamento nel JSON v2. | ZIP di due orti riletto con indice, inclusa una sezione vuota. Prova locale. |
| 05.4 | 16 dicembre 2026 · Chrome locale e Node · base 5b3df4ba | Verifica delle impronte dei JSON prima dello ZIP. Simulati accesso negato al secondo orto, impronta errata e orto diverso. | [Prova di regressione](../../__tests__/precision-hub/notebookIntegrity.test.ts) superata. Restano da verificare i profili delegati in preview. |
| 05.3 | 12 dicembre 2026 · locale · PR #193 | Aperti CSV, JSON, PDF e ZIP. Sette righe attive 2026 con ID coerenti, 3+5+7 kg e 125 m². ZIP globale con ottava riga annullata esplicitamente marcata, indice verificato. Applicate 20261211123000 e 20261211124000 dopo errore 503. | Prova superata |
| 05.4 | 12 dicembre 2026 · locale · PR #193 | SHA-256 valido per tutti i formati e per i file interni. Periodo 2019 vuoto con zero righe JSON. Altro terreno non autorizzato, 404 su tutti i quattro formati. | Prova superata |
| 05.5 | 12 dicembre 2026 · locale · PR #193 | Confronto documentato nel verbale con DD 217 annualità 2022, DD 99 annualità 2026 e DPI 2026. PDF locali riaperti 2022, 2025 e 2026. Prospetti interni, nessuna attestazione di conformità o invio. | Prova superata |
| 05.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Export, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. CSV, QR privato e documenti delle partite. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

14 dicembre 2026 · base bbbe76db, prova locale superata per prospetti CSV dei materiali. [Limiti e prove delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

14 dicembre 2026 · base 6dfc45cd, qdcaExport e notebookTechnicalReview superati su registro sintetico 2026, tre usi, rettifica ed esclusione o inclusione esplicita degli annullati.

14 dicembre 2026 · base b997c938. ID 16 e 34, confronto locale sui registri IFA Smart FV v6.0 e SQNPI Umbria 2026. Due PDF verificati separatamente in notebookTechnicalReview. Restano esterni il giudizio dell’organismo, le altre edizioni e gli audit completi.

14 dicembre 2026 · base 92457544, ID 26. Prova locale superata per selezione del disciplinare, territorio, coltura, periodo, fonte e deroga sul melo 2026 in Piemonte ed Emilia-Romagna. La verifica numerica è circoscritta alla scheda standard azoto.

14 dicembre 2026 · base 898710ec, ID 25. 27/27 prove locali in notebookTechnicalReview. ECO 2–5 con esiti distinti per dichiarazione e prova documentale sulla particella. La presenza dei documenti non ne dimostra il contenuto.

14 dicembre 2026 · base a6cf4ced, ID 32. Confronto in PDF dei nove standard BCAA e undici CGO con le istruzioni AGEA 78/2026 e quattro voci di supporto interne. 28/28 test locali del file notebookTechnicalReview superati.

14 dicembre 2026 · base df913560. ID 31 e 35, confronto locale con schede Emilia-Romagna 2021 e 2022 e tre modelli CCPB scelti esplicitamente. 31/31 prove mirate superate. Verifica documentale separata dalla convalida dell’organismo.

14 dicembre 2026 · base 91d79cdc. Per 31 e 35 controllati date della prova ed eventi multipli. Prove sul periodo e sulle ambiguità in notebookTechnicalReview.

14 dicembre 2026 · build locale 1bbfcd16, Chrome e Supabase isolato. Superati il nuovo accesso, la revoca a pagina aperta, l’isolamento fra due utenti e il controllo del contenuto di 13 file. Le RPC del fascicolo e dei modelli usano il database locale. Dati sintetici, meteo simulato. [Verbale](../superpowers/reports/2026-12-14-quaderno-35.md).

## 14 dicembre 2026 · PR #197 · Diario v2 su ec0a35c0

- [x] Supabase locale isolato, API CSV e PDF con due utenti. Verificati correzione, doppio invio, annullamento, date limite e storico invariato. CSV su 1.004 eventi. [Verbale](../superpowers/reports/2026-12-14-quaderno-35.md). Collaudo locale.

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
