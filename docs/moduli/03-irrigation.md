# 03 Irrigazione

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m03) · [Manuale utente](../manual/15-irrigation-system.md)

**Obiettivo** — Zone, piani ed esecuzioni. Percorso `/app/irrigation`.

**Dati da confrontare** — irrigation_zones, irrigation_schedules, irrigation_logs, watering_logs.

## Prove completate in locale

- [x] 03.1 Riletti 120 L pianificati e 108 L confermati. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 03.2 Verificata la dashboard con stato Completata e 108 L. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 03.3 Creare una zona e un piano programmato e verificare data e fuso dopo nuovo accesso.
- [x] 03.4 Ripetere la conferma e verificare una sola esecuzione da 108 L, senza sommarvi i 120 L previsti.
- [ ] 03.5 Sul banco della scheda 11 scollegare il sensore e simulare un errore valvola, verificare che il sistema non dichiari una misura o un successo inesistenti.
- [ ] 03.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 03.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se i litri divergono, confronta zona e ID del piano con il consuntivo. Per le misure del sensore passa alla scheda 11.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 03.3 | 12 dicembre 2026 · locale · PR #193 | QA-I193 di 125 m². Piano 12 dicembre alle 08:30 riletto in Chrome dopo nuovo accesso. Database 07:30 UTC, 08:30 Europe/Rome. | Prova superata |
| 03.4 | 12 dicembre 2026 · locale · PR #193 | Due schede con lo stesso piano hanno confermato 108 L su 120 previsti. Seconda conferma segnalata come duplicata, nel database una sola esecuzione per 108 L. | Prova superata |
| 03.4 e 03.5 | 12 dicembre 2026 · locale · PR #193, modifiche su 067388c3 | Script manual_zone_plans.sql completato con rollback. Due zone e due registrazioni visibili al titolare, zero al secondo utente. Corretto Aggiorna a 320 px. | Locale superato, resta il banco |

## Quaderno · 14 dicembre 2026

Versione locale su 4342f974. Piogge disponibili e copertura delle serie. Consultare il [verbale con prove e limiti](../superpowers/reports/2026-12-14-quaderno-35.md) prima di convalidare la release.

14 dicembre 2026 · base bbbe76db, prova locale superata per distinzione fra previsioni e dati storici modellati. [Limiti e prove delle 18 voci](../superpowers/reports/2026-12-14-quaderno-18.md).

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
