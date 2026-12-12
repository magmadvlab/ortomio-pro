# 05 Export

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m05) · [Manuale utente](../manual/23-export-system.md)

**Obiettivo** — File e registri regionali. Percorso `/app/export`.

**Dati da confrontare** — Intervallo, garden_id, profilo, movimenti e superficie effettiva.

## Prove completate in locale

- [x] 05.1 Verificata risposta CSV del Quaderno con 10 righe nel registro di audit. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`
- [x] 05.2 Riaperto PDF SRA01 e verificati 1 ha e 4 kg prima dello storno e solo 3, 5 e 7 kg attivi dopo. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `a51685a7`

## Criteri di accettazione

- [ ] 05.3 Riaprire CSV, JSON, PDF e archivio ZIP sullo stesso periodo e confrontare ID e totali dove previsti, senza perdere le date limite.
- [ ] 05.4 Controllare checksum, periodo vuoto e richiesta da altro account senza esposizione di dati.
- [ ] 05.5 Confrontare Misura 10 e SRA01 con i modelli regionali applicabili e registrare versione e differenze.
- [ ] 05.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 05.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se il PDF e la vista divergono, confronta profilo, date e voided_at. Se mancano righe in tutti i formati verifica la lettura del Quaderno.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
