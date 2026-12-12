# Piano di lavoro per le fotografie

Riferimento [specifica](../specs/2026-12-12-archivio-fotografico.md). Lavoro locale sul ramo della PR #191. Non modificare la produzione.

Stato al 12 dicembre 2026. Implementazione e prove sintetiche registrate nel [verbale](../reports/2026-12-12-archivio-fotografico.md). Restano fuori dal collaudo la conversione massiva dello storico e la validazione agronomica del provider reale.

1. Inventariare diario, Salute, fascicolo e collegamenti. Verificare schema e permessi reali sul database sintetico.
2. Integrare l’archivio privato e le scritture idempotenti. Collaudare accesso tra orti, errori di rete e concorrenza.
3. Collegare l’analisi visiva e validare il risultato. Simulare il provider e controllare il contenuto della richiesta.
4. Migrare lo storico in copia isolata dopo backup. Ripetere la conversione e confrontare ID, hash, date e analisi.
5. Completare collegamenti, confronto fotografico, miniature, conteggio spazio e ZIP. Ripristinare database e oggetti separatamente.
6. Aggiornare manuale, report e test di regressione. Per annullare, sospendere le nuove scritture e mantenere file, tabelle e riferimenti. Verificare la lettura delle foto prima di ripristinare il client precedente.
