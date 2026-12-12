# 10 Prescription Maps

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m10) · [Manuale utente](../manual/06-prescription-maps.md)

**Obiettivo** — Revisioni, zone ed esportazioni. Percorso `/app/prescription-maps`.

**Dati da confrontare** — Revisione della mappa, zone e registro esportazioni.

## Prove completate in locale

- [x] 10.1 Verificato accesso alla pagina delle mappe. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 10.2 Creare una mappa su due zone note di 1 e 2 ha, verificare somma di 3 ha e quantità totale come somma di dose per area.
- [ ] 10.3 Rifiutare geometrie invalide e segnalare sovrapposizioni, salvare una revisione e rileggere entrambe senza sovrascrittura.
- [ ] 10.4 Riaprire il file geografico e confrontare coordinate, unità e quantità, ripetere con la scena validata in 09.
- [ ] 10.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 10.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se le aree non coincidono confronta revisione, coordinate e unità nel file riaperto. Per il consuntivo verifica il servizio di esecuzione.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
