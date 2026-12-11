# 01 — Fonti normative: il registro dei trattamenti (quaderno di campagna)

Data: 8 dicembre 2026 · Ruolo: analista normativo · Uso: base di ogni affermazione della campagna.
Questa scheda non è un parere legale. Ogni azienda verifica con il proprio CAA o consulente.

## A. Fatti verificati (con fonte)

| # | Fatto | Fonte |
|---|---|---|
| F1 | Gli utilizzatori professionali tengono, per almeno tre anni, registri dei prodotti fitosanitari che utilizzano. | Reg. (CE) 1107/2009, art. 67, par. 1 |
| F2 | Contenuto e formato elettronico dei registri sono definiti a livello UE. | Reg. di esecuzione (UE) 2023/564, modificato dal Reg. di esecuzione (UE) 2025/2203 (citati nel DM 30/12/2025) |
| F3 | **In Italia i registri per gli utilizzi dei prodotti fitosanitari sono obbligatoriamente convertiti nel formato elettronico prescritto entro il 31 dicembre 2026.** | DM MASAF 30 dicembre 2025, art. 1 — GU Serie generale n. 94 del 23 aprile 2026, p. 9–10 |
| F4 | Il registro dei trattamenti è chiamato espressamente «quaderno di campagna». Per la condizionalità l'azienda deve garantirne disponibilità, conformità e aggiornamento, insieme alle fatture d'acquisto dei fitosanitari degli ultimi tre anni. | DM MASAF 17 giugno 2026, Allegato 1, CGO 7 (Reg. CE 1107/2009, art. 55) — GU n. 172 del 27 luglio 2026, p. 83–84 |
| F5 | Il registro va conservato almeno per i tre anni successivi a quello degli interventi annotati. | Idem, p. 84 |
| F6 | Contenuto minimo: elenco cronologico dei trattamenti per coltura; prodotto e quantità; superficie trattata; avversità; date, fasi fenologiche e informazioni utili a verificare le prescrizioni dell'etichetta. | Idem, p. 84 |
| F7 | Il registro va aggiornato entro il periodo della raccolta e comunque **al più tardi entro trenta giorni** dall'esecuzione del trattamento. | Idem, p. 84 |
| F8 | Se tratta un contoterzista, l'azienda conserva la sua scheda trattamento oppure il contoterzista annota e controfirma sul registro aziendale. | Idem, p. 84 |
| F9 | La presenza del registro aggiornato è un obbligo diretto del CGO 5; la sua assenza o non conformità ha conseguenze anche per il CGO 7. | Idem, p. 84 |
| F10 | Ai beneficiari PAC inadempienti si applicano le sanzioni amministrative dell'art. 8 del d.lgs. 42/2023 (riduzioni dei pagamenti). | DM 17/6/2026, art. 3 — GU n. 172/2026, p. 53 |
| F11 | Le date di regolazione/taratura dell'irroratrice e i volumi usati si registrano su scheda allegata al registro o sul registro stesso. | DM 17/6/2026, Allegato 1, CGO 8 — GU n. 172/2026, p. 86 |
| F12 | Dal 2026 la domanda geospaziale PAC **non** deve più contenere le informazioni sull'uso dei fitosanitari, perché gli agricoltori sono già obbligati a tenere i registri dell'art. 67. Il registro resta la fonte di quei dati. | Reg. di esecuzione (UE) 2026/148, considerando 4 e art. 1, punto 3 (sopprime art. 8, par. 3, lett. f, Reg. 2022/1173) — GU UE L del 22/1/2026, applicabile dal 1/1/2026 |
| F13 | Nei riesami delle «bandierine rosse» del monitoraggio satellitare AMS (BCAA 3 e BCAA 6) il quaderno di campagna è documentazione di supporto; per BCAA 6 le foto vanno **obbligatoriamente accompagnate** dal quaderno con date di semina, emergenza e raccolta. | AGEA, Istruzioni operative n. 121/2026 (prot. 0100654 del 4/12/2026), §15.2.5, p. 47–48 |
| F14 | Esenzioni condizionalità: aziende con superficie ammissibile ≤ 10 ha esenti da controlli e sanzioni di condizionalità (art. 83 Reg. 2021/2116). **Non** esenta dall'obbligo del registro (F1, F3), che deriva dalla normativa fitosanitaria. | DM 17/6/2026, art. 6, c. 4 — GU n. 172/2026, p. 55 |

## B. Cosa fa OrtoMio (verificato nel codice e nel manuale)

| Funzione | Fonte |
|---|---|
| Quaderno di campagna per orto e anno: semine, irrigazioni, trattamenti, raccolte, lavorazioni; **maturità beta**, piano PRO, account cloud | `config/capabilities.ts` (id `quaderno`), `public/docs/manual/47-quaderno-campagna.md` |
| Collega CUAA e appezzamenti, anche da CSV | manuale 47, §Preparare la prima registrazione |
| Trattamento registrato una volta: data e ora, superficie, coltura ed EPPO, avversità, BBCH, prodotto e n. di autorizzazione, dose, operatore e patentino, attrezzatura | manuale 47, §Dal piano al trattamento |
| Catalogo fitosanitari del Ministero della Salute | manuale 16; PR #175 |
| Macchinari con data dell'ultima taratura | manuale 47, punto 4 |
| Controlli dei dati mancanti e delle raccolte in intervallo di carenza | manuale 47, §Verificare gli avvisi |
| Rettifiche e annullamenti con motivo; storico delle versioni; nessuna cancellazione automatica | manuale 47 §Rettificare; manuale 23 §Conservazione |
| Export Quaderno o Registro fitosanitario in CSV, PDF, JSON (`ortomio-notebook-v1`, formato interno) | manuale 23 §Quaderno e registro fitosanitario |

## C. Cosa OrtoMio NON fa (va detto quando serve)

- Non invia dati al SIAN né ad AGEA (interfaccia disattivata, `services/sian/sianGateway.ts`).
- Non certifica la conformità del registro; non sostituisce CAA, consulente o il giudizio professionale.
- Il tracciato JSON è interno: il formato da consegnare si concorda con il CAA.
- Nessuna dichiarazione di aderenza formale al tracciato del Reg. 2023/564 senza verifica specialistica (spec `2026-12-08-quaderno-campagna-2027.md`, Non-obiettivi).

## D. Ipotesi da validare

- I1: molte aziende tengono ancora il registro su carta o Excel. (Nessun dato: non citare percentuali.)
- I2: i CAA accettano un PDF/CSV come base per il caricamento. (Da chiedere ai CAA partner.)
- I3: la scadenza del 31/12/2026 è poco conosciuta dalle aziende piccole. (Verificare nei colloqui.)

## E. Raccomandazioni

- R1: nel copy citare sempre l'atto («DM 30 dicembre 2025») accanto alla scadenza.
- R2: dire «ti aiuta a tenere il registro» e mai «sei in regola» o «conforme».
- R3: dal 1/1/2027 passare al messaggio «è già obbligatorio: il registro va aggiornato entro 30 giorni».
- R4: messaggio secondario per i beneficiari PAC: il quaderno serve anche nei riesami AMS (F13).
