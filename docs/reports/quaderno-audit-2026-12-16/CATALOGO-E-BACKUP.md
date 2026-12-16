# Catalogo, memoria e backup

**16 dicembre 2026 · [PR #200](https://github.com/magmadvlab/ortomio-pro/pull/200) e [PR #201](https://github.com/magmadvlab/ortomio-pro/pull/201)**

Il controllo del catalogo ha recuperato tutte le schede mancanti nel database di prova. Il backup giornaliero è attivo sul Mac configurato. La correzione del catalogo e l’avviso di memoria richiedono il rilascio dell’applicazione e delle migrazioni.

### Perché il catalogo restava indietro

La prova locale attraverso l’API ha riprodotto il rifiuto della cancellazione priva di filtro durante la pubblicazione, con codice 21000 e risposta HTTP 503. Il caricamento iniziale salta una tabella già popolata. I log della precedente esecuzione remota erano scaduti.

Con la nuova migrazione la sostituzione è atomica e limitata alle edizioni ammesse. Il controllo è programmato ogni giorno alle 04.15 UTC. Un errore temporaneo di lettura comporta un secondo tentativo. Una risposta incerta alla scrittura richiede un nuovo controllo.

| Prova | Risultato osservato |
| --- | --- |
| Aggiornamento | Da 17.754 voci del 30 novembre a 17.763 del [14 dicembre](https://www.dati.salute.gov.it/it/dataset/fitosanitari/). Recuperati nove prodotti e allineati 68 termini di scadenza e uno stato. |
| Integrità | Tutti i campi importati coincidono con la fonte. L’edizione identica non viene riscritta. Una rettifica con la stessa data viene accettata. |
| Errori | Respinti file incompleti, vecchi e con numeri duplicati. Il catalogo precedente resta integro. Richiesta anonima rifiutata con 401, richiesta ripetuta con lo stesso identificativo con 409. |

### Cosa vede l’operatore quando manca spazio

Il messaggio in italiano indica di liberare spazio conservando i dati del browser. Provati gli errori all’apertura dell’archivio, all’inizio della transazione e durante la scrittura.

In Chrome è stata limitata la quota del sito. In WebKit sono stati simulati gli errori immediati e l’interruzione della transazione. La bozza precedente resta integra. Alla ripresa, anche dopo la perdita della risposta, si ottengono una sola registrazione e un solo scarico. Restano da provare due telefoni fisici.

---

## Ripristino e collaudo finale

### Backup giornaliero

L’agente macOS è impostato alle 03.15 locali. Il controllo orario recupera una copia mancata quando sono disponibili sessione utente, rete, credenziali e volume previsto. Il primo tentativo non aveva completato l’inventario finale. Ora l’agente apre una nuova sessione per quel controllo.

La [procedura di backup](https://github.com/magmadvlab/ortomio-pro/blob/f4d624e8027428e9c59b0e980f6eb2d48def2490/scripts/backup/README.md) verifica la destinazione, cifra i dati, rilegge ciascun file e confronta l’inventario degli oggetti prima e dopo la copia. Una seconda esecuzione nello stesso giorno non ha creato duplicati. Le copie precedenti restano sul disco.

Il primo archivio completo è stato ripristinato su PostgreSQL isolato, senza connessione di rete. Sono risultate identiche **322 tabelle su 322** rispetto alla verifica della sorgente. Verificati anche i contatori. Dopo le nove migrazioni della #200 e quella della #201 le tabelle sono 325, con le impronte delle 322 originarie invariate.

La sorgente non conteneva oggetti privati. In una prova separata sono stati recuperati 24 allegati sintetici, tutti con impronta corretta. La verifica del database gestito dal fornitore e le copie indipendenti della chiave restano distinte dal servizio locale.

### Risultati sul ramo combinato

| Controllo | Esito |
| --- | --- |
| Matrice del Quaderno | **342/342**. Cento casi mirati, 90 controlli su sei aziende sintetiche e 152 regressioni. |
| Rilascio | 886/886 sulla #200 e 893/893 sulla #201, inclusi sette test R1–R4. I conteggi si sovrappongono. |
| Database e backup | 20 prove SQL con annullamento delle modifiche. Quattro test dell’agente, tra cui volume errato, copia alterata e inventario cambiato. |
| Applicazione | Entrambe le build locali riuscite. Controllati anche la ripresa offline, le copie per il committente, la revoca e l’integrità degli originali sintetici. |

> **Prima del rilascio** · Verificare su due telefoni e con un committente reale. Completare la convalida agronomica e la prova dei ruoli in anteprima. Dopo la pubblicazione verificare la prima sincronizzazione remota. Nessuna migrazione o sostituzione del catalogo è stata eseguita in produzione.
