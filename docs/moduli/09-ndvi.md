# 09 NDVI satellitare

[Piano master](README.md) · [Diagnosi e codice](FUNZIONI.md#m09) · [Manuale utente](../manual/05-ndvi-satellite.md)

**Obiettivo** — Acquisizione e storico Sentinel. Percorso `/app/ndvi`.

**Dati da confrontare** — ndvi_data_cache e API Sentinel.

## Prove completate in locale

- [x] 09.1 Verificato accesso alla dashboard. [Verbale del 12 dicembre 2026](../COLLAUDO-MODULI.md) · `67346411`

## Criteri di accettazione

- [ ] 09.2 Dopo la prova 08 acquisire una scena Sentinel con poligono e data noti, confrontare campione e indice con la stessa scena di riferimento.
- [ ] 09.3 Verificare separatamente copertura nuvolosa, poligono privo di dati ed errore del provider senza sostituire i valori con zero.
- [ ] 09.4 Riaprire lo storico in seconda sessione e verificare che la data di acquisizione resti distinta da quella di consultazione.
- [ ] 09.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione.
- [ ] 09.R Risolvere le anomalie, ripetere le prove, allineare documentazione e stato nel registro, verificare menu e pagina nella versione distribuita.

## Diagnosi iniziale

Se l’immagine è vecchia confronta data di acquisizione, geometria e cache. Verifica prima la connessione della scheda 08.

## Nuove evidenze

| Caso | Data, ambiente e commit | Atteso e osservato | Prova o anomalia |
|---|---|---|---|
| 09.3 | 12 dicembre 2026 · locale · PR #193 | Controllati parser, zero reale, assenza totale e conteggi incoerenti. Servono scena nuvolosa e scena di controllo con dati Copernicus. | Parziale |
| 09.3 | 12 dicembre 2026 · locale · PR #193, modifiche su 067388c3 | Eseguito lo script v3 su pixel sintetici. NDVI 0,6 e zero valido distinti da nuvole, ombra, acqua, neve, pixel difettosi e divisione per zero. | Parziale, serve scena reale |
| 09.2 | 12 dicembre 2026 · locale · PR #193 su 3cb1a8ef | Guida Copernicus accessibile dalla ricerca senza configurazione del provider. | Restano acquisizione e confronto |

- [x] Interfaccia · 14 dicembre 2026 · base 74d21431 · Chrome e Supabase locali. Pagina e menu controllati a 1440 e 375 px, senza etichetta di maturità. [Verbale comune](../COLLAUDO-MODULI.md#consolidamento).
