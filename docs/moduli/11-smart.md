# 11 Smart Hub

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m11) · [Manuale utente](../manual/14-smart-hub.md)

**Obiettivo** — Telemetria e automazioni. Percorso `/app/smart`.

**Dati da confrontare** — sensor_readings, garden_zones e dispositivo associato.

## Prove completate in locale

- [x] 11.1 Verificato stato senza dispositivi associati nel terreno locale. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 11.2 Associare un dispositivo fisico di prova isolato, confrontare identificativo, orario, valore e unità con il banco.
- [ ] 11.3 Inviare un comando di prova e confrontare risposta ed effetto osservato, poi ripetere con disconnessione e timeout senza falsi successi.
- [ ] 11.4 Ricollegare e ripetere la lettura dopo nuovo accesso, controllare che il comando non venga eseguito due volte e chiudere la prova 03.
- [ ] 11.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 11.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se manca la misura verifica dispositivo, zona, orario e ultima lettura. Distingui conferma del comando da risposta del sensore.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 11.3 e 11.4 | 12 dicembre 2026 · locale · PR #193, modifiche su 067388c3 | Invio simulato fallito, timeout e stato dead_letter. Nessun secondo invio, conflitto sulla richiesta opposta e conferma solo con stato acknowledged. | Parziale, serve banco |
| 11.3 | 12 dicembre 2026 · locale · PR #193 su 3cb1a8ef | Gateway virtuale con autenticazione reale dell’handler e archivio in memoria. Token errato respinto, ID diverso o stato discordante senza conferma, risposta coerente confermata. | Restano inoltro e banco fisico |

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
