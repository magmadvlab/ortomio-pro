# Magazzini nel Quaderno di campagna

## Prima integrazione

Il percorso parte dal Quaderno con l’orto selezionato. Il riferimento funzionale è il menu Magazzini e il flusso agrofarmaci illustrato nelle schermate del 9 dicembre. Il registro delle quantità applicate, i movimenti di magazzino e la giacenza hanno fonti distinte.

| Voce del riferimento | Copertura in OrtoMio | Passaggio successivo |
| --- | --- | --- |
| Agrofarmaci | Carico per lotto, scarico manuale con causale, operatore e macchinario aziendali, elenchi per campagna, giacenza attuale, ricerca, controllo revoche e scadenze, consumi di prodotto per anno e campo | Carico e scarico con più righe, qualifica del fornitore, giacenza storica a data, quantità per ettaro e per sostanza attiva |
| Fertilizzanti | Carichi, scarichi manuali, giacenze e storico annuale sulla stessa voce di inventario | Riconciliare gli impieghi con le concimazioni |
| Corroboranti | Carichi per lotto, scarichi per causale, giacenze, settori e stampa | Identificare prodotti e unità nel catalogo |
| Sostanze di base | Carichi per lotto, scarichi per causale, giacenze, settori e stampa | Identificare prodotti e composizione nel catalogo |
| Sementi | Carichi, scarichi per semina, resi, scarti, conteggio iniziale e giacenze su seed_inventory | Collaudare e attivare il registro condiviso |
| Trappole | Carichi per lotto, scarichi per causale, giacenze, settori e stampa | Collegare scorte e installazioni |
| Ausiliari | Carichi per lotto, scarichi per causale, giacenze, settori e stampa | Collegare scorte e rilasci |
| Piantine | Carichi, scarichi per trapianto, resi, scarti e giacenze sui lotti del vivaio | Collaudare e attivare il registro condiviso |
| Derrate | Collegamento alle raccolte | Collegare lotti raccolti, settori e uscite |
| Settori di stoccaggio | Consultazione per settore delle giacenze di otto categorie, inclusi i prodotti senza ubicazione | Anagrafica condivisa dei settori |
| Etichette e SDS | Collegamento al fascicolo documenti | Associare direttamente documento, revisione e prodotto |
| Stampa situazione magazzino | Stampa o PDF delle giacenze attuali di otto categorie, suddivise per settore e orto | Estendere alle altre categorie e ai saldi storici |

## Dati e verifiche

Il carico salva l’identità del lotto e la quantità iniziale nella stessa transazione. Lo scarico manuale blocca la riga del lotto, verifica proprietario, orto attivo e disponibilità. Il medesimo identificativo di operazione può essere ritrasmesso. I saldi precedenti alla migrazione restano disponibili senza attribuire loro una data o quantità di carico ipotetica. I movimenti automatici da trattamento restano consultabili nel registro esistente. Gli impieghi escludono gli annullamenti e usano il calcolo di quantità già impiegato dall’export.

Per verificare la prima integrazione, caricare un lotto da 5 kg, scaricarne 2 per reso, controllare il saldo di 3 e ritentare la stessa richiesta. Uno scarico di 4 deve lasciare il saldo a 3. Consultare lo stesso periodo per un secondo orto e controllare che il primo lotto sia assente. Per i fertilizzanti verificare anche una giacenza in grammi. Per gli impieghi usare due campi e prodotti dosati in unità diverse.

## Attivazione futura del database per le quattro categorie

La modalità predefinita conserva carichi e scarichi nel browser per account e orto. Le quantità sono interi in millesimi dell’unità dichiarata. Pezzi e confezioni ammettono solo quantità intere.

Il file `supabase/migrations/20261209130000_notebook_materials.sql` predispone tabelle di lotti e scarichi, politiche di lettura per proprietario, vista paginata e funzione transazionale. Il passaggio previsto è collaudare la migrazione in un database di prova autorizzato, verificare accessi e scarichi concorrenti, quindi configurare `NEXT_PUBLIC_NOTEBOOK_MATERIAL_STORAGE=supabase` prima della build dell’ambiente interessato.

L’operatore avvia il trasferimento per categoria dal browser di origine. Ogni lotto e i suoi movimenti conservano gli UUID locali. Una richiesta ripetuta verifica i dati già presenti e inserisce solo gli scarichi mancanti. Identificativi con dati discordanti causano il rollback del lotto. Le copie nel browser rimangono disponibili. Un errore del database è mostrato all’operatore.

## Fertilizzanti

Il Quaderno legge le quantità da `fertilizer_inventory` per orto. I movimenti di questo browser sono separati per utente e orto e identificano la riga originale. Un primo carico assegna un UUID a un prodotto nuovo. I movimenti usano la precisione della tabella, fino a due decimali, nelle unità kg, g, L e ml. Giacenze, settori e stampa usano lo stesso saldo. Il cambio di anno filtra solo lo storico.

Per attivare il registro condiviso occorre prima collaudare la migrazione `20261209140000_notebook_fertilizer_movements.sql` su un database di prova e poi configurare `NEXT_PUBLIC_NOTEBOOK_FERTILIZER_STORAGE=supabase` prima della build. Il trasferimento dei movimenti dal browser aggiorna la tabella di inventario e il registro in un’unica transazione, conservando gli identificativi. Verificare su database gli accessi per orto, la ripetizione del trasferimento e due scarichi concorrenti sull’ultima disponibilità.

## Sementi

Le bustine provengono da `seed_inventory`, lo stesso archivio usato da Piante → Sementi. Il saldo usa il conteggio corrente e i movimenti del browser. Un livello qualitativo richiede un conteggio iniziale, salvo una bustina esaurita che parte da zero. Le quantità sono numeri interi di semi. Il registro conserva l’UUID della bustina e, per la semina, la tabella e l’ID di origine del Quaderno. La stessa coppia semina/bustina può essere registrata una sola volta. Il collegamento di un consumo già contabilizzato conserva il saldo.

La migrazione predisposta `20261209150000_notebook_seed_movements.sql` aggiorna bustine e storico in una transazione. Prima di attivare `NEXT_PUBLIC_NOTEBOOK_SEED_STORAGE=supabase` in fase di build, verificare su un database di prova l’isolamento per orto, il vincolo sul collegamento e il trasferimento ripetuto. I movimenti locali si trasferiscono dal browser di origine.

## Piantine

Il Quaderno usa i lotti di `seedling_batches` dell’orto selezionato. Il primo carico identifica un lotto di produzione aziendale o acquistato. Gli scarichi per trapianto conservano la tabella e l’identificativo della registrazione. Ogni coppia lotto/trapianto ammette un solo collegamento. Se il vivaio ha già scalato le piantine, si registra il collegamento con effetto zero sulla disponibilità.

La modalità locale conserva i movimenti per account e orto nel browser. Settori e stampa leggono lo stesso saldo. Il file `20261209160000_notebook_seedling_movements.sql` predispone il trasferimento transazionale al database, con gli stessi identificativi. Collaudare su un database di prova accessi, concorrenza e importazione ripetuta prima di attivare `NEXT_PUBLIC_NOTEBOOK_SEEDLING_STORAGE=supabase`.
