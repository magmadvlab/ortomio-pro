# 02 · Fertilizzazioni

**Stato: in coda alla voce 01.** Questa scheda raccoglie la fonte per il [piano Operazioni](2026-12-09-quaderno-operazioni.md).

## Dati confermati

La schermata del 9 dicembre 2026, ore 14.15.46, mostra la campagna 2026, i comandi **Elenco**, **Nuova operazione**, **Inserimento guidato** e il messaggio per l’elenco vuoto. La schermata delle ore 14.39.01 conferma i comandi **Elenco** e **Nuova operazione** e tutti e nove i dati riportati sotto. Mostra l’elenco, quindi unità di misura e regole di compilazione restano da verificare nel modulo.

| Campo nel riferimento | Verifica prevista |
| --- | --- |
| Data | Data effettiva della fertilizzazione, salvata e riletta nel registro. |
| Unità produttive | Associazione con le unità esistenti nel piano di coltivazione. |
| Fertilizzanti | Selezione dall’inventario e riconciliazione dello scarico collegato. |
| Volume d’acqua impiegato | Acquisire unità e modalità d’inserimento dal modulo. |
| Totale acqua utilizzata | Verificare se è inserito o calcolato e con quale unità. |
| Modalità di applicazione | Confrontare i valori disponibili con il registro esistente. |
| Attrezzature | Verificare selezione dall’archivio, quantità di selezioni e persistenza. |
| Operatori | Verificare selezione dall’anagrafica e rilettura dal Quaderno. |
| Nota | Verificare conservazione del testo nel dettaglio dell’operazione. |

Fonte consultata nell’applicazione di riferimento: [Fertilizzazioni](https://quadernodicampagna.imagelinenetwork.com/default.cfm?fun=interventiFertilizzazioni).

## Prova di accettazione della scheda Fertilizzazioni

Dal Quaderno aprire **Operazioni → Fertilizzazioni → Nuova operazione**. Inserire una fertilizzazione con dati riconoscibili in tutti e nove i campi, salvarla e riaprirla dopo il ricaricamento dell’elenco della campagna. Confrontare ciascun valore con quello inserito, comprese le unità produttive, i fertilizzanti, le attrezzature e gli operatori selezionati. Verificare singolarmente volume d’acqua impiegato, totale acqua utilizzata, modalità di applicazione e nota. Ripetere con la data vuota per verificare il blocco prima della scrittura. La schermata annotata conferma i nove gruppi di dati; le proprietà di compilazione degli altri otto si accertano nel modulo dedicato.

## Quando si aprirà il ciclo

1. Acquisire il modulo di inserimento per verificare unità di misura, obbligatorietà e regole dei due campi acqua.
2. Confrontare FertilizerApplicationModal, fertilizer_application_logs e inventario con la proiezione in campaignNotebookService. Il registro prevede application_date, application_method, operator_name e notes. Verificare singolarmente dati raccolti, salvati e mostrati.
3. Registrare in locale un caso datato con un fertilizzante già presente. Verificare elenco, dettaglio, giacenza, secondo invio e permessi. Documentare esito e revisione prima di aprire la voce 03.
