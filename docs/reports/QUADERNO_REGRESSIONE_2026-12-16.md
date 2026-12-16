# Quaderno di campagna · secondo collaudo del 16 dicembre 2026

**Versione 5e9d3c94.** Prova locale su due Supabase indipendenti con PostgreSQL 17, due build Next.js e Chrome. Dati aziendali sintetici e 17.763 voci del catalogo precaricato. Esito proposto per la revisione in bozza. Restano aperti i casi di seguito. Nessuna verifica su preview, produzione o dispositivi fisici distinti.

## Casi da correggere o completare

| Riferimento | Procedura ed esito effettivo | Criterio di chiusura |
|---|---|---|
| T11a | Disconnettere Chrome prima di registrare. La scheda aperta recupera al ritorno della rete. Chiusa dopo 12,5 secondi, mostra prima “Failed to fetch”. Riaprendo nella stessa sessione online dopo la chiusura si trovano zero righe nel piano e nel registro. | Bozza persistente per utente e azienda, esito di sincronizzazione leggibile e ripresa una sola volta anche dopo riavvio. |
| T03a, T10a | Due richieste distinte per due prodotti. Primo lotto da 1 a 0,4 L, secondo invariato a 0,2 L con avviso di insufficienza. Entrambi gli impieghi sono registrati. I concimi gestiscono già il rifiuto dell’intera operazione. | Distinguere il fatto avvenuto dai movimenti. Rendere esplicito il saldo sospeso dell’intero lavoro e gestire le ripartizioni per lotto. |
| T10b | Due annullamenti concorrenti sullo stesso trattamento. Una sola revisione, saldo invariato a 0,4 L. | Documentare il consumo reale o eseguire un solo movimento compensativo motivato e collegato, senza ritorni automatici. |
| T06a | Due campi con cicli. Dopo modifica di ragione sociale, campo e coltura, il nome originale del campo e la coltura restano nei sei tipi di operazione. Nel JSON v2 della concimazione con una unità, farm e cuaa risultano null già prima della rinomina. | Conservare i riferimenti quando certi. Per le righe ambigue rendere disponibile una rettifica documentata. |
| T12b–c | Provati modulo e controfirma per due interventi. Una dichiarazione testuale appare come “Firma” nel PDF. Utilizzatore, delegato, CAA e cooperativa hanno un avviso generico se manca la documentazione. | Distinguere il riferimento dalla firma verificata. Verificare regole per ruolo, consegna della copia e accessi del committente. |
| T16a–b | Il DDT duplicato su 12 kg con uscita 5 conserva un solo numero, destinatario e residuo 7. Con cicli sovrapposti il campo ciclo resta nullo. Biocida presente solo nel diario. Ispezione riletta nel monitoraggio, assente nel JSON di campagna. Analisi collegabile al campo, rifiutata con unknown_document_target su operazione generica e ispezione. | Scelta esplicita del ciclo e riferimenti stabili tra documento, ispezione e operazione. Verificare le evidenze dopo export e ripristino. |

## Riscontri positivi e limiti

- Due esecuzioni locali di migrazione dalla base precedente. La seconda non applica nuove versioni. Il trattamento storico, il piano, il saldo e le quattro eccezioni restano identici. Le anomalie storiche richiedono riscontro umano.
- Prova di concorrenza con due inserimenti uguali, tre conferme dello scarico sospeso e due richieste in competizione sull’ultima giacenza. Un solo addebito per l’esecuzione duplicata. Volume integrato e 0,006 L riletti in pagina, JSON, CSV e PDF. Ultimo saldo 0,194 L. Nessun saldo negativo.
- Ripristino su schema vuoto per i dati aziendali. Copia di public, auth.users e auth.identities, più gli oggetti privati. Confronto delle impronte dei contenuti di 286 tabelle prima dei nuovi accessi e dei sei originali SHA-256. I controlli comprendono 510 righe di trattamento e 520 voci di storico. Nessun ripristino di sessioni attive. Il solo ZIP utente non contiene tutti gli originali.
- Con la build del primo ambiente puntata al secondo si riceve 401. Ricompilare con URL e chiave pubblica di destinazione. Dopo la ricompilazione, su ciascuna istanza il proprietario scarica quattro documenti e due export. Gli altri quattro account ricevono 404 per le sei risorse private. Verificati separatamente i permessi di lettura e scrittura del Catasto, i link scaduti e revocati e una condivisione di 500 righe su 502.
- Prove SQL su registrazioni odierne, di tre e di cinque anni. Cancellazione diretta impedita e consultazione dopo doppia archiviazione. L’orologio del sistema è rimasto invariato. Restano da verificare la procedura di fine conservazione, gli ulteriori vincoli e la chiusura account.

## Ripetere le prove aggiunte

Usare un banco locale sacrificabile con le due migrazioni del 16 dicembre e le utenze sintetiche di scripts/seed-notebook-browser.mjs e supabase/tests/fixtures/notebook_browser.sql. Eseguire i test di accesso che richiedono il banco iniziale prima di aggiungere altri record.

- [Concorrenza sui lotti](../../scripts/test-notebook-phyto-concurrency.mjs) richiede le variabili locali NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY e NOTEBOOK_TEST_PASSWORD dell’utenza sintetica. Crea un orto temporaneo. Il test descrive il comportamento attuale delle due scritture separate.
- [Protezione dell’archivio](../../supabase/tests/notebook_archive_ages.sql) usa psql con ON_ERROR_STOP e termina con rollback. Le età del dato sono simulate con date diverse. La prova non attesta la conformità normativa.
