# Piano esecutivo delle correzioni campo–pianta

[Specifica](../specs/2026-12-12-correzioni-campo-pianta.md) · Baseline locale 587f95c6

Per ogni fase conservare una prova del difetto, correggere la causa, ripetere test mirati e regressioni e aggiornare lo stato. I casi non ancora riprodotti sono verifiche aperte.

| Fase | Modifica prevista | Prova di uscita |
|---|---|---|
| P0 | Verificare in plantRowSyncService la selezione di zona, campo e fila. Isolare i destinatari prima dei calcoli. | Una fila estranea non riceve quote. Nessuna scrittura su selezione ambigua. |
| P1 | Correggere il ciclo per fila e la precedenza della durata. Verificare anche la creazione dei registri in unifiedOperationsService. | 100 L su due file restano 100 con o senza durata. Verificare residui e arrotondamento su tre piante. |
| P2 | Normalizzare i totali di concime una sola volta, separare pesi e nutrienti. | 10 kg restano 10. Con titolo N del 5% il totale è 0,5 kg N. Analisi mancante segnalata. |
| P3 | Bloccare le quote improprie per dosi relative in plantRowSyncService e controllare il percorso da operationExecutionBridgeService. | Nessuna somma di L/ha come litri. Testare area assente e parziale, più prodotti e acqua vettore. |
| P4 | Distinguere nuove esecuzioni da tentativi ripetuti in plantOperationsService e nelle maschere. Separare lavorazione di fila e intervento sulla chioma. | Due passaggi nello stesso giorno restano due. Ripetere il secondo non aggiunge una terza scrittura. |
| P5 | Correggere i bilanci e il riuso della fila storica in field_operation_totals. | Il padre e le sue quote non si sommano due volte. Un trasferimento non cambia il passato. |
| P6 | Allineare Quaderno, stampe, AI e foto. Mostrare stime, origine e sincronizzazioni incomplete. | Confrontare ID e quantità prima e dopo rettifica, inclusi costi e magazzino. |
| P7 | Collaudare con due aziende e quattro contesti colturali su Supabase locale. | Rilettura da seconda sessione, isolamento, replay concorrente e confronto con esportazioni. |

## Ripristino

Lavorare solo in locale. In caso di regressione sospendere la propagazione, conservare originali e collegamenti e ripristinare il codice precedente in ambiente isolato. Confrontare gli ID e le quantità prima di qualsiasi riconciliazione. Nessun merge o deploy.

## Avanzamento locale

[Verbale e prove da completare](../reports/2026-12-12-correzioni-campo-pianta.md)

- P0–P2. Ripartizione, precedenza dei litri e titoli coperti dai test mirati. Verificare ancora il censimento parziale di una fila popolata.
- P3–P5. Corretti i percorsi di selezione e conversione, le ripetizioni in blocco e il filare storico. Restano le prove del pianificatore con più prodotti e del reinvio dopo un cambio dei destinatari.
- P6–P7. Bilancio e rettifiche verificati sui servizi. Superati i test SQL di spostamento e isolamento. Aperto il collaudo completo dei consumatori e delle schermate.
