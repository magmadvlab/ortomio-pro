# 08 Configurazione satellite

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m08) · [Manuale utente](../manual/05-ndvi-satellite.md)

**Obiettivo** — Stato e prova di connessione. Percorso `/app/satellite-config`.

**Dati da confrontare** — Configurazione server e risposta del provider Sentinel.

## Prove completate in locale

- [x] 08.1 Verificato avviso di restrizione e pulsante disabilitato per profilo ordinario. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 08.2 Verificare che entrambe le API neghino accesso a utenti ordinari, anche senza interfaccia.
- [ ] 08.3 Eseguire prova amministrativa con configurazione di collaudo valida, assente e revocata, distinguendo gli esiti.
- [ ] 08.4 Controllare che risposte, log e archiviazione browser non contengano credenziali e ripristinare il provider di prova.
- [ ] 08.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 08.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Controlla ruolo e risposta del servizio di stato prima di provare la connessione. Non riportare credenziali nei verbali.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 08.2 | 12 dicembre 2026 · locale · PR #193 | Sessione ordinaria, chiamate dirette GET config-status e POST test-connection respinte con 403. Risposte con sola chiave error. | Prova superata |
| 08.3 e 08.4 | 12 dicembre 2026 · locale · PR #193 | Test con risposte simulate di autenticazione riuscita, negata e servizio indisponibile. Manca verifica amministrativa con client di prova reale e revocabile. | Parziale |
| 08.3 e 08.4 | 12 dicembre 2026 · locale · PR #193, modifiche su 067388c3 | In Chrome con risposte simulate, verifica positiva, aggiornamento senza vecchia conferma e rifiuto senza dettaglio privato. Test server di revoca e invalidazione cache. Profilo ordinario respinto con 403. | Parziale, serve account di prova |
| 08.3 | 12 dicembre 2026 · locale · PR #193 su 3cb1a8ef | Ricerca NDVI con richiesta pronta per l’utente e guida OAuth con ruolo amministrativo simulato. API protette ancora a 403 per il profilo ordinario. | Serve client reale |

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
