# 02 Diario operativo

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m02) · [Manuale utente](../manual/10-activity-registry.md)

**Obiettivo** — Cronologia, note e annullamenti. Percorso `/app/diary`.

**Dati da confrontare** — daily_diary_entries e registro della lavorazione.

## Prove completate in locale

- [x] 02.1 Rilette le arature nella cronologia dopo nuovo accesso. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 02.2 Verificato aggiornamento da 45 a 50 minuti su 125 m². [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 02.3 Inserire una nota identificabile, correggerla, annullarla con motivo e controllare lo storico dopo nuovo accesso.
- [ ] 02.4 Cambiare azienda e intervallo includendo i due giorni limite, verificare assenza di eventi estranei e duplicati.
- [ ] 02.5 Confrontare per ID note ed eventi derivati con il file esportato e indicare nella schermata quali fonti include.
- [ ] 02.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 02.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se la vista e il file differiscono, separa le note manuali dagli eventi derivati e controlla i limiti del periodo.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
