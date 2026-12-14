# 02 Diario operativo

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m02) · [Manuale utente](../manual/10-activity-registry.md)

**Obiettivo** — Cronologia, note e annullamenti. Percorso `/app/diary`.

**Dati da confrontare** — diary_events e mechanical_work_register.

## Prove completate in locale

- [x] 02.1 Rilette le arature nella cronologia dopo nuovo accesso. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 02.2 Verificato aggiornamento da 45 a 50 minuti su 125 m². [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 02.3 Inserire una nota identificabile, correggerla, annullarla con motivo e controllare lo storico dopo nuovo accesso.
- [x] 02.4 Cambiare azienda e intervallo includendo i due giorni limite, verificare assenza di eventi estranei e duplicati.
- [x] 02.5 Confrontare per ID note ed eventi derivati con il file esportato e indicare nella schermata quali fonti include.
- [ ] 02.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 02.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se la vista e il file differiscono, separa le note manuali dagli eventi derivati e controlla i limiti del periodo.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 02.3 | 12 dicembre 2026 · locale · PR #193 | Nota QA-D193 salvata, corretta e annullata. Dopo nuovo accesso storico con titolo aggiornato e motivo QA storno 193. | Prova superata |
| 02.4 | 12 dicembre 2026 · locale · PR #193 | Due terreni sintetici. Dal 6 al 12 dicembre inclusi entrambi gli estremi, escluso il 5. Filtro raccolti vuoto e nessun dato estraneo al ritorno. | Prova superata |
| 02.5 | 12 dicembre 2026 · locale · PR #193 | Riaperto JSON e confrontati gli ID in ordine con le righe del browser. Nota e aratura prima dello storno, solo aratura dopo. Due note filtrate sul secondo terreno. | Prova superata |
| 02.V · preparazione | 12 dicembre 2026 · locale · PR #193 su 03371973 | Diario, ricerca e apertura a 375 e 1440 px, quattro larghezze, rilettura e isolamento. [Verbale](../COLLAUDO-MODULI.md) | Locale superato, preview da eseguire |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. Continuità delle registrazioni e revisioni dei costi. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

14 dicembre 2026 · base bbbe76db, prova locale superata per assenza di doppie registrazioni meteo. [Limiti e prove delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

## 14 dicembre 2026 · PR #197 · Diario v2 su ec0a35c0

- [x] Supabase locale isolato, API CSV e PDF con due utenti. Verificati correzione, doppio invio, annullamento, date limite e storico invariato. CSV su 1.004 eventi. [Verbale](../superpowers/reports/2026-12-14-quaderno-35.md). Collaudo locale.

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
