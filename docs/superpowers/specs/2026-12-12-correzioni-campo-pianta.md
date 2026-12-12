# Correzioni degli apporti e delle lavorazioni dal campo alla pianta

[Difetti osservati](../../../MASTERDOC.md#01-dal-campo-alla-pianta--verifica-del-12-dicembre-2026) · [Piano](../plans/2026-12-12-correzioni-campo-pianta.md)

## Contratto di correzione

1. Un intervento fisico ha un solo totale per prodotto e unità. Ogni quota derivata conserva orto, pianta, origine, data e riferimento al padre. Un nuovo invio della medesima esecuzione non duplica quote, movimenti, costi o registro. Due esecuzioni distinte nello stesso giorno restano indipendenti.
2. Selezionare solo file e piante dell’ambito richiesto. Per un totale di zona calcolare prima tutti i pesi ammissibili, poi ripartire una sola volta. A tre decimali, somma delle quote più residuo uguale al totale. Non attribuire a una sola fila la parte di una fila priva di dati. Segnalare le quote non determinabili. Separare quantità per pianta, totale e dose per superficie.
3. Il volume d’acqua registrato prevale sulla durata. La durata da sola produce una stima solo con parametri adeguati. Indicare il metodo. Una stima non dimostra l’assorbimento.
4. Per fertilizzanti distinguere quantità di prodotto, titolo, sostanza secca e apporti NPK. Per trattamenti separare volume vettore e prodotto. Convertire una dose per ettaro solo con superficie effettiva verificata. Per 2 L/ha su 0,5 ha il totale è 1 L. Senza superficie lasciare la quota indeterminata. Una distribuzione idraulica non prova la copertura fogliare.
5. Le lavorazioni del suolo restano sul campo o sulla fila. Per chiome e piante registrare i destinatari espliciti, data, tipo, note e riferimento. Non moltiplicare area, tempo o costo per il numero di destinatari.
6. Storico, Quaderno, stampe, esportazioni e indicatori devono distinguere originali e derivati. Conservare il contesto storico dopo trasferimento di pianta. Errori di lettura, permessi mancanti e sincronizzazioni interrotte non devono apparire come saldi zero o successi completi.

## Accettazione

Ripetere le prove con due aziende, campagna a cavallo di Capodanno, orto, frutteto, oliveto e vigneto. Verificare ID di albero e vite, interventi parziali, rettifiche, annullamenti, revoca accesso e doppio invio concorrente. Nessuna riscrittura automatica dello storico. Eventuali correzioni pregresse richiedono simulazione, confronto prima/dopo e copia ripristinabile.

## Rettifiche e dati storici

Un trattamento rettificato sospende il conteggio delle quote con versione precedente. Dopo il ricalcolo sugli stessi destinatari, gli identificativi delle quote devono rimanere stabili. Un annullamento conserva lo storico ed esclude il prodotto dal saldo attivo. Un cambio dei destinatari richiede riconciliazione esplicita. Per operazioni antecedenti alla migrazione, il filare attuale della pianta non costituisce prova del filare storico.

## Comportamento verificato in locale

La distribuzione condivisa salva tutte le quote in una transazione. Una fila con meno piante censite del numero dichiarato sospende la distribuzione integrale. Una selezione esplicita usa solo i suoi destinatari. Il reinvio sul medesimo originale conserva gli ID. Il ricalcolo dopo una rettifica usa le piante storiche. Una variazione di destinatari o posizione blocca una sostituzione implicita. Il volume della miscela è la base per le dosi per litro. La sola acqua vettore non la sostituisce.

Il [verbale locale](../reports/2026-12-12-correzioni-campo-pianta.md) distingue prove su database, interfaccia e servizi simulati.
