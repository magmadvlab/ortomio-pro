# 01 Lavorazioni

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m01) · [Manuale utente](../manual/17-mechanical-operations.md)

**Obiettivo** — Registro e costi. Percorso `/app/mechanical-work`.

**Dati da confrontare** — mechanical_work_register.

## Prove completate in locale

- [x] 01.1 Rilette due arature per 250 m² totali dopo nuovo accesso. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 01.2 Corretto il costo da 35 a 38 € e verificata la durata di 50 minuti nel Diario. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 01.3 Verificata eliminazione SQL di una riga con rollback. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 01.4 Eliminare una sola aratura dal browser e verificare che rimangano 125 m² anche nel Diario.
- [x] 01.5 Tentare modifica ed eliminazione su annata chiusa e azienda archiviata, verificando che dati e costi restino invariati.
- [x] 01.6 Salvare costo zero e distinguere il valore dal costo non inserito.
- [ ] 01.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 01.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se manca un lavoro nel Diario, cerca prima il suo ID nel registro del terreno e confronta data e durata con la scheda 02.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 01.6 | 12 dicembre 2026 · Chrome e Supabase locale · 2665e5d0 | Campo inizialmente vuoto, salvato 0 e riletto €0.00 nel registro e 0 nel modulo con nuovo accesso. Seconda aratura invariata a 38 €. | Prova superata |
| 01.4 | 12 dicembre 2026 · Chrome e Supabase locale · 2665e5d0 | Eliminata solo QA Lavorazioni. Dopo nuovo accesso restano una aratura di 125 m² e 50 minuti in entrambi i registri e 38 € in Lavorazioni. | Prova superata |
| 01.5 | 12 dicembre 2026 · Chrome e Supabase locale · 2c598ecc | Bloccate modifica da 38 a 99 € ed eliminazione da scheda già aperta sia con annata chiusa sia su terreno archiviato. Invariati 125 m², 50 minuti e 38 €. | [Prova SQL](../../supabase/tests/mechanical_campaign_locks.sql) e [verbale](../COLLAUDO-MODULI.md) |
| 01.6 | 12 dicembre 2026 · altra sessione Chrome · 2c598ecc | Diario e registro allineati prima a 0 €, poi a 38 €. | Verifica visiva e automatica |
| 01.V | 12 dicembre 2026 · PR #193 | Accesso preview con SSO, controllo Supabase Preview saltato. | In attesa di ambiente isolato verificabile |
| 01.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Lavorazioni, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. Tariffe e scadenze delle attrezzature. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
