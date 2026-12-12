# 01 Lavorazioni

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m01) · [Manuale utente](../manual/17-mechanical-operations.md)

**Obiettivo** — Registro e costi. Percorso `/app/mechanical-work`.

**Dati da confrontare** — mechanical_work_register.

## Prove completate in locale

- [x] 01.1 Rilette due arature per 250 m² totali dopo nuovo accesso. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 01.2 Corretto il costo da 35 a 38 € e verificata la durata di 50 minuti nel Diario. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`
- [x] 01.3 Verificata eliminazione SQL di una riga con rollback. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 01.4 Eliminare una sola aratura dal browser e verificare che rimangano 125 m² anche nel Diario.
- [ ] 01.5 Tentare modifica ed eliminazione su annata chiusa e azienda archiviata, verificando che dati e costi restino invariati.
- [ ] 01.6 Salvare costo zero e distinguere il valore dal costo non inserito.
- [ ] 01.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 01.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se manca un lavoro nel Diario, cerca prima il suo ID nel registro del terreno e confronta data e durata con la scheda 02.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
