# 03 Irrigazione

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m03) · [Manuale utente](../manual/15-irrigation-system.md)

**Obiettivo** — Zone, piani ed esecuzioni. Percorso `/app/irrigation`.

**Dati da confrontare** — irrigation_zones, irrigation_schedules, irrigation_logs, watering_logs.

## Prove completate in locale

- [x] 03.1 Riletti 120 L pianificati e 108 L confermati. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 03.2 Verificata la dashboard con stato Completata e 108 L. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 03.3 Creare una zona e un piano programmato e verificare data e fuso dopo nuovo accesso.
- [ ] 03.4 Ripetere la conferma e verificare una sola esecuzione da 108 L, senza sommarvi i 120 L previsti.
- [ ] 03.5 Sul banco della scheda 11 scollegare il sensore e simulare un errore valvola, verificare che il sistema non dichiari una misura o un successo inesistenti.
- [ ] 03.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 03.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se i litri divergono, confronta zona e ID del piano con il consuntivo. Per le misure del sensore passa alla scheda 11.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
