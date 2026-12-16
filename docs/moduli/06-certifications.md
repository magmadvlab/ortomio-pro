# 06 Certificazioni

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m06) · [Manuale utente](../manual/04-certifications.md)

**Obiettivo** — Schede biologico e stato degli altri percorsi. Percorso `/app/certifications`.

**Dati da confrontare** — bio_certifications e bio_certifications_with_readiness.

## Prove completate in locale

- [x] 06.1 Verificata apertura del biologico con dati del database e censiti i percorsi incompleti. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 06.2 Salvare e rinnovare una scheda biologica con scadenza, controllare data e storico in seconda sessione.
- [x] 06.3 Completare GlobalG.A.P., SQNPI e GRASP con campi, allegati e stato per ciascun percorso, poi ripetere rinnovo e rilettura.
- [x] 06.4 Verificare documento scaduto, allegato mancante e diniego di lettura diretta da un altro account.
- [ ] 06.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 06.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se la scheda è incompleta, confronta record e vista di riepilogo. Per GlobalG.A.P. consulta il servizio dedicato.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 06.2 | 12 dicembre 2026 · locale · PR #193 | BIO sintetico TEST-193 con scadenza 2026 riletto e rinnovato come TEST-193-R fino al 2027. Download delle due versioni del PDF in seconda sessione. | Prova superata |
| 06.3 | 12 dicembre 2026 · locale · PR #193 | Archivio documentale privato comune ai quattro percorsi. In Chrome titolo, validità e rinnovo, otto PDF riaperti byte per byte dopo nuovo login. Nessuna attestazione ufficiale. | Prova superata |
| 06.4 | 12 dicembre 2026 · locale · PR #193 | Documento 2025 marcato scaduto, invio senza PDF bloccato. Altro account di collaudo senza accesso alle otto copie da API e Storage. Storage locale separato per la prova. | Prova superata |
| 06.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Certificazioni, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. Confronto documentale facoltativo per profilo. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

14 dicembre 2026 · base bbbe76db, prova locale superata per controllo del riferimento e della validità dei documenti. [Limiti e prove delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

14 dicembre 2026 · base bbbe76db, SQL locale. Due organizzazioni attive isolate, catalogo condiviso fra due orti della stessa azienda, blocco alla sospensione e recupero alla riattivazione verificati.

14 dicembre 2026 · base 95cc1cf1, notebookProductionDispatches.sql locale superato su attestazione mancante, sospesa, riattivata, altro lotto, altra denominazione, scadenza, doppio invio e isolamento.

14 dicembre 2026 · base b997c938. ID 16 e 34, confronto locale sui registri IFA Smart FV v6.0 e SQNPI Umbria 2026. Due PDF verificati separatamente in notebookTechnicalReview. Restano esterni il giudizio dell’organismo, le altre edizioni e gli audit completi.

14 dicembre 2026 · base 92457544, ID 26. Prova locale superata per selezione del disciplinare, territorio, coltura, periodo, fonte e deroga sul melo 2026 in Piemonte ed Emilia-Romagna. La verifica numerica è circoscritta alla scheda standard azoto.

14 dicembre 2026 · base 898710ec, ID 25. 27/27 prove locali in notebookTechnicalReview. ECO 2–5 con esiti distinti per dichiarazione e prova documentale sulla particella. La presenza dei documenti non ne dimostra il contenuto.

14 dicembre 2026 · base a6cf4ced, ID 32. Confronto in PDF dei nove standard BCAA e undici CGO con le istruzioni AGEA 78/2026 e quattro voci di supporto interne. 28/28 test locali del file notebookTechnicalReview superati.

14 dicembre 2026 · base df913560. ID 31 e 35, confronto locale con schede Emilia-Romagna 2021 e 2022 e tre modelli CCPB scelti esplicitamente. 31/31 prove mirate superate. Verifica documentale separata dalla convalida dell’organismo.

14 dicembre 2026 · base 585cefe4, ID 28. Riscontro puntuale su estratti datati nazionali ed elenchi UE. 32/32 test mirati locali superati. Resta fuori copertura la verifica generale per date e formulati privi di estratti.

14 dicembre 2026 · base 3c8a0313, ID 28. Verificato il confronto BIO con elenchi datati per i casi descritti nel verbale. 17.763 registrazioni fitosanitarie in transazione locale, 1.778 iscrizioni nei tre aggiornamenti fertilizzanti. Nessuna estensione automatica ad altre date, categorie o formulazioni.

14 dicembre 2026 · base 91d79cdc. Per 31 e 35 controllati date della prova ed eventi multipli. Prove sul periodo e sulle ambiguità in notebookTechnicalReview.

14 dicembre 2026 · build locale 1bbfcd16, Chrome e Supabase isolato. Superati il nuovo accesso, la revoca a pagina aperta, l’isolamento fra due utenti e il controllo del contenuto di 13 file. Le RPC del fascicolo e dei modelli usano il database locale. Dati sintetici, meteo simulato. [Verbale](../superpowers/reports/2026-12-14-quaderno-35.md).

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
