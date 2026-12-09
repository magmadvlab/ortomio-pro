# Magazzini nel Quaderno di campagna

## Prima integrazione

Il percorso parte dal Quaderno con l’orto selezionato. Il riferimento funzionale è il menu Magazzini e il flusso agrofarmaci illustrato nelle schermate del 9 dicembre. Il registro delle quantità applicate, i movimenti di magazzino e la giacenza hanno fonti distinte.

| Voce del riferimento | Copertura in OrtoMio | Passaggio successivo |
| --- | --- | --- |
| Agrofarmaci | Carico per lotto, scarico manuale con causale, operatore e macchinario aziendali, elenchi per campagna, giacenza attuale, ricerca, controllo revoche e scadenze, consumi di prodotto per anno e campo | Carico e scarico con più righe, qualifica del fornitore, giacenza storica a data, quantità per ettaro e per sostanza attiva |
| Fertilizzanti | Lettura dell’inventario per orto con le unità originali | Collegare registrazione dei movimenti e impieghi |
| Corroboranti | Da integrare | Identificare prodotti e unità nel catalogo |
| Sostanze di base | Da integrare | Identificare prodotti e composizione nel catalogo |
| Sementi | Collegamento all’archivio sementi dell’orto | Riconciliare i movimenti con le semine |
| Trappole | Da integrare | Collegare scorte e installazioni |
| Ausiliari | Da integrare | Collegare scorte e rilasci |
| Piantine | Collegamento al vivaio dell’orto | Riconciliare disponibilità e trapianti |
| Derrate | Collegamento alle raccolte | Collegare lotti raccolti, settori e uscite |
| Settori di stoccaggio | Consultazione per settore delle giacenze di agrofarmaci e fertilizzanti, inclusi i prodotti senza ubicazione | Anagrafica condivisa dei settori |
| Etichette e SDS | Collegamento al fascicolo documenti | Associare direttamente documento, revisione e prodotto |
| Stampa situazione magazzino | Stampa o PDF delle giacenze attuali di agrofarmaci e fertilizzanti, suddivise per settore e orto | Estendere alle altre categorie e ai saldi storici |

## Dati e verifiche

Il carico salva l’identità del lotto e la quantità iniziale nella stessa transazione. Lo scarico manuale blocca la riga del lotto, verifica proprietario, orto attivo e disponibilità. Il medesimo identificativo di operazione può essere ritrasmesso. I saldi precedenti alla migrazione restano disponibili senza attribuire loro una data o quantità di carico ipotetica. I movimenti automatici da trattamento restano consultabili nel registro esistente. Gli impieghi escludono gli annullamenti e usano il calcolo di quantità già impiegato dall’export.

Per verificare la prima integrazione, caricare un lotto da 5 kg, scaricarne 2 per reso, controllare il saldo di 3 e ritentare la stessa richiesta. Uno scarico di 4 deve lasciare il saldo a 3. Consultare lo stesso periodo per un secondo orto e controllare che il primo lotto sia assente. Per i fertilizzanti verificare anche una giacenza in grammi. Per gli impieghi usare due campi e prodotti dosati in unità diverse.
