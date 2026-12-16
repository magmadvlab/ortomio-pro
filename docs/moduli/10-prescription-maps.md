# 10 Prescription Maps

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m10) · [Manuale utente](../manual/06-prescription-maps.md)

**Obiettivo** — Revisioni, zone ed esportazioni. Percorso `/app/prescription-maps`.

**Dati da confrontare** — Revisione della mappa, zone e registro esportazioni.

## Prove completate in locale

- [x] 10.1 Verificato accesso alla pagina delle mappe. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [x] 10.2 Creare una mappa su due zone note di 1 e 2 ha, verificare somma di 3 ha e quantità totale come somma di dose per area.
- [x] 10.3 Rifiutare geometrie invalide e segnalare sovrapposizioni, salvare una revisione e rileggere entrambe senza sovrascrittura.
- [ ] 10.4 Riaprire il file geografico e confrontare coordinate, unità e quantità, ripetere con la scena validata in 09.
- [ ] 10.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 10.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se le aree non coincidono confronta revisione, coordinate e unità nel file riaperto. Per il consuntivo verifica il servizio di esecuzione.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 10.2 | 12 dicembre 2026 · locale · PR #193 | Mappa sintetica salvata tramite RPC locale e aperta in Chrome. 1 ha a 50 kg/ha e 2 ha a 80 kg/ha, totale in anteprima 3 ha e 210 kg. | Prova superata |
| 10.3 | 12 dicembre 2026 · locale · PR #193 | Test di anelli aperti, incroci e sovrapposizioni. Revisione 2 generata dal browser, nuovo accesso su entrambe le versioni con due zone, 3 ha e 210 kg ciascuna. Verificato riferimento alla revisione 1. | Prova superata |
| 10.4 | 12 dicembre 2026 · locale · PR #193 | GeoJSON riaperto in test, geometria e unità invariate, 4000 m² per 95 L/ha restituiscono 38 L. Resta il confronto con scena reale 09. | Parziale |
| 10.3 e 10.4 | 12 dicembre 2026 · locale · PR #193, modifiche su 067388c3 | Due mappe visibili al titolare e zero al secondo utente. Corretti comandi su mobile e giudizio di efficacia in assenza di misure. GeoJSON sintetico riletto, 38 L su 0,4 ha. | Parziale, serve scena reale |

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
