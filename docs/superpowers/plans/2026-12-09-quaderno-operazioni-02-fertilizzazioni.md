# 02 · Fertilizzazioni

**Stato: registrabile in locale. Il collaudo sul database è previsto alla fine.** Questa scheda raccoglie la fonte per il [piano Operazioni](2026-12-09-quaderno-operazioni.md).

## Dati confermati

La schermata del 9 dicembre 2026, ore 14.15.46, mostra la campagna 2026, i comandi **Elenco**, **Nuova operazione**, **Inserimento guidato** e il messaggio per l’elenco vuoto. La schermata delle ore 14.39.01 conferma i comandi **Elenco** e **Nuova operazione** e tutti e nove i dati riportati sotto. Mostra l’elenco, quindi unità di misura e regole di compilazione restano da verificare nel modulo.

| Campo nel riferimento | Come viene registrato e riletto in OrtoMio |
| --- | --- |
| Data | Data effettiva obbligatoria. Determina la campagna del registro e la data di ogni scarico. |
| Unità produttive | Una o più unità del piano di coltivazione. Ciascuna ritrova la stessa operazione. |
| Fertilizzanti | Un prodotto per riga, con riferimento all’inventario, quantità e unità di magazzino. Uno scarico per riga. |
| Volume d’acqua impiegato | Valore e unità dichiarati dall’operatore. |
| Totale acqua utilizzata | Valore e unità registrati separatamente dal volume impiegato. |
| Modalità di applicazione | Modalità scelta tra quelle del registro fertilizzazioni di OrtoMio. |
| Attrezzature | Selezione dall’anagrafica e nomi conservati nel dettaglio. |
| Operatori | Selezione dall’anagrafica e nomi conservati nel dettaglio. |
| Nota | Testo associato all’intera operazione e riaperto dal registro. |

Fonte consultata nell’applicazione di riferimento: [Fertilizzazioni](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiFertilizzazioni).

## Prova di accettazione della scheda Fertilizzazioni

Dal Quaderno aprire **Operazioni → Fertilizzazioni → Nuova operazione**. Inserire una fertilizzazione con dati riconoscibili in tutti e nove i campi, salvarla e riaprirla dopo il ricaricamento dell’elenco della campagna. Confrontare ciascun valore con quello inserito, comprese le unità produttive, i fertilizzanti, le attrezzature e gli operatori selezionati. Verificare singolarmente volume d’acqua impiegato, totale acqua utilizzata, modalità di applicazione e nota. Ripetere con la data vuota per verificare il blocco prima della scrittura. La schermata annotata conferma i nove gruppi di dati; le proprietà di compilazione degli altri otto si accertano nel modulo dedicato.

## Realizzazione e verifiche

La scheda dedicata usa la data effettiva scelta dall’utente, le unità del piano di coltivazione, i prodotti del magazzino fertilizzanti e le anagrafiche attrezzature e operatori. Ogni prodotto ha una quantità e l’unità del suo inventario. I due dati acqua si inseriscono separatamente con valore e unità dichiarati. Le modalità di applicazione provengono dal modello di OrtoMio. La schermata QdC disponibile conferma i nove gruppi di dati. Le unità e gli automatismi del modulo originale restano da confrontare.

Il registro locale salva la scheda e tutti gli scarichi insieme per utente e orto. Le prove automatiche verificano i nove gruppi alla rilettura, il saldo per prodotto, il secondo invio, il blocco di date errate e la giacenza insufficiente sull’ultimo prodotto. I registri precedenti con soli movimenti rimangono leggibili.

La migrazione 20261209220000 prepara la registrazione sul database. Il collaudo finale dovrà eseguire la prova SQL di atomicità, isolamento per proprietario e secondo invio, e verificare il trasferimento dei movimenti dal browser.

## Esito della prova nel browser

In Chrome, con dati di prova per accesso e anagrafiche, il percorso dal menu ha registrato due unità produttive e due prodotti. La data vuota ha bloccato l’invio. Il doppio clic ha lasciato una sola fertilizzazione. Dopo il ricaricamento sono stati riletti tutti e nove i gruppi e gli scarichi di 2,25 kg e 1,5 L. Riaprendo il selettore del magazzino, le giacenze erano rispettivamente 22,75 kg e 11,5 L. La compilazione di produzione della pagina Quaderno e il controllo TypeScript sono riusciti.
