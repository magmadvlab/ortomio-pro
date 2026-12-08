# Validazione sul campo del registro fitosanitario (fase 5)

Serve a chiudere ciò che il codice non può confermare. Da fare con 2-3 agronomi e un CAA prima del 1/1/2027. Nessuna di queste verifiche è stata eseguita.

## Da eseguire prima
- [ ] Applicare le migrazioni `20261208200000` … `20261208240000` su un database di staging e lanciare `__tests__/precision-hub/notebookRevisions.sql` e `__tests__/regulatory-exports-admin/p7_sql_assertions.sql`.
- [ ] Creare un trattamento per ciascun tipo (superfici, ambiente chiuso, sementi) dal planner, controllare che i campi arrivino nel registro e nell'export.
- [ ] Rettificare e annullare un trattamento: lo storico deve riportare i nuovi campi.
- [ ] Creare un link per il committente, aprirlo da una finestra anonima, revocarlo, verificare 404 dopo la revoca e dopo la scadenza.

## Domande per agronomo e CAA
1. L'export per controllo contiene i campi che l'organo di controllo chiede in pratica? Quale formato accetta (PDF, CSV, JSON)?
2. Il metodo di identificazione "catastale" è accettato quando manca l'unità fondiaria PAC?
3. Il termine nazionale per la conversione resta 30 giorni o il 31 gennaio dell'anno successivo (art. 3 par. 2 e 3)? Il limite di 30 giorni è fisso in `registrationStatus()` e nell'interfaccia del quaderno.
4. Esistono esoneri soggettivi (hobbisti, uso non professionale) e sanzioni nazionali? Fonte non ancora letta: non vanno dichiarati nel prodotto finché non c'è.
5. Il CAA richiede un tracciato di caricamento? L'interfaccia SIAN è disattivata.
6. Le unità di dose (kg/ha, L/ha, g/m², g, kg, ml, L, per litro di miscela) coprono i casi reali? Quali mancano?

## Esito
Annotare data, persona, risposta e fonte. Se una risposta cambia un campo o un termine, aprire una modifica alla spec prima del codice.
