# Ripetere l’audit del Quaderno

**Base 2603bbf3 · 16 dicembre 2026 · Chrome, Next.js e Supabase isolato**

[Verbale e piano](README.md) · [Matrice con gli esiti](matrice.csv)

Le righe A01–A100 sono verifiche dirette delle funzioni. I prefissi ORT, BIO, VIT, ZOO, REG e COO identificano i 15 controlli ripetuti in ciascuna campagna. Le righe E001–E152 conservano l’ordine e il titolo dei test nel TAP della selezione di regressione. Il profilo A indica l’area di rischio esaminata, senza implicare una corrispondenza tra le colture degli esempi e le autorizzazioni reali.

## Ripetizione dopo le correzioni

Sulla revisione R1–R4 usare la migrazione 20261216123000 e i comandi seguenti. La prova mirata è stata convertita in modulo ES mantenendo gli stessi 100 scenari e gli stessi valori attesi. Eseguire anche il controllo dei PDF con pdftotext disponibile nel PATH.

- `node --import tsx scripts/audit/notebook-risks.mjs` · esito 0, 100 su 100.
- `node scripts/audit/notebook-farms.mjs` · esito 0, 90 su 90. Con stampa del dettaglio attivata per REG ciascuna quota compare una volta.
- `node scripts/audit/notebook-controls.mjs` · esito 0. Le quattro riproduzioni in Chrome ora richiedono le risposte corrette, i salvataggi reali e i controlli di appartenenza nel database locale.
- Selezione di regressione in fondo alla pagina · esito 0, 152 su 152.
- `node --conditions=react-server --import tsx --test __tests__/precision-hub/campaignSafeguards.test.ts` · esito 0, quattro test aggiuntivi. `npm run test:release` · esito finale 0, 888 su 888.

Le sezioni successive conservano il protocollo originario e i comandi della prima esecuzione. Il precedente file .cjs è sostituito dal modulo .mjs indicato sopra.

## Preparazione locale

Usare un database Supabase sacrificabile con migrazioni e dati sintetici notebook_browser. Configurare una build locale Next.js corrispondente. Non usare dati o credenziali di produzione. Le prove farm e controls scrivono profili fittizi, operazioni e documenti nel database di prova, con nuovi identificativi a ogni esecuzione. Impostare AUDIT_DIR su una cartella temporanea nuova e scrivibile. Conservare il percorso fino a fine prova. I file JSON, CSV e PDF delle singole aziende rimangono in quella cartella.

I due script browser richiedono NOTEBOOK_TEST_ORIGIN e NEXT_PUBLIC_SUPABASE_URL su 127.0.0.1, le chiavi locali NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY e NOTEBOOK_TEST_PASSWORD della fixture. La chiave di servizio prepara i dati sintetici. Le operazioni oggetto di verifica usano le sessioni dei profili 1 e 4. Eseguire ogni comando separatamente dalla radice con zsh. Annotare anche i comandi che restituiscono 1.

## Modulo 04 · Registro e controlli tecnici

Dipendenze in uscita verso Quaderno, controllo nitrati, confronto tecnico e stampe. Per ripetere la ricerca dei componenti eseguire `rg -n 'harvestWarnings|notebookNitrateControl|technicalReview|partialAreaText' app/app/quaderno components/quaderno services`.

- `node --require tsx/cjs scripts/audit/notebook-risks.cjs` ha restituito **1**. Le nove differenze attese sulla base sono A06, A28, A29, A31, A42–A45 e A50. Il risultato è in risks.json. Verificare anche la correttezza dei valori numerici e degli stati incerti prima di accettare una correzione.
- `node scripts/audit/notebook-farms.mjs` ha restituito **0**. Rilegge le operazioni, registra le uscite e confronta le esportazioni. Verificare anche i sei PDF con pdftotext e cercare TEST- seguito dalla sigla di ciascuna azienda.
- `node scripts/audit/notebook-controls.mjs` ha restituito **1**. Usa REG.json prodotto dal comando precedente per R3 e tre orti aggiuntivi per gli altri casi. In controls.json conserva i messaggi mostrati. L’uscita 1 segnala le quattro riproduzioni sulla base. La scomparsa di un messaggio non basta per concludere che la risposta sia corretta. Ripetere le verifiche positive del verbale.

## Moduli 02, 05 e 06 · Diario, esportazioni e verifiche documentali

La campagna, i filtri temporali e gli identificativi dell’operazione alimentano le stampe, gli indici delle evidenze e le viste di verifica. Per identificare gli utilizzi eseguire `rg -n 'campaignNotebookService|evidenceIndex|notebookTechnicalReview' services app components/quaderno`.

Il comando seguente ha restituito **0** con 152 test superati e nessuna esclusione. Per la copertura tra moduli ripetere anche le sei campagne e le prove mirate.

```sh
node --conditions=react-server --import tsx --test --test-reporter=tap __tests__/precision-hub/{notebook*,qdcaCompliance,seasonMemory,treatmentRegistration,treatmentPlannerConcurrency}.test.ts
```

Nessuna notifica, firma, pubblicazione o trasmissione al SIAN fa parte dei test. La ripetizione del collaudo va accompagnata da una verifica delle fonti applicabili alla campagna e al territorio interessati.
