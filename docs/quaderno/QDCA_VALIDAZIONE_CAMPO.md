# Validazione sul campo del registro fitosanitario (fase 5)

Serve a chiudere ciò che il codice non può confermare. Da fare con 2-3 agronomi e un CAA prima del 1/1/2027. La validazione con agronomi e CAA e il collaudo su staging sono ancora da eseguire.

## Prove locali della PR #180

- [x] [Rapporto intermedio Q1–Q8](../superpowers/reports/2026-12-08-quaderno-affidabilita-q1-q8.md) con quattro nuove migrazioni su schema sintetico e ripristino locale di 502 trattamenti e 504 voci di storico.
- [x] Su due istanze Supabase locali con Auth e Storage attivi, applicate 17 migrazioni e provati isolamento, scritture concorrenti, link anonimi e recupero dei sei PDF. Dettagli nel rapporto Q1–Q8.
- [ ] Ripetere le verifiche Q1–Q8 sullo schema completo di staging, incluse sessioni reali, ripristino degli originali da Storage e confronto SHA-256.

- [x] Applicate su PostgreSQL 18 locale le cinque migrazioni da 20261208200000 a 20261208240000 e le due successive 20261209001000 e 20261209002000. Schema di base parziale con dati sintetici, inclusa una registrazione precedente.
- [x] Eseguiti p7_sql_assertions.sql, notebookRevisions.sql e notebookArchive.sql. Provati i tre tipi di utilizzo, rettifica, annullamento, storico, archivio, protezione delle date e limite di letture. Una prova con due connessioni ha bloccato una scrittura concorrente sull’orto in archiviazione.
- [x] Verificati in browser locale con risposte Supabase simulate il download anonimo dei trattamenti selezionati in PDF, CSV e JSON, la revoca, il cambio orto e la consultazione senza orti attivi. La scadenza è coperta da un test automatico del servizio.

## Da ripetere su staging prima del rilascio

- [ ] Verificare lo schema di staging e applicare in ordine le sole migrazioni mancanti tra 20261208090000 e 20261209007000. Eseguire su una copia isolata notebookRevisions.sql, notebookArchive.sql, notebookReliability.sql e p7_supabase.sql come descritto nel rapporto Q1–Q8.
- [ ] Controllare i giorni 22, 23, 30 e 31 nel Quaderno e nel planner. Verificare anche la mezzanotte italiana, il cambio di campagna, i lavori avviati e i piani già collegati a una registrazione annullata. I promemoria non devono generare righe negli export.
- [ ] Creare un trattamento per ciascun tipo (superfici, ambiente chiuso, sementi) dal planner, controllare che i campi arrivino nel registro e nell'export.
- [ ] Rettificare e annullare un trattamento: lo storico deve riportare i nuovi campi.
- [ ] Creare un link per un solo trattamento fra due nello stesso periodo. Da una finestra anonima verificare tutti i formati, i dati esclusi, la revoca e la scadenza. Il download deve rispondere 404 dopo revoca o scadenza. Verificare che il token manchi nei log URL.
- [ ] Archiviare l’ultimo orto attivo. Confrontare righe, identificativi, revisioni e riferimenti di tutte le fonti, comprese semine, trapianti e raccolte. Verificare l’export, il blocco delle modifiche, la revoca dei link e il rifiuto dell’accesso da un secondo account.

## Domande per agronomo e CAA
1. L'export per controllo contiene i campi che l'organo di controllo chiede in pratica? Quale formato accetta (PDF, CSV, JSON)?
2. Il metodo di identificazione "catastale" è accettato quando manca l'unità fondiaria PAC?
3. Il termine nazionale per la conversione resta 30 giorni o il 31 gennaio dell'anno successivo (art. 3 par. 2 e 3)? La soglia operativa iniziale di 30 giorni e il preavviso di 7 sono configurati in `rules/deadline.json`.
4. Esistono esoneri soggettivi (hobbisti, uso non professionale) e sanzioni nazionali? Fonte non ancora letta: non vanno dichiarati nel prodotto finché non c'è.
5. Il CAA richiede un tracciato di caricamento? L'interfaccia SIAN è disattivata.
6. Le unità di dose (kg/ha, L/ha, g/m², g, kg, ml, L, per litro di miscela) coprono i casi reali? Quali mancano?

## Esito
Annotare data, persona, risposta e fonte. Se una risposta cambia un campo o un termine, aprire una modifica alla spec prima del codice.
